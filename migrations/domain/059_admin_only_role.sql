-- 059: 관리자 = admin 역할만 (오너 결정 2026-12-10)
--
-- 규칙:
--   * 조직 관리자 권한은 organization_members.role = 'admin' 만 가진다.
--   * owner(대표이사 멤버십)·director 는 관리자가 아니다. 할 수 있는 일은 직급(organization_roles.permissions)과
--     개인 기능 권한(feature_permissions)에서만 나온다 — 일반 직원과 같다.
--     (core.member_role enum 에는 director/super_admin 값이 없다. 플랫폼 super_admin 은 조직 역할이 아니라
--      로그인 계정 메타데이터로 판정되는 플랫폼 운영자이며 여기서 바꾸지 않는다.)
--   * SoT 헬퍼 하나: core.is_org_administrator_role(text) / app.is_org_administrator(uuid).
--     기존 이름 app.is_org_admin_or_owner·core.is_full_member_admin_role 은 호환용으로 남기고 위 헬퍼를 호출한다
--     (정책·함수 11+곳이 이 이름을 쓴다).
--   * 잠금 방지: 조직의 마지막 활성 관리자는 강등·비활성·삭제할 수 없다(RPC + 트리거). 관리자가 없는 기존
--     조직은 이 마이그레이션이 WARNING 으로 보고만 하고 아무도 승격하지 않는다(core.orgs_without_active_admin()).
--   * 조직을 만든 사람은 admin 으로 들어간다(create_organization).
--   * 멱등: CREATE OR REPLACE / DROP ... IF EXISTS.

