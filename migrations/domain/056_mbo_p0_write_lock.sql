-- MBO P0 (docs/specs/mbo.md §10 G1·G2·G3·G4·G5·G6·G18, 결정 D3·D8·D11)
--
-- 1) G1  core.can_write_mbo_goals 에서 company_app:mbo / can_access_company_app(기본 허용) 제거.
--        남의 목표 쓰기 = 담당자 본인 · org admin/owner · mbo:goals:write 명시 위임 · 담당자를 관리하는 조직장(DESCENDANTS).
-- 2) G2  삭제(soft_delete RPC)·공개 범위(visibility_type, mbo_objective_shares) = 담당자 본인 · admin/owner · mbo:goals:write 위임.
-- 3) G4/G5 (D3·D8) 잠금 중에는 누구도 목표 내용을 직접 수정할 수 없다(트리거 + revise RPC). 우회 없음.
-- 4) G18 (D11) 잠금 중 새 목표 등록 = admin/owner · 조직장(department_members.scope_type = 'DESCENDANTS')만.
-- 5) G6  "지금 잠금"은 날짜와 무관하게 즉시 적용: mbo_cycle_settings.goal_lock_forced_year.
-- 6) 잠금 판정 SoT: core.mbo_goals_locked_on(...) (순수) / core.mbo_goals_locked_now(org).
--    클라이언트는 core.mbo_viewer_context(org) 로 같은 판정을 읽는다 (domain/mboCycle.ts 는 같은 규칙의 오프라인 사본).
-- 7) mbo_cycle_settings 쓰기 = admin/owner · 조직장 (기존: 모든 멤버 — 일반 멤버가 잠금을 풀 수 있었음).
-- 8) G3  목표치(target_value)에 비중이 저장된 기존 행 정리.

-- ---------------------------------------------------------------------------
-- 사이클: 즉시 잠금 연도
-- ---------------------------------------------------------------------------

ALTER TABLE core.mbo_cycle_settings
  ADD COLUMN IF NOT EXISTS goal_lock_forced_year integer;

COMMENT ON COLUMN core.mbo_cycle_settings.goal_lock_forced_year IS
  '"목표 잠금" 즉시 적용 연도. 이 연도에는 잠금일과 무관하게 잠금. 해제 시 NULL. 다음 해에는 잠금일 규칙으로 돌아간다.';

-- 기준 날짜: 사내 기준 시간대(Asia/Seoul)의 오늘
CREATE OR REPLACE FUNCTION core.mbo_today()
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT (now() AT TIME ZONE 'Asia/Seoul')::date;
$$;

