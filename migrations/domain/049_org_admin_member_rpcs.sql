-- 조직 관리 P0: 직급 부여/회수·feature grant RPC + can_access_company_app + MBO company_app:mbo 연동
-- 클라이언트 시그니처: dynamicRoleService.assign_or_revoke_member_role / grant_member_feature_permission
-- 게이트: local-auth assertCanAssignMemberRole / assertOrgManager 와 동일 취지

ALTER TABLE core.organization_roles
  ADD COLUMN IF NOT EXISTS rank_order integer NOT NULL DEFAULT 100;

-- ---------------------------------------------------------------------------
-- 헬퍼: feature 또는 직급 permissions 에 키가 true 인지
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.member_permission_flag_true(
  p_feature jsonb,
  p_role_perms jsonb,
  p_keys text[]
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM unnest(p_keys) AS k(key)
    WHERE COALESCE((p_feature->>k.key)::boolean, false)
       OR COALESCE((p_role_perms->>k.key)::boolean, false)
  );
$$;

COMMENT ON FUNCTION core.member_permission_flag_true(jsonb, jsonb, text[]) IS
  'feature_permissions 또는 organization_roles.permissions 에 키가 true인지';

-- ---------------------------------------------------------------------------
-- can_access_company_app — 클라이언트 canAccessCompanyApp 서버 골격
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.can_access_company_app(p_org_id uuid, p_app_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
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

  -- 런처 숨김 앱
  IF p_app_id IN ('research', 'resources', 'supply_restock', 'office_supply') THEN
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

  -- 조직 관리·전원 오픈 앱: 멤버면 허용
  IF p_app_id IN ('org_admin', 'training', 'sop_risk') THEN
    RETURN true;
  END IF;

  -- 전권 역할
  IF v_role IN ('owner', 'admin', 'director', 'super_admin') THEN
    RETURN true;
  END IF;

  v_company_key := 'company_app:' || p_app_id;
  IF COALESCE((v_feature->>v_company_key)::boolean, false)
     OR COALESCE((v_role_perms->>v_company_key)::boolean, false) THEN
    RETURN true;
  END IF;

  -- 담당 직무 키 → 앱 이용 함의 (클라이언트 COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS)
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

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION core.can_access_company_app(uuid, text)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.can_access_company_app(uuid, text) IS
  '사내 게시 앱 접근: 멤버 + 전권/openToAll/company_app:*/duty 키 (클라이언트 canAccessCompanyApp 골격)';

-- ---------------------------------------------------------------------------
-- MBO 쓰기: company_app:mbo OR (기존 mbo:goals:write 유지)
-- ---------------------------------------------------------------------------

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
        OR app.is_org_admin_or_owner(p_org)
        OR COALESCE((r.permissions->>'mbo:goals:write')::boolean, false)
        OR COALESCE((m.feature_permissions->>'mbo:goals:write')::boolean, false)
        OR COALESCE((r.permissions->>'company_app:mbo')::boolean, false)
        OR COALESCE((m.feature_permissions->>'company_app:mbo')::boolean, false)
        OR core.can_access_company_app(p_org, 'mbo')
      )
  );
$$;

GRANT EXECUTE ON FUNCTION core.can_write_mbo_goals(uuid)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.can_write_mbo_goals(uuid) IS
  'MBO 목표 작성: mbo:goals:write 또는 company_app:mbo 또는 org admin/owner';