-- ── SoT 헬퍼 ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core.is_org_administrator_role(p_role text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(p_role = 'admin', false);
$$;

COMMENT ON FUNCTION core.is_org_administrator_role(text) IS
  '조직 관리자 역할 판정 SoT(059): admin 만. owner/director 는 직급·기능 권한으로만 권한을 가진다. 클라이언트 isOrgAdministratorRole 과 동일.';

GRANT EXECUTE ON FUNCTION core.is_org_administrator_role(text) TO app_user, app_admin;

CREATE OR REPLACE FUNCTION app.is_org_administrator(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND core.is_org_administrator_role(m.role::text)
      AND m.is_active = true
      AND m.deleted_at IS NULL
  );
$$;

GRANT EXECUTE ON FUNCTION app.is_org_administrator(uuid) TO app_user, app_admin;

-- 호환 이름: 이름은 그대로 두고 관리자(admin) 판정만 한다
CREATE OR REPLACE FUNCTION app.is_org_admin_or_owner(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT app.is_org_administrator(p_org);
$$;

COMMENT ON FUNCTION app.is_org_admin_or_owner(uuid) IS
  '호환 이름(059부터 admin 만). 새 코드는 app.is_org_administrator 를 쓴다.';

CREATE OR REPLACE FUNCTION core.is_full_member_admin_role(p_role text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT core.is_org_administrator_role(p_role);
$$;

COMMENT ON FUNCTION core.is_full_member_admin_role(text) IS
  '호환 이름(059부터 admin 만) — core.is_org_administrator_role 위임.';

-- 기능 권한 보유: 관리자 또는 개인 기능 권한 또는 직급 권한 (owner 자동 통과 제거)
CREATE OR REPLACE FUNCTION core.member_has_feature_grant(p_org_id uuid, p_feature_key text)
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
    WHERE m.organization_id = p_org_id
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR COALESCE((m.feature_permissions->>p_feature_key)::boolean, false)
        OR COALESCE((r.permissions->>p_feature_key)::boolean, false)
      )
  );
$$;

-- ── 잠금 방지: 마지막 활성 관리자 ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core.member_is_last_active_admin(p_org_id uuid, p_member_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members t
    WHERE t.id = p_member_id
      AND t.organization_id = p_org_id
      AND core.is_org_administrator_role(t.role::text)
      AND t.is_active = true
      AND t.deleted_at IS NULL
  )
  AND NOT EXISTS (
    SELECT 1
    FROM core.organization_members o
    WHERE o.organization_id = p_org_id
      AND o.id <> p_member_id
      AND core.is_org_administrator_role(o.role::text)
      AND o.is_active = true
      AND o.deleted_at IS NULL
  );
$$;

GRANT EXECUTE ON FUNCTION core.member_is_last_active_admin(uuid, uuid) TO app_user, app_admin;

CREATE OR REPLACE FUNCTION core.organization_members_last_admin_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_was_admin boolean := core.is_org_administrator_role(OLD.role::text)
    AND OLD.is_active = true AND OLD.deleted_at IS NULL;
  v_still_admin boolean;
BEGIN
  IF NOT v_was_admin THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    -- 조직 삭제(ON DELETE CASCADE)는 RI 트리거 안에서 실행된다 → 허용
    IF pg_trigger_depth() > 1 THEN
      RETURN OLD;
    END IF;
    v_still_admin := false;
  ELSE
    v_still_admin := core.is_org_administrator_role(NEW.role::text)
      AND NEW.is_active = true AND NEW.deleted_at IS NULL
      AND NEW.organization_id = OLD.organization_id;
  END IF;

  IF v_still_admin THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM core.organization_members o
    WHERE o.organization_id = OLD.organization_id
      AND o.id <> OLD.id
      AND core.is_org_administrator_role(o.role::text)
      AND o.is_active = true
      AND o.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION '마지막 관리자(admin)는 강등·비활성·삭제할 수 없습니다. 다른 관리자를 먼저 지정하세요.'
      USING ERRCODE = 'P0001', HINT = 'last_active_admin';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS organization_members_last_admin_guard ON core.organization_members;
CREATE TRIGGER organization_members_last_admin_guard
  BEFORE UPDATE OF role, is_active, deleted_at, organization_id OR DELETE
  ON core.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION core.organization_members_last_admin_guard();

-- ── 관리자 없는 조직 보고(승격하지 않는다) ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core.orgs_without_active_admin()
RETURNS TABLE (organization_id uuid, organization_name text, active_members bigint, owner_members bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT o.id, o.name::text,
         count(m.id) FILTER (WHERE m.is_active AND m.deleted_at IS NULL),
         count(m.id) FILTER (WHERE m.is_active AND m.deleted_at IS NULL AND m.role = 'owner')
  FROM core.organizations o
  LEFT JOIN core.organization_members m ON m.organization_id = o.id
  GROUP BY o.id, o.name
  HAVING NOT bool_or(COALESCE(m.role = 'admin' AND m.is_active AND m.deleted_at IS NULL, false));
$$;

COMMENT ON FUNCTION core.orgs_without_active_admin() IS
  '운영 보고용(059): 활성 관리자(admin)가 없는 조직. 자동 승격하지 않는다 — 운영자가 관리자를 지정해야 한다.';
REVOKE ALL ON FUNCTION core.orgs_without_active_admin() FROM PUBLIC;

DO $$
DECLARE
  r record;
  v_count int := 0;
BEGIN
  FOR r IN SELECT * FROM core.orgs_without_active_admin() LOOP
    v_count := v_count + 1;
    RAISE WARNING '[059] 활성 관리자(admin)가 없는 조직: % (%), 활성 멤버 %명, owner %명 — 자동 승격하지 않음. 관리자를 지정하세요.',
      r.organization_name, r.organization_id, r.active_members, r.owner_members;
  END LOOP;
  RAISE NOTICE '[059] 관리자 없는 조직 수: %', v_count;
END $$;

-- ── 사업장 정보 수정(RLS): owner → 관리자(admin) ──────────────────────────────────────────
DROP POLICY IF EXISTS organizations_owner_update ON core.organizations;
DROP POLICY IF EXISTS organizations_admin_update ON core.organizations;
CREATE POLICY organizations_admin_update ON core.organizations
  FOR UPDATE
  USING (app.is_org_administrator(id))
  WITH CHECK (app.is_org_administrator(id));

-- ── 역할 목록 기반 함수 재정의(059 이전 최신 정의에서 role 목록만 교체) ───────────────────────
-- core.can_manage_meal_survey(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_manage_meal_survey(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'meal_survey:manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'meal_survey:manage')::boolean, false)
      )
  );
$function$;

-- core.can_manage_office_supply_request(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_manage_office_supply_request(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'office_supply_request:manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'office_supply_request:manage')::boolean, false)
      )
  );
$function$;

-- core.can_manage_volunteer(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_manage_volunteer(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'volunteer:manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'volunteer:manage')::boolean, false)
      )
  );
$function$;

-- core.can_manage_shuttle(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_manage_shuttle(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'shuttle:manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'shuttle:manage')::boolean, false)
      )
  );
$function$;

-- core.can_manage_approvals(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_manage_approvals(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT app.is_org_admin_or_owner(p_org)
    OR EXISTS (
      SELECT 1
      FROM core.organization_members m
      LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
      WHERE m.organization_id = p_org
        AND m.user_id = app.current_user_id()
        AND m.is_active = true
        AND m.deleted_at IS NULL
        AND (
          core.is_org_administrator_role(m.role::text)
          OR COALESCE((r.permissions->>'approval_workflow:manage')::boolean, false)
          OR COALESCE((m.feature_permissions->>'approval_workflow:manage')::boolean, false)
        )
    );
$function$;

-- core.can_manage_supply_restock(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_manage_supply_restock(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'supply_restock:manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'supply_restock:manage')::boolean, false)
      )
  );
$function$;

-- core.can_manage_resources(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_manage_resources(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'resources:manage')::boolean, false)
        OR COALESCE((r.permissions->>'resources_manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'resources:manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'resources_manage')::boolean, false)
      )
  );
$function$;

-- core.can_read_research(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_read_research(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'research:read')::boolean, false)
        OR COALESCE((r.permissions->>'research:write')::boolean, false)
        OR COALESCE((r.permissions->>'research:gate:decide')::boolean, false)
        OR COALESCE((r.permissions->>'rnd_portal:access')::boolean, false)
        OR COALESCE((m.feature_permissions->>'research:read')::boolean, false)
        OR COALESCE((m.feature_permissions->>'research:write')::boolean, false)
        OR COALESCE((m.feature_permissions->>'research:gate:decide')::boolean, false)
        OR COALESCE((m.feature_permissions->>'rnd_portal:access')::boolean, false)
      )
  );