-- 순수 판정: 잠금 켜짐 AND (즉시 잠금 연도 = 기준 연도 OR 기준일 > 올해 잠금일[월말 보정])
CREATE OR REPLACE FUNCTION core.mbo_goals_locked_on(
  p_enabled boolean,
  p_lock_month integer,
  p_lock_day integer,
  p_forced_year integer,
  p_on date
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_on IS NULL OR NOT COALESCE(p_enabled, true) THEN false
    WHEN p_forced_year IS NOT NULL AND p_forced_year = EXTRACT(YEAR FROM p_on)::integer THEN true
    ELSE p_on > make_date(
      EXTRACT(YEAR FROM p_on)::integer,
      COALESCE(p_lock_month, 1),
      LEAST(
        GREATEST(COALESCE(p_lock_day, 31), 1),
        EXTRACT(DAY FROM (
          make_date(EXTRACT(YEAR FROM p_on)::integer, COALESCE(p_lock_month, 1), 1)
          + interval '1 month' - interval '1 day'
        ))::integer
      )
    )
  END;
$$;

COMMENT ON FUNCTION core.mbo_goals_locked_on(boolean, integer, integer, integer, date) IS
  'MBO 목표 잠금 판정(순수). domain/mboCycle.ts areGoalsLocked 와 같은 규칙. 설정 행이 없으면 기본값(켜짐, 1/31).';

CREATE OR REPLACE FUNCTION core.mbo_goals_locked_now(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT core.mbo_goals_locked_on(
    COALESCE(s.goal_lock_enabled, true),
    COALESCE(s.goal_lock_month, 1),
    COALESCE(s.goal_lock_day, 31),
    s.goal_lock_forced_year,
    core.mbo_today()
  )
  FROM (SELECT 1) AS one
  LEFT JOIN core.mbo_cycle_settings s ON s.organization_id = p_org;
$$;

GRANT EXECUTE ON FUNCTION core.mbo_today() TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.mbo_goals_locked_on(boolean, integer, integer, integer, date)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.mbo_goals_locked_now(uuid) TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.mbo_goals_locked_now(uuid) IS
  '조직의 MBO 목표가 지금 잠겨 있는지 (잠금 판정 SoT — 트리거·RPC·클라이언트 공용)';

-- ---------------------------------------------------------------------------
-- 역할 판정 헬퍼
-- ---------------------------------------------------------------------------

-- 조직장: 현재 사용자에게 DESCENDANTS 배치가 하나라도 있음 (docs/specs/mbo.md §3.1)
CREATE OR REPLACE FUNCTION core.is_mbo_org_head(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    JOIN core.department_members dm
      ON dm.member_id = m.id
     AND dm.organization_id = p_org
     AND dm.scope_type = 'DESCENDANTS'
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
  );
$$;

GRANT EXECUTE ON FUNCTION core.is_mbo_org_head(uuid) TO app_user, app_admin, authenticator;

-- G1: MBO 위임(mbo:goals:write 명시) 또는 admin/owner. company_app:mbo·기본 허용은 쓰기 권한이 아니다.
CREATE OR REPLACE FUNCTION core.can_write_mbo_goals(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        m.role IN ('owner', 'admin')
        OR COALESCE((r.permissions->>'mbo:goals:write')::boolean, false)
        OR COALESCE((m.feature_permissions->>'mbo:goals:write')::boolean, false)
      )
  );
$$;

COMMENT ON FUNCTION core.can_write_mbo_goals(uuid) IS
  'MBO 조직 단위 쓰기: org admin/owner 또는 mbo:goals:write 명시 위임 (company_app:mbo 기본 허용은 포함하지 않음 — 056)';

-- G2: 목표 기록 관리(삭제·공개 범위) = 담당자 본인 · admin/owner · mbo:goals:write
CREATE OR REPLACE FUNCTION core.can_manage_mbo_goal_record(p_org uuid, p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT app.is_org_member(p_org)
    AND (
      (p_owner_id IS NOT NULL AND p_owner_id = app.current_user_id())
      OR core.can_write_mbo_goals(p_org)
    );
$$;

-- G1: 목표 쓰기(상태 전이·승인 포함) = 기록 관리 권한 + 담당자를 관리하는 조직장
CREATE OR REPLACE FUNCTION core.can_write_mbo_goal(p_org uuid, p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT core.can_manage_mbo_goal_record(p_org, p_owner_id)
    OR (
      p_owner_id IS NOT NULL
      AND app.is_subtree_leader_of_user(p_org, p_owner_id)
    );
$$;

-- G18 (D11): 지금 새 목표를 등록할 수 있는가
CREATE OR REPLACE FUNCTION core.can_create_mbo_goal_now(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT app.is_org_member(p_org)
    AND (
      NOT core.mbo_goals_locked_now(p_org)
      OR app.is_org_admin_or_owner(p_org)
      OR core.is_mbo_org_head(p_org)
    );
$$;

GRANT EXECUTE ON FUNCTION core.can_manage_mbo_goal_record(uuid, uuid) TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.can_write_mbo_goal(uuid, uuid) TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.can_create_mbo_goal_now(uuid) TO app_user, app_admin, authenticator;

-- 클라이언트가 화면 게이트에 쓰는 판정 묶음 (서버와 같은 함수)
CREATE OR REPLACE FUNCTION core.mbo_viewer_context(p_org uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT jsonb_build_object(
    'goals_locked', core.mbo_goals_locked_now(p_org),
    'is_admin', app.is_org_admin_or_owner(p_org),
    'is_org_head', core.is_mbo_org_head(p_org),
    'has_goals_write', core.can_write_mbo_goals(p_org),
    'can_create_goal_now', core.can_create_mbo_goal_now(p_org),
    'today', core.mbo_today()
  )
  WHERE app.is_org_member(p_org);
$$;

GRANT EXECUTE ON FUNCTION core.mbo_viewer_context(uuid) TO app_user, app_admin, authenticator;

-- ---------------------------------------------------------------------------
-- mbo_objectives RLS (G1·G18)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS mbo_objectives_insert ON core.mbo_objectives;
DROP POLICY IF EXISTS mbo_objectives_update ON core.mbo_objectives;

CREATE POLICY mbo_objectives_insert ON core.mbo_objectives
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_member(organization_id)
    AND (
      owner_id IS NULL
      OR core.can_write_mbo_goal(organization_id, owner_id)
    )
    AND core.can_create_mbo_goal_now(organization_id)
  );

CREATE POLICY mbo_objectives_update ON core.mbo_objectives
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND (
      core.can_write_mbo_goal(organization_id, owner_id)
      OR (owner_id IS NULL AND core.can_write_mbo_goals(organization_id))
    )
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND (
      core.can_write_mbo_goal(organization_id, owner_id)
      OR (owner_id IS NULL AND core.can_write_mbo_goals(organization_id))
    )
  );

-- ---------------------------------------------------------------------------
-- 트리거: 잠금 중 내용 수정 금지(D3·D8) · 공개 범위/삭제 권한(G2) · 잠금 중 등록(D11)
-- 시스템 컨텍스트(app.user_id 없음: 마이그레이션·시드·서버 작업)는 통과.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.mbo_objectives_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_uid uuid := app.current_user_id();
  v_content_changed boolean;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT core.can_create_mbo_goal_now(NEW.organization_id) THEN
      RAISE EXCEPTION 'mbo_goal_locked_create: 잠금 중에는 관리자와 조직장만 새 목표를 등록할 수 있습니다.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  v_content_changed :=
       NEW.title IS DISTINCT FROM OLD.title
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.success_criteria IS DISTINCT FROM OLD.success_criteria
    OR NEW.target_value IS DISTINCT FROM OLD.target_value
    OR NEW.weight IS DISTINCT FROM OLD.weight
    OR NEW.start_date IS DISTINCT FROM OLD.start_date
    OR NEW.target_date IS DISTINCT FROM OLD.target_date
    OR NEW.parent_id IS DISTINCT FROM OLD.parent_id
    OR NEW.level IS DISTINCT FROM OLD.level
    OR NEW.department_id IS DISTINCT FROM OLD.department_id
    OR NEW.owner_id IS DISTINCT FROM OLD.owner_id;

  IF v_content_changed AND core.mbo_goals_locked_now(OLD.organization_id) THEN
    RAISE EXCEPTION 'mbo_goal_locked: 잠금 중에는 목표 내용을 직접 수정할 수 없습니다. 변경 승인 요청을 이용하세요.'
      USING ERRCODE = '42501';
  END IF;

  IF (NEW.visibility_type IS DISTINCT FROM OLD.visibility_type
      OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at)
     AND NOT core.can_manage_mbo_goal_record(OLD.organization_id, OLD.owner_id) THEN
    RAISE EXCEPTION 'forbidden: 삭제·공개 범위 변경은 담당자 본인과 관리자만 할 수 있습니다.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS mbo_objectives_guard ON core.mbo_objectives;
CREATE TRIGGER mbo_objectives_guard
  BEFORE INSERT OR UPDATE ON core.mbo_objectives
  FOR EACH ROW
  EXECUTE FUNCTION core.mbo_objectives_guard();

-- ---------------------------------------------------------------------------
-- 공유 대상(PARTIAL) 쓰기 = 공개 범위 변경 권한 (G2)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS mbo_objective_shares_all ON core.mbo_objective_shares;
DROP POLICY IF EXISTS mbo_objective_shares_select ON core.mbo_objective_shares;
DROP POLICY IF EXISTS mbo_objective_shares_insert ON core.mbo_objective_shares;
DROP POLICY IF EXISTS mbo_objective_shares_delete ON core.mbo_objective_shares;
DROP POLICY IF EXISTS mbo_objective_shares_update ON core.mbo_objective_shares;

CREATE POLICY mbo_objective_shares_select ON core.mbo_objective_shares
  FOR SELECT TO app_user
  USING (app.is_org_member(organization_id));

CREATE POLICY mbo_objective_shares_insert ON core.mbo_objective_shares
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_member(organization_id)
    AND EXISTS (
      SELECT 1 FROM core.mbo_objectives o
      WHERE o.id = objective_id
        AND o.organization_id = mbo_objective_shares.organization_id
        AND core.can_manage_mbo_goal_record(o.organization_id, o.owner_id)
    )
  );

CREATE POLICY mbo_objective_shares_update ON core.mbo_objective_shares
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND EXISTS (
      SELECT 1 FROM core.mbo_objectives o
      WHERE o.id = objective_id
        AND o.organization_id = mbo_objective_shares.organization_id
        AND core.can_manage_mbo_goal_record(o.organization_id, o.owner_id)
    )
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND EXISTS (
      SELECT 1 FROM core.mbo_objectives o
      WHERE o.id = objective_id
        AND o.organization_id = mbo_objective_shares.organization_id
        AND core.can_manage_mbo_goal_record(o.organization_id, o.owner_id)
    )
  );

CREATE POLICY mbo_objective_shares_delete ON core.mbo_objective_shares
  FOR DELETE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND EXISTS (
      SELECT 1 FROM core.mbo_objectives o
      WHERE o.id = objective_id
        AND o.organization_id = mbo_objective_shares.organization_id
        AND core.can_manage_mbo_goal_record(o.organization_id, o.owner_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 사이클 설정 쓰기 = admin/owner · 조직장 (D8 잠금 토글). 열람은 멤버 전원.
-- ---------------------------------------------------------------------------

ALTER TABLE core.mbo_cycle_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON core.mbo_cycle_settings;
DROP POLICY IF EXISTS mbo_cycle_settings_select ON core.mbo_cycle_settings;
DROP POLICY IF EXISTS mbo_cycle_settings_insert ON core.mbo_cycle_settings;
DROP POLICY IF EXISTS mbo_cycle_settings_update ON core.mbo_cycle_settings;
DROP POLICY IF EXISTS mbo_cycle_settings_delete ON core.mbo_cycle_settings;

CREATE POLICY mbo_cycle_settings_select ON core.mbo_cycle_settings
  FOR SELECT TO app_user
  USING (app.is_org_member(organization_id));

CREATE POLICY mbo_cycle_settings_insert ON core.mbo_cycle_settings
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_admin_or_owner(organization_id)
    OR core.is_mbo_org_head(organization_id)
  );

CREATE POLICY mbo_cycle_settings_update ON core.mbo_cycle_settings
  FOR UPDATE TO app_user
  USING (
    app.is_org_admin_or_owner(organization_id)
    OR core.is_mbo_org_head(organization_id)
  )
  WITH CHECK (
    app.is_org_admin_or_owner(organization_id)
    OR core.is_mbo_org_head(organization_id)
  );

CREATE POLICY mbo_cycle_settings_delete ON core.mbo_cycle_settings
  FOR DELETE TO app_user
  USING (app.is_org_admin_or_owner(organization_id));

-- ---------------------------------------------------------------------------
-- RPC: soft_delete (G2) / revise (G5)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.soft_delete_mbo_objective(
  p_objective_id uuid,
  p_delete_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_org uuid;
  v_owner uuid;
  v_prev_target text;
  v_prev_due date;
  v_prev_title text;
  v_deleted timestamptz;
  v_uid uuid := app.current_user_id();
BEGIN
  SELECT organization_id, owner_id, target_value, target_date, title, deleted_at
    INTO v_org, v_owner, v_prev_target, v_prev_due, v_prev_title, v_deleted
  FROM core.mbo_objectives
  WHERE id = p_objective_id;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF NOT app.is_org_member(v_org) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT core.can_manage_mbo_goal_record(v_org, v_owner) THEN
    RAISE EXCEPTION 'forbidden: 목표 삭제는 담당자 본인과 관리자만 할 수 있습니다.'
      USING ERRCODE = '42501';
  END IF;
  IF v_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'already deleted';
  END IF;
  IF p_delete_reason IS NULL OR btrim(p_delete_reason) = '' THEN
    RAISE EXCEPTION 'delete_reason required';
  END IF;

  INSERT INTO core.mbo_objective_revisions (
    organization_id, objective_id, previous_target_value, previous_due_date,
    previous_title, unmet_reason, revision_reason, revised_by, change_kind
  ) VALUES (
    v_org, p_objective_id, v_prev_target, v_prev_due,
    v_prev_title, NULL, btrim(p_delete_reason), v_uid, 'delete'
  );

  UPDATE core.mbo_objectives
  SET
    deleted_at = now(),
    deleted_by = v_uid,
    delete_reason = btrim(p_delete_reason),
    revision = revision + 1,
    updated_at = now()
  WHERE id = p_objective_id;

  RETURN jsonb_build_object('ok', true, 'objective_id', p_objective_id, 'deleted_at', now());
END;
$$;

GRANT EXECUTE ON FUNCTION core.soft_delete_mbo_objective(uuid, text) TO app_user, authenticator;

CREATE OR REPLACE FUNCTION core.revise_mbo_goal(
  p_objective_id uuid,
  p_new_target_value text DEFAULT NULL,
  p_new_due_date date DEFAULT NULL,
  p_unmet_reason text DEFAULT NULL,
  p_revision_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_org uuid;
  v_owner uuid;
  v_prev_target text;
  v_prev_due date;
  v_prev_title text;
  v_deleted timestamptz;
  v_uid uuid := app.current_user_id();
BEGIN
  SELECT organization_id, owner_id, target_value, target_date, title, deleted_at
    INTO v_org, v_owner, v_prev_target, v_prev_due, v_prev_title, v_deleted
  FROM core.mbo_objectives
  WHERE id = p_objective_id;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF v_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'deleted';
  END IF;
  IF NOT app.is_org_member(v_org) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT core.can_write_mbo_goal(v_org, v_owner) THEN
    RAISE EXCEPTION 'forbidden: 이 목표를 수정할 권한이 없습니다.'
      USING ERRCODE = '42501';
  END IF;
  IF core.mbo_goals_locked_now(v_org) THEN
    RAISE EXCEPTION 'mbo_goal_locked: 잠금 중에는 목표 내용을 직접 수정할 수 없습니다. 변경 승인 요청을 이용하세요.'
      USING ERRCODE = '42501';
  END IF;
  IF p_revision_reason IS NULL OR btrim(p_revision_reason) = '' THEN
    RAISE EXCEPTION 'revision_reason required';
  END IF;

  INSERT INTO core.mbo_objective_revisions (
    organization_id, objective_id, previous_target_value, previous_due_date,
    previous_title, unmet_reason, revision_reason, revised_by, change_kind
  ) VALUES (
    v_org, p_objective_id, v_prev_target, v_prev_due, v_prev_title,
    NULLIF(btrim(COALESCE(p_unmet_reason, '')), ''), btrim(p_revision_reason), v_uid, 'revise'
  );

  UPDATE core.mbo_objectives
  SET
    target_value = COALESCE(NULLIF(btrim(p_new_target_value), ''), target_value),
    target_date = COALESCE(p_new_due_date, target_date),
    revision = revision + 1,
    updated_at = now()
  WHERE id = p_objective_id;

  RETURN jsonb_build_object(
    'ok', true,
    'objective_id', p_objective_id,
    'previous_target_value', v_prev_target,
    'previous_due_date', v_prev_due
  );
END;
$$;

GRANT EXECUTE ON FUNCTION core.revise_mbo_goal(uuid, text, date, text, text) TO app_user, authenticator;

-- ---------------------------------------------------------------------------
-- G3 데이터 정리: 등록 시 target_value = 비중으로 저장된 행(정정 이력 없음) → 핵심 성공 기준
-- (시스템 컨텍스트라 가드 트리거는 통과)
-- ---------------------------------------------------------------------------

UPDATE core.mbo_objectives o
SET target_value = NULLIF(btrim(COALESCE(o.success_criteria, '')), '')
WHERE o.target_value = o.weight::text
  AND NOT EXISTS (
    SELECT 1 FROM core.mbo_objective_revisions r
    WHERE r.objective_id = o.id AND r.change_kind = 'revise'
  );

NOTIFY pgrst, 'reload schema';