-- ---------------------------------------------------------------------------
-- assign_or_revoke_member_role
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.assign_or_revoke_member_role(
  p_target_member_id uuid,
  p_new_role_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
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
  v_key text;
  v_val boolean;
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
    v_actor_role IN ('owner', 'admin', 'director', 'super_admin')
    OR core.member_permission_flag_true(
      v_actor_feature,
      v_actor_role_perms,
      ARRAY['roles:assign', 'roles_assign', 'roles:manage']
    );

  IF NOT v_can_manage THEN
    RAISE EXCEPTION '직급/권한 관리 권한이 없습니다.';
  END IF;

  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION '대표이사의 권한은 수정하거나 회수할 수 없습니다.';
  END IF;

  -- 권한 상승 방지: 전권이 아닌 호출자가 본인 미보유 권한 포함 직급 부여 금지
  IF p_new_role_id IS NOT NULL
     AND v_actor_role NOT IN ('owner', 'admin', 'director', 'super_admin') THEN
    SELECT COALESCE(permissions, '{}'::jsonb)
      INTO v_new_perms
    FROM core.organization_roles
    WHERE id = p_new_role_id
      AND tenant_id = v_org_id
    LIMIT 1;

    IF v_new_perms IS NULL THEN
      RAISE EXCEPTION '직급을 찾을 수 없습니다.';
    END IF;

    FOR v_key, v_val IN
      SELECT key, (value = 'true'::jsonb)
      FROM jsonb_each(v_new_perms)
    LOOP
      IF v_val
         AND NOT (
           COALESCE((v_actor_feature->>v_key)::boolean, false)
           OR COALESCE((v_actor_role_perms->>v_key)::boolean, false)
         ) THEN
        RAISE EXCEPTION '권한 상승 방지: 본인이 보유하지 않은 권한(%)을 포함한 직급은 부여할 수 없습니다.', v_key;
      END IF;
    END LOOP;
  ELSIF p_new_role_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM core.organization_roles
      WHERE id = p_new_role_id AND tenant_id = v_org_id
    ) THEN
      RAISE EXCEPTION '직급을 찾을 수 없습니다.';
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
$$;

GRANT EXECUTE ON FUNCTION core.assign_or_revoke_member_role(uuid, uuid, text)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.assign_or_revoke_member_role(uuid, uuid, text) IS
  '멤버 organization_role_id 부여/회수. 위임·상승 방지 + roles:assign 게이트';

-- ---------------------------------------------------------------------------
-- grant_member_feature_permission
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.grant_member_feature_permission(
  p_target_member_id uuid,
  p_feature_key text,
  p_enabled boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_actor_id uuid := app.current_user_id();
  v_org_id uuid;
  v_target_user_id uuid;
  v_feature jsonb;
  v_actor_role text;
  v_actor_feature jsonb;
  v_actor_role_perms jsonb;
  v_can_manage boolean;
  v_next jsonb;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_target_member_id IS NULL THEN
    RAISE EXCEPTION 'p_target_member_id required';
  END IF;
  IF p_feature_key IS NULL OR btrim(p_feature_key) = '' THEN
    RAISE EXCEPTION 'feature_key가 필요합니다.';
  END IF;

  SELECT m.organization_id, m.user_id, COALESCE(m.feature_permissions, '{}'::jsonb)
    INTO v_org_id, v_target_user_id, v_feature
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
    v_actor_role IN ('owner', 'admin', 'director', 'super_admin')
    OR core.member_permission_flag_true(
      v_actor_feature,
      v_actor_role_perms,
      ARRAY['roles:assign', 'roles_assign', 'roles:manage']
    );

  IF NOT v_can_manage THEN
    RAISE EXCEPTION '직급/권한 관리 권한이 없습니다.';
  END IF;

  v_next := v_feature;
  IF p_enabled THEN
    v_next := jsonb_set(v_next, ARRAY[p_feature_key], 'true'::jsonb, true);
  ELSE
    v_next := v_next - p_feature_key;
  END IF;

  UPDATE core.organization_members
  SET feature_permissions = v_next
  WHERE id = p_target_member_id;

  INSERT INTO app.auth_audit_log (
    event_type, actor_user_id, target_user_id, organization_id, detail_json
  ) VALUES (
    'member_feature_permission',
    v_actor_id,
    v_target_user_id,
    v_org_id,
    jsonb_build_object(
      'member_id', p_target_member_id,
      'feature_key', p_feature_key,
      'enabled', p_enabled
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'member_id', p_target_member_id,
    'feature_key', p_feature_key,
    'enabled', p_enabled
  );
END;
$$;

GRANT EXECUTE ON FUNCTION core.grant_member_feature_permission(uuid, text, boolean)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.grant_member_feature_permission(uuid, text, boolean) IS
  '멤버 feature_permissions 키 부여(true) 또는 회수(키 삭제). assertOrgManager 게이트';

NOTIFY pgrst, 'reload schema';