$function$;

-- core.can_write_research(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_write_research(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'research:write')::boolean, false)
        OR COALESCE((m.feature_permissions->>'research:write')::boolean, false)
      )
  );
$function$;

-- core.can_decide_research_gate(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_decide_research_gate(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'research:gate:decide')::boolean, false)
        OR COALESCE((m.feature_permissions->>'research:gate:decide')::boolean, false)
      )
  );
$function$;

-- core.can_write_mbo_goals(uuid): 관리자 = admin 만 (owner 는 직급·기능 권한으로만)
CREATE OR REPLACE FUNCTION core.can_write_mbo_goals(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM core.organization_members m
    LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
    WHERE m.organization_id = p_org
      AND m.user_id = app.current_user_id()
      AND m.is_active = true
      AND m.deleted_at IS NULL
      AND (
        core.is_org_administrator_role(m.role::text)
        OR COALESCE((r.permissions->>'mbo:goals:write')::boolean, false)
        OR COALESCE((m.feature_permissions->>'mbo:goals:write')::boolean, false)
      )
  );
$function$;

-- can_access_company_app: 관리자 = admin, org_admin 은 관리자 + 위임자
CREATE OR REPLACE FUNCTION core.can_access_company_app(p_org_id uuid, p_app_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
DECLARE
  v_role text;
  v_feature jsonb;
  v_role_perms jsonb;
  v_company_key text;
  v_duty_key text;
BEGIN
  IF p_org_id IS NULL OR p_app_id IS NULL OR btrim(p_app_id) = '' THEN
    RETURN false;
  END IF;

  SELECT m.role::text,
         COALESCE(m.feature_permissions, '{}'::jsonb),
         COALESCE(r.permissions, '{}'::jsonb)
    INTO v_role, v_feature, v_role_perms
  FROM core.organization_members m
  LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
  WHERE m.organization_id = p_org_id
    AND m.user_id = app.current_user_id()
    AND m.is_active = true
    AND m.deleted_at IS NULL
  LIMIT 1;

  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  -- 조직 관리: 관리자(admin) 또는 위임자(members:manage·roles:assign·roles:manage·org_structure:manage) — 클라이언트 canEnterOrgAdminApp
  IF p_app_id = 'org_admin' THEN
    RETURN core.is_org_administrator_role(v_role)
      OR COALESCE((v_feature->>'members:manage')::boolean, false)
      OR COALESCE((v_role_perms->>'members:manage')::boolean, false)
      OR COALESCE((v_feature->>'members_manage')::boolean, false)
      OR COALESCE((v_role_perms->>'members_manage')::boolean, false)
      OR COALESCE((v_feature->>'roles:assign')::boolean, false)
      OR COALESCE((v_role_perms->>'roles:assign')::boolean, false)
      OR COALESCE((v_feature->>'roles:manage')::boolean, false)
      OR COALESCE((v_role_perms->>'roles:manage')::boolean, false)
      OR COALESCE((v_feature->>'org_structure:manage')::boolean, false)
      OR COALESCE((v_role_perms->>'org_structure:manage')::boolean, false);
  END IF;

  -- 전원 오픈 앱(런처 숨김이어도 라우트·RPC 허용)
  IF p_app_id IN ('training', 'sop_risk') THEN
    RETURN true;
  END IF;

  -- 런처 숨김(미게시) 앱
  IF p_app_id IN (
    'research',
    'resources',
    'supply_restock',
    'office_supply',
    'shuttle',
    'volunteer'
  ) THEN
    RETURN false;
  END IF;

  -- 전권 역할
  IF core.is_org_administrator_role(v_role) THEN
    RETURN true;
  END IF;

  v_company_key := 'company_app:' || p_app_id;
  -- 명시 차단
  IF (v_feature ? v_company_key) AND COALESCE((v_feature->>v_company_key)::boolean, false) IS NOT TRUE THEN
    RETURN false;
  END IF;
  IF (v_role_perms ? v_company_key)
     AND COALESCE((v_role_perms->>v_company_key)::boolean, false) IS NOT TRUE THEN
    RETURN false;
  END IF;

  IF COALESCE((v_feature->>v_company_key)::boolean, false)
     OR COALESCE((v_role_perms->>v_company_key)::boolean, false) THEN
    RETURN true;
  END IF;

  -- 담당 직무 키 → 앱 이용 함의
  v_duty_key := CASE p_app_id
    WHEN 'resources' THEN 'resources:manage'
    WHEN 'grievances' THEN 'grievances_manage'
    WHEN 'volunteer' THEN 'volunteer:manage'
    WHEN 'shuttle' THEN 'shuttle:manage'
    WHEN 'office_supply' THEN 'office_supply_request:manage'
    WHEN 'supply_restock' THEN 'supply_restock:manage'
    ELSE NULL
  END;

  IF v_duty_key IS NOT NULL
     AND (
       COALESCE((v_feature->>v_duty_key)::boolean, false)
       OR COALESCE((v_role_perms->>v_duty_key)::boolean, false)
     ) THEN
    RETURN true;
  END IF;

  -- 미설정 = 기본 허용
  RETURN true;
END;
$function$;

-- member_admin_actor_can_target: owner 는 더 이상 보호 대상이 아니다(관리자 admin 이 일반 멤버처럼 관리). 위임자는 여전히 staff 대상만
CREATE OR REPLACE FUNCTION core.member_admin_actor_can_target(p_org_id uuid, p_actor_user_id uuid, p_target_member_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
DECLARE
  v_actor_member uuid;
  v_actor_role text;
  v_actor_keys text[];
  v_target_role text;
  v_target_keys text[];
BEGIN
  IF p_actor_user_id IS NULL OR p_target_member_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT m.id, m.role::text,
         core.member_privilege_keys(m.feature_permissions, r.permissions)
    INTO v_actor_member, v_actor_role, v_actor_keys
  FROM core.organization_members m
  LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
  WHERE m.organization_id = p_org_id
    AND m.user_id = p_actor_user_id
    AND m.is_active = true
    AND m.deleted_at IS NULL
  LIMIT 1;

  IF v_actor_role IS NULL THEN
    RETURN false;
  END IF;

  SELECT m.role::text,
         core.member_privilege_keys(m.feature_permissions, r.permissions)
    INTO v_target_role, v_target_keys
  FROM core.organization_members m
  LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
  WHERE m.organization_id = p_org_id
    AND m.id = p_target_member_id
    AND m.deleted_at IS NULL
  LIMIT 1;

  IF v_target_role IS NULL THEN
    RETURN false;
  END IF;

  IF core.is_full_member_admin_role(v_actor_role) THEN
    RETURN true;
  END IF;

  IF v_target_role <> 'staff' THEN
    RETURN false;
  END IF;

  IF core.member_has_leader_scope(p_target_member_id)
     AND NOT core.member_has_leader_scope(v_actor_member) THEN
    RETURN false;
  END IF;

  RETURN v_target_keys <@ v_actor_keys;
END;
$function$;

-- core.admin_reset_member_password(uuid,uuid,text): owner 대상 금지 제거(owner = 일반 멤버)
CREATE OR REPLACE FUNCTION core.admin_reset_member_password(p_org_id uuid, p_member_id uuid, p_new_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
DECLARE
  v_actor uuid := app.current_user_id();
  v_target_user uuid;
  v_target_role core.member_role;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;
  IF NOT core.caller_can_manage_members(p_org_id) THEN
    RAISE EXCEPTION '비밀번호를 재설정할 권한이 없습니다.';
  END IF;
  IF p_new_password IS NULL OR length(p_new_password) < 8 THEN
    RAISE EXCEPTION '비밀번호는 8자 이상이어야 합니다.';
  END IF;

  SELECT user_id, role INTO v_target_user, v_target_role
  FROM core.organization_members
  WHERE id = p_member_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_target_user IS NULL THEN
    RAISE EXCEPTION '대상 임직원을 찾을 수 없습니다.';
  END IF;
  IF NOT core.member_admin_actor_can_target(p_org_id, v_actor, p_member_id) THEN
    RAISE EXCEPTION '권한 상승 방지: 관리자·팀장 등 상위 권한 임직원의 비밀번호는 전권 관리자만 재설정할 수 있습니다.';
  END IF;

  UPDATE app.users
  SET password_hash = crypt(p_new_password, gen_salt('bf')),
      must_change_password = true,
      updated_at = now()
  WHERE id = v_target_user;

  INSERT INTO app.auth_audit_log (
    event_type, actor_user_id, target_user_id, organization_id, detail_json
  )
  VALUES (
    'password_reset_by_admin',
    v_actor,
    v_target_user,
    p_org_id,
    jsonb_build_object('member_id', p_member_id)
  );
END;
$function$;

-- core.assign_or_revoke_member_role(uuid,uuid,text): owner 대상 금지 제거(owner = 일반 멤버)
CREATE OR REPLACE FUNCTION core.assign_or_revoke_member_role(p_target_member_id uuid, p_new_role_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
DECLARE
  v_actor_id uuid := app.current_user_id();
  v_org_id uuid;
  v_target_role text;
  v_target_user_id uuid;
  v_actor_role text;
  v_actor_feature jsonb;
  v_actor_role_perms jsonb;
  v_can_manage boolean;
  v_new_perms jsonb;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_target_member_id IS NULL THEN
    RAISE EXCEPTION 'p_target_member_id required';
  END IF;

  SELECT m.organization_id, m.role::text, m.user_id
    INTO v_org_id, v_target_role, v_target_user_id
  FROM core.organization_members m
  WHERE m.id = p_target_member_id
    AND m.deleted_at IS NULL
  LIMIT 1;

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION '멤버를 찾을 수 없습니다.';
  END IF;

  SELECT m.role::text,
         COALESCE(m.feature_permissions, '{}'::jsonb),
         COALESCE(r.permissions, '{}'::jsonb)
    INTO v_actor_role, v_actor_feature, v_actor_role_perms
  FROM core.organization_members m
  LEFT JOIN core.organization_roles r ON r.id = m.organization_role_id
  WHERE m.user_id = v_actor_id
    AND m.organization_id = v_org_id
    AND m.deleted_at IS NULL
    AND m.is_active = true
  LIMIT 1;

  IF v_actor_role IS NULL THEN
    RAISE EXCEPTION '조직 멤버가 아닙니다.';
  END IF;

  v_can_manage :=
    core.is_full_member_admin_role(v_actor_role)
    OR core.member_permission_flag_true(
      v_actor_feature,
      v_actor_role_perms,
      ARRAY['roles:assign', 'roles_assign', 'roles:manage']
    );

  IF NOT v_can_manage THEN
    RAISE EXCEPTION '직급/권한 관리 권한이 없습니다.';
  END IF;


  IF NOT core.member_admin_actor_can_target(v_org_id, v_actor_id, p_target_member_id) THEN
    RAISE EXCEPTION '권한 상승 방지: 관리자·팀장 등 상위 권한 임직원의 직급은 전권 관리자만 변경할 수 있습니다.';
  END IF;

  IF p_new_role_id IS NOT NULL THEN
    SELECT COALESCE(permissions, '{}'::jsonb)
      INTO v_new_perms
    FROM core.organization_roles
    WHERE id = p_new_role_id
      AND tenant_id = v_org_id
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION '직급을 찾을 수 없습니다.';
    END IF;

    IF NOT core.member_admin_actor_can_grant_keys(v_org_id, v_actor_id, v_new_perms) THEN
      RAISE EXCEPTION '권한 상승 방지: 본인이 보유하지 않은 권한을 포함한 직급은 부여할 수 없습니다.';
    END IF;
  END IF;

  UPDATE core.organization_members
  SET organization_role_id = p_new_role_id
  WHERE id = p_target_member_id;

  INSERT INTO app.auth_audit_log (
    event_type, actor_user_id, target_user_id, organization_id, detail_json
  ) VALUES (
    'member_role_assign',
    v_actor_id,
    v_target_user_id,
    v_org_id,
    jsonb_build_object(
      'member_id', p_target_member_id,
      'new_role_id', p_new_role_id,
      'reason', COALESCE(p_reason, '')
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'member_id', p_target_member_id,
    'organization_role_id', p_new_role_id
  );
END;
$function$;

-- core.admin_deactivate_member(uuid,uuid,boolean): owner 대상 금지 제거(owner = 일반 멤버) + 마지막 관리자 보호
CREATE OR REPLACE FUNCTION core.admin_deactivate_member(p_org_id uuid, p_member_id uuid, p_is_active boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
DECLARE
  v_actor uuid := app.current_user_id();
  v_target_user uuid;
  v_target_role core.member_role;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;
  IF NOT core.caller_can_manage_members(p_org_id) THEN
    RAISE EXCEPTION '임직원 상태를 변경할 권한이 없습니다.';
  END IF;

  SELECT user_id, role INTO v_target_user, v_target_role
  FROM core.organization_members
  WHERE id = p_member_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_target_user IS NULL THEN
    RAISE EXCEPTION '대상 임직원을 찾을 수 없습니다.';
  END IF;
  IF v_target_user = v_actor THEN
    RAISE EXCEPTION '본인 계정은 비활성화할 수 없습니다.';
  END IF;
  IF NOT p_is_active AND core.member_is_last_active_admin(p_org_id, p_member_id) THEN
    RAISE EXCEPTION '마지막 관리자(admin)는 비활성화할 수 없습니다. 다른 관리자를 먼저 지정하세요.';
  END IF;
  IF NOT core.member_admin_actor_can_target(p_org_id, v_actor, p_member_id) THEN
    RAISE EXCEPTION '권한 상승 방지: 관리자·팀장 등 상위 권한 임직원은 전권 관리자만 활성/비활성할 수 있습니다.';
  END IF;

  UPDATE core.organization_members
  SET is_active = p_is_active,
      updated_at = now(),
      token_version = CASE
        WHEN p_is_active THEN token_version
        ELSE token_version + 1
      END
  WHERE id = p_member_id;

  UPDATE app.users
  SET is_active = p_is_active,
      updated_at = now()
  WHERE id = v_target_user;

  IF NOT p_is_active THEN
    UPDATE app.sessions
    SET revoked_at = now()
    WHERE user_id = v_target_user
      AND revoked_at IS NULL;
  END IF;

  INSERT INTO app.auth_audit_log (
    event_type, actor_user_id, target_user_id, organization_id, detail_json
  )
  VALUES (
    CASE WHEN p_is_active THEN 'member_reactivated' ELSE 'member_deactivated' END,
    v_actor,
    v_target_user,
    p_org_id,
    jsonb_build_object('member_id', p_member_id, 'is_active', p_is_active)
  );
END;
$function$;

-- core.admin_delete_member(uuid,uuid): owner 대상 금지 제거(owner = 일반 멤버) + 마지막 관리자 보호
CREATE OR REPLACE FUNCTION core.admin_delete_member(p_org_id uuid, p_member_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
DECLARE
  v_actor uuid := app.current_user_id();
  v_target_user uuid;
  v_target_role core.member_role;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;
  IF NOT core.caller_can_manage_members(p_org_id) THEN
    RAISE EXCEPTION '임직원을 삭제할 권한이 없습니다.';
  END IF;

  SELECT user_id, role INTO v_target_user, v_target_role
  FROM core.organization_members
  WHERE id = p_member_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_target_user IS NULL THEN
    RAISE EXCEPTION '대상 임직원을 찾을 수 없습니다.';
  END IF;
  IF v_target_user = v_actor THEN
    RAISE EXCEPTION '본인 계정은 삭제할 수 없습니다.';
  END IF;
  IF core.member_is_last_active_admin(p_org_id, p_member_id) THEN
    RAISE EXCEPTION '마지막 관리자(admin)는 삭제할 수 없습니다. 다른 관리자를 먼저 지정하세요.';
  END IF;
  IF NOT core.member_admin_actor_can_target(p_org_id, v_actor, p_member_id) THEN
    RAISE EXCEPTION '권한 상승 방지: 관리자·팀장 등 상위 권한 임직원은 전권 관리자만 삭제할 수 있습니다.';
  END IF;

  DELETE FROM core.department_members
  WHERE member_id = p_member_id
    AND organization_id = p_org_id;

  UPDATE core.organization_members
  SET is_active = false,
      deleted_at = now(),
      is_current_context = false,
      token_version = token_version + 1,
      updated_at = now()
  WHERE id = p_member_id;

  UPDATE app.users
  SET is_active = false,
      updated_at = now()
  WHERE id = v_target_user;

  UPDATE app.sessions
  SET revoked_at = now()
  WHERE user_id = v_target_user
    AND revoked_at IS NULL;

  INSERT INTO app.auth_audit_log (
    event_type, actor_user_id, target_user_id, organization_id, detail_json
  )
  VALUES (
    'member_deleted',
    v_actor,
    v_target_user,
    p_org_id,
    jsonb_build_object('member_id', p_member_id)
  );
END;
$function$;

-- create_organization: 조직을 만든 사람은 관리자(admin) — 관리자 없는 조직이 생기지 않게
CREATE OR REPLACE FUNCTION core.create_organization(p_name text, p_business_registration_number text, p_representative_name text, p_business_phone text, p_business_address text, p_industry_category text, p_industry_type text DEFAULT 'personal_plant_ops'::text, p_slug text DEFAULT NULL::text, p_settings jsonb DEFAULT '{}'::jsonb, p_postal text DEFAULT NULL::text, p_sido text DEFAULT NULL::text, p_sigungu text DEFAULT NULL::text, p_dong text DEFAULT NULL::text, p_jibun text DEFAULT NULL::text, p_road_address text DEFAULT NULL::text, p_address_detail text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'app', 'public'
AS $function$
DECLARE
  v_org_id uuid;
  v_user_id uuid := app.current_user_id();
  v_phone text;
  v_display_address text;
  v_public_code varchar(8);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF trim(p_name) = '' THEN
    RAISE EXCEPTION '사업장명을 입력해 주세요.';
  END IF;
  IF trim(p_representative_name) = '' THEN
    RAISE EXCEPTION '대표자명을 입력해 주세요.';
  END IF;
  IF trim(p_business_address) = '' THEN
    RAISE EXCEPTION '사업장 주소를 입력해 주세요.';
  END IF;
  IF trim(p_industry_category) = '' THEN
    RAISE EXCEPTION '업종을 입력해 주세요.';
  END IF;

  v_phone := NULLIF(btrim(COALESCE(p_business_phone, '')), '');
  v_display_address := trim(p_business_address);
  v_public_code := core.generate_public_code();
  p_settings := COALESCE(p_settings, '{}'::jsonb) || jsonb_build_object(
    'representativeName', trim(p_representative_name),
    'businessAddress', v_display_address,
    'industryCategory', trim(p_industry_category),
    'address', v_display_address
  );
  IF v_phone IS NOT NULL THEN
    p_settings := p_settings || jsonb_build_object('businessPhone', v_phone, 'phone', v_phone);
  END IF;

  INSERT INTO core.organizations (
    name, industry_type, slug, settings, public_code,
    postal, sido, sigungu, dong, jibun, road_address, address_detail,
    business_registration_number
  ) VALUES (
    trim(p_name),
    COALESCE(NULLIF(trim(p_industry_type), ''), 'personal_plant_ops'),
    NULLIF(btrim(COALESCE(p_slug, '')), ''),
    p_settings,
    v_public_code,
    NULLIF(btrim(COALESCE(p_postal, '')), ''),
    NULLIF(btrim(COALESCE(p_sido, '')), ''),
    NULLIF(btrim(COALESCE(p_sigungu, '')), ''),
    NULLIF(btrim(COALESCE(p_dong, '')), ''),
    NULLIF(btrim(COALESCE(p_jibun, '')), ''),
    NULLIF(btrim(COALESCE(p_road_address, '')), ''),
    NULLIF(trim(COALESCE(p_address_detail, '')), ''),
    NULLIF(btrim(COALESCE(p_business_registration_number, '')), '')
  )
  RETURNING id INTO v_org_id;

  INSERT INTO core.organization_members (organization_id, user_id, role)
  VALUES (v_org_id, v_user_id, 'admin');

  RETURN v_org_id;
END;
$function$;

NOTIFY pgrst, 'reload schema';
