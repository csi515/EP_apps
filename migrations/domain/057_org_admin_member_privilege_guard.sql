-- 057: 조직 관리(org_admin) P0 — 임직원 관리 위임자 권한 상승 방지
--
-- 배경(docs/specs/org_admin.md §9 P0 #1·#2):
--   members:manage 위임자가 owner 가 아닌 관리자(admin) 비밀번호를 재설정하고,
--   admin/manager 계정을 발급하고, 관리자 계정을 비활성·삭제할 수 있었다.
--
-- 규칙(전권 = owner/admin/director/super_admin):
--   * 전권: 대표(owner) 대상 금지 외 기존과 동일.
--   * 위임자(전권 아님, members:manage 또는 roles:assign):
--       - 대상 기본 역할 staff 만 (admin·manager·owner 금지)
--       - 대상 실효 권한 키(company_app:* 제외, 별칭 정규화)가 위임자 보유 키의 부분집합
--       - 대상이 DESCENDANTS/GLOBAL(조직장) 배치면 위임자도 조직장 배치일 때만
--       - 발급: base_role staff · SELF_ONLY · 직급 권한은 본인 보유 이내
--       - 기능 권한 부여: 본인 미보유 키 부여 금지
--   * caller_can_manage_members 는 director/super_admin 도 전권으로 인정(P1 #3 정합).
--
-- 클라이언트/로컬 인증 동일 규칙: src/domain/memberAdminPrivilege.ts

-- ---------------------------------------------------------------------------
-- 헬퍼
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.is_full_member_admin_role(p_role text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(p_role IN ('owner', 'admin', 'director', 'super_admin'), false);
$$;

CREATE OR REPLACE FUNCTION core.normalize_member_privilege_key(p_key text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_key
    WHEN 'members_manage' THEN 'members:manage'
    WHEN 'roles_assign' THEN 'roles:assign'
    WHEN 'roles:manage' THEN 'roles:assign'
    WHEN 'feedbacks:read_all' THEN 'grievances_manage'
    WHEN 'resources_manage' THEN 'resources:manage'
    ELSE p_key
  END;
$$;

-- true 인 권한 키(정규화, company_app:* 제외)
CREATE OR REPLACE FUNCTION core.member_privilege_keys(p_feature jsonb, p_role_perms jsonb)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(array_agg(DISTINCT core.normalize_member_privilege_key(e.key)), ARRAY[]::text[])
  FROM (
    SELECT key, value FROM jsonb_each(
      CASE WHEN jsonb_typeof(p_feature) = 'object' THEN p_feature ELSE '{}'::jsonb END
    )
    UNION ALL
    SELECT key, value FROM jsonb_each(
      CASE WHEN jsonb_typeof(p_role_perms) = 'object' THEN p_role_perms ELSE '{}'::jsonb END
    )
  ) e
  WHERE e.value = 'true'::jsonb
    AND e.key NOT LIKE 'company_app:%';
$$;

CREATE OR REPLACE FUNCTION core.member_has_leader_scope(p_member_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM core.department_members dm
    WHERE dm.member_id = p_member_id
      AND dm.scope_type IN ('DESCENDANTS', 'GLOBAL')
  );
$$;

-- 내부 판정(명시적 actor). 대표(owner/director) 대상은 항상 false.
CREATE OR REPLACE FUNCTION core.member_admin_actor_can_target(
  p_org_id uuid,
  p_actor_user_id uuid,
  p_target_member_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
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

  IF v_target_role IS NULL OR v_target_role IN ('owner', 'director') THEN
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
$$;

REVOKE ALL ON FUNCTION core.member_admin_actor_can_target(uuid, uuid, uuid) FROM PUBLIC;

-- 부여하려는 권한 묶음이 actor 보유 이내인지(전권은 항상 true)
CREATE OR REPLACE FUNCTION core.member_admin_actor_can_grant_keys(
  p_org_id uuid,
  p_actor_user_id uuid,
  p_grant jsonb
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_actor_role text;
  v_actor_keys text[];
BEGIN
  SELECT m.role::text,
         core.member_privilege_keys(m.feature_permissions, r.permissions)
    INTO v_actor_role, v_actor_keys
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
  IF core.is_full_member_admin_role(v_actor_role) THEN
    RETURN true;
  END IF;
  RETURN core.member_privilege_keys(p_grant, '{}'::jsonb) <@ v_actor_keys;
END;
$$;

REVOKE ALL ON FUNCTION core.member_admin_actor_can_grant_keys(uuid, uuid, jsonb) FROM PUBLIC;

-- UI 용(현재 사용자 기준)
CREATE OR REPLACE FUNCTION core.caller_can_admin_member(p_org_id uuid, p_target_member_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT core.member_admin_actor_can_target(p_org_id, app.current_user_id(), p_target_member_id);
$$;

GRANT EXECUTE ON FUNCTION core.caller_can_admin_member(uuid, uuid) TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.caller_can_admin_member(uuid, uuid) IS
  '현재 사용자가 대상 임직원을 관리(비번·활성·삭제·직급·기능권한)할 수 있는지. 위임자는 staff·권한 부분집합만';

-- ---------------------------------------------------------------------------
-- caller_can_manage_members — 전권 판정 통일(director/super_admin 포함)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.caller_can_manage_members(p_org_id uuid)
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
        core.is_full_member_admin_role(m.role::text)
        OR COALESCE((m.feature_permissions->>'members:manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'members_manage')::boolean, false)
        OR COALESCE((r.permissions->>'members:manage')::boolean, false)
        OR COALESCE((r.permissions->>'members_manage')::boolean, false)
      )
  );
$$;

GRANT EXECUTE ON FUNCTION core.caller_can_manage_members(uuid) TO app_user, app_admin, authenticator;

-- ---------------------------------------------------------------------------
-- admin_provision_member — 위임자 staff·SELF_ONLY·직급 권한 부분집합
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.admin_provision_member(
  p_org_id uuid,
  p_login_id text,
  p_password text,
  p_full_name text,
  p_base_role core.member_role DEFAULT 'staff',
  p_organization_role_id uuid DEFAULT NULL,
  p_department_id uuid DEFAULT NULL,
  p_scope_type varchar(16) DEFAULT 'SELF_ONLY'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_actor uuid := app.current_user_id();
  v_login text := lower(btrim(p_login_id));
  v_name text := NULLIF(btrim(COALESCE(p_full_name, '')), '');
  v_user_id uuid;
  v_staff_id uuid;
  v_member_id uuid;
  v_scope text := COALESCE(NULLIF(btrim(p_scope_type), ''), 'SELF_ONLY');
  v_actor_role text;
  v_role_perms jsonb;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;
  IF NOT core.caller_can_manage_members(p_org_id) THEN
    RAISE EXCEPTION '임직원을 등록할 권한이 없습니다.';
  END IF;
  IF v_login IS NULL OR length(v_login) < 2 THEN
    RAISE EXCEPTION '아이디는 2자 이상이어야 합니다.';
  END IF;
  IF p_password IS NULL OR length(p_password) < 8 THEN
    RAISE EXCEPTION '비밀번호는 8자 이상이어야 합니다.';
  END IF;
  IF p_base_role = 'owner' THEN
    RAISE EXCEPTION '대표이사(owner) 역할은 직접 발급할 수 없습니다.';
  END IF;
  IF v_scope NOT IN ('GLOBAL', 'DESCENDANTS', 'SELF_ONLY') THEN
    RAISE EXCEPTION '잘못된 부서 스코프입니다.';
  END IF;

  SELECT m.role::text INTO v_actor_role
  FROM core.organization_members m
  WHERE m.organization_id = p_org_id
    AND m.user_id = v_actor
    AND m.is_active = true
    AND m.deleted_at IS NULL
  LIMIT 1;

  IF NOT core.is_full_member_admin_role(v_actor_role) THEN
    IF p_base_role <> 'staff' THEN
      RAISE EXCEPTION '권한 상승 방지: 위임 관리자는 일반 직원(staff) 계정만 발급할 수 있습니다.';
    END IF;
    IF p_department_id IS NOT NULL AND v_scope <> 'SELF_ONLY' THEN
      RAISE EXCEPTION '권한 상승 방지: 위임 관리자는 조직장(하위 부서 관리) 배치로 발급할 수 없습니다.';
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM app.users WHERE lower(login_id) = v_login) THEN
    RAISE EXCEPTION '이미 사용 중인 아이디입니다.';
  END IF;

  IF p_organization_role_id IS NOT NULL THEN
    SELECT COALESCE(permissions, '{}'::jsonb) INTO v_role_perms
    FROM core.organization_roles
    WHERE id = p_organization_role_id AND tenant_id = p_org_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION '유효하지 않은 직급입니다.';
    END IF;
    IF NOT core.member_admin_actor_can_grant_keys(p_org_id, v_actor, v_role_perms) THEN
      RAISE EXCEPTION '권한 상승 방지: 본인이 보유하지 않은 권한을 포함한 직급으로는 발급할 수 없습니다.';
    END IF;
  END IF;

  IF p_department_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM core.departments
      WHERE id = p_department_id AND organization_id = p_org_id
    ) THEN
      RAISE EXCEPTION '유효하지 않은 부서입니다.';
    END IF;
  END IF;

  INSERT INTO app.users (login_id, email, password_hash, full_name, must_change_password, is_active)
  VALUES (
    v_login,
    NULL,
    crypt(p_password, gen_salt('bf')),
    v_name,
    true,
    true
  )
  RETURNING id INTO v_user_id;

  INSERT INTO core.staff (organization_id, user_id, name, email, status, department_id)
  VALUES (
    p_org_id,
    v_user_id,
    COALESCE(v_name, v_login),
    NULL,
    'active',
    p_department_id
  )
  RETURNING id INTO v_staff_id;

  INSERT INTO core.organization_members (
    organization_id, user_id, role, staff_id, organization_role_id, is_active, feature_permissions
  )
  VALUES (
    p_org_id,
    v_user_id,
    p_base_role,
    v_staff_id,
    p_organization_role_id,
    true,
    '{}'::jsonb
  )
  RETURNING id INTO v_member_id;

  IF p_department_id IS NOT NULL THEN
    INSERT INTO core.department_members (
      organization_id, department_id, member_id, scope_type
    )
    VALUES (p_org_id, p_department_id, v_member_id, v_scope)
    ON CONFLICT (department_id, member_id) DO UPDATE
      SET scope_type = EXCLUDED.scope_type;
  END IF;

  INSERT INTO app.auth_audit_log (
    event_type, actor_user_id, target_user_id, organization_id, detail_json
  )
  VALUES (
    'member_provisioned',
    v_actor,
    v_user_id,
    p_org_id,
    jsonb_build_object(
      'login_id', v_login,
      'member_id', v_member_id,
      'staff_id', v_staff_id,
      'base_role', p_base_role,
      'organization_role_id', p_organization_role_id,
      'department_id', p_department_id
    )
  );

  RETURN jsonb_build_object(
    'user_id', v_user_id,
    'member_id', v_member_id,
    'staff_id', v_staff_id,
    'login_id', v_login,
    'full_name', v_name,
    'must_change_password', true
  );
END;
$$;

GRANT EXECUTE ON FUNCTION core.admin_provision_member(
  uuid, text, text, text, core.member_role, uuid, uuid, varchar
) TO app_user, app_admin, authenticator;

-- ---------------------------------------------------------------------------
-- admin_reset_member_password — 위임자 대상 제한
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.admin_reset_member_password(
  p_org_id uuid,
  p_member_id uuid,
  p_new_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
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
  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION '대표이사의 비밀번호는 이 경로로 재설정할 수 없습니다.';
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
$$;

GRANT EXECUTE ON FUNCTION core.admin_reset_member_password(uuid, uuid, text)
  TO app_user, app_admin, authenticator;

-- ---------------------------------------------------------------------------
-- admin_deactivate_member / admin_delete_member — 위임자 대상 제한
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION core.admin_deactivate_member(
  p_org_id uuid,
  p_member_id uuid,
  p_is_active boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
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
  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION '대표이사는 비활성화할 수 없습니다.';
  END IF;
  IF v_target_user = v_actor THEN
    RAISE EXCEPTION '본인 계정은 비활성화할 수 없습니다.';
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
$$;

GRANT EXECUTE ON FUNCTION core.admin_deactivate_member(uuid, uuid, boolean)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.admin_deactivate_member(uuid, uuid, boolean) IS
  '임직원 활성/비활성. 비활성 시 세션 파기·token_version 증가. 대표·본인 금지, 위임자는 staff·권한 부분집합만';

CREATE OR REPLACE FUNCTION core.admin_delete_member(
  p_org_id uuid,
  p_member_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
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
  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION '대표이사는 삭제할 수 없습니다.';
  END IF;
  IF v_target_user = v_actor THEN
    RAISE EXCEPTION '본인 계정은 삭제할 수 없습니다.';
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
$$;

GRANT EXECUTE ON FUNCTION core.admin_delete_member(uuid, uuid)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.admin_delete_member(uuid, uuid) IS
  '임직원 소프트 삭제(deleted_at). 부서 배치 제거·세션 파기. 대표·본인 금지, 위임자는 staff·권한 부분집합만';

-- ---------------------------------------------------------------------------
-- assign_or_revoke_member_role — 위임자 대상 제한 + 별칭 정규화 상승 방지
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

  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION '대표이사의 권한은 수정하거나 회수할 수 없습니다.';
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
$$;

GRANT EXECUTE ON FUNCTION core.assign_or_revoke_member_role(uuid, uuid, text)
  TO app_user, app_admin, authenticator;

-- ---------------------------------------------------------------------------
-- grant_member_feature_permission — 위임자 대상 제한 + 미보유 키 부여 금지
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
    core.is_full_member_admin_role(v_actor_role)
    OR core.member_permission_flag_true(
      v_actor_feature,
      v_actor_role_perms,
      ARRAY['roles:assign', 'roles_assign', 'roles:manage']
    );

  IF NOT v_can_manage THEN
    RAISE EXCEPTION '직급/권한 관리 권한이 없습니다.';
  END IF;

  IF NOT core.is_full_member_admin_role(v_actor_role) THEN
    IF NOT core.member_admin_actor_can_target(v_org_id, v_actor_id, p_target_member_id) THEN
      RAISE EXCEPTION '권한 상승 방지: 관리자·팀장 등 상위 권한 임직원의 기능 권한은 전권 관리자만 변경할 수 있습니다.';
    END IF;
    IF p_enabled
       AND p_feature_key NOT LIKE 'company_app:%'
       AND NOT core.member_admin_actor_can_grant_keys(
         v_org_id, v_actor_id, jsonb_build_object(p_feature_key, true)
       ) THEN
      RAISE EXCEPTION '권한 상승 방지: 본인이 보유하지 않은 권한(%)은 부여할 수 없습니다.', p_feature_key;
    END IF;
  END IF;

  v_next := v_feature;
  IF p_feature_key LIKE 'company_app:%' THEN
    -- 앱 이용: 허용=키 삭제(기본 허용), 차단=false
    IF p_enabled THEN
      v_next := v_next - p_feature_key;
    ELSE
      v_next := jsonb_set(v_next, ARRAY[p_feature_key], 'false'::jsonb, true);
    END IF;
  ELSIF p_enabled THEN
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
    'enabled', p_enabled,
    'feature_permissions', v_next
  );
END;
$$;

GRANT EXECUTE ON FUNCTION core.grant_member_feature_permission(uuid, text, boolean)
  TO app_user, app_admin, authenticator;

-- ---------------------------------------------------------------------------
-- 직접 쓰기 차단 — organization_members / organization_roles
--
-- 기존 tenant_isolation(ALL, is_org_member)은 조직 멤버 누구나 PostgREST로
--   organization_members.role / feature_permissions / organization_role_id 를 직접 UPDATE 하거나
--   organization_roles.permissions 를 고쳐 스스로 전권을 얻을 수 있게 했다(위 RPC 가드를 우회).
-- 읽기는 멤버 전체에 유지하고, 쓰기는 owner/admin 만 직접 허용한다.
-- 위임자·시스템 경로는 SECURITY DEFINER RPC(위 함수들)·local-auth(테이블 소유자)로 쓰며 RLS 대상이 아니다.
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS tenant_isolation ON core.organization_members;
DROP POLICY IF EXISTS organization_members_select ON core.organization_members;
DROP POLICY IF EXISTS organization_members_admin_insert ON core.organization_members;
DROP POLICY IF EXISTS organization_members_admin_update ON core.organization_members;
DROP POLICY IF EXISTS organization_members_admin_delete ON core.organization_members;

CREATE POLICY organization_members_select ON core.organization_members
  FOR SELECT
  USING (app.is_org_member(organization_id));
CREATE POLICY organization_members_admin_insert ON core.organization_members
  FOR INSERT
  WITH CHECK (app.is_org_admin_or_owner(organization_id));
CREATE POLICY organization_members_admin_update ON core.organization_members
  FOR UPDATE
  USING (app.is_org_admin_or_owner(organization_id))
  WITH CHECK (app.is_org_admin_or_owner(organization_id));
CREATE POLICY organization_members_admin_delete ON core.organization_members
  FOR DELETE
  USING (app.is_org_admin_or_owner(organization_id));

DROP POLICY IF EXISTS tenant_isolation ON core.organization_roles;
DROP POLICY IF EXISTS organization_roles_select ON core.organization_roles;
DROP POLICY IF EXISTS organization_roles_admin_insert ON core.organization_roles;
DROP POLICY IF EXISTS organization_roles_admin_update ON core.organization_roles;
DROP POLICY IF EXISTS organization_roles_admin_delete ON core.organization_roles;

CREATE POLICY organization_roles_select ON core.organization_roles
  FOR SELECT
  USING (app.is_org_member(tenant_id));
CREATE POLICY organization_roles_admin_insert ON core.organization_roles
  FOR INSERT
  WITH CHECK (app.is_org_admin_or_owner(tenant_id));
CREATE POLICY organization_roles_admin_update ON core.organization_roles
  FOR UPDATE
  USING (app.is_org_admin_or_owner(tenant_id))
  WITH CHECK (app.is_org_admin_or_owner(tenant_id));
CREATE POLICY organization_roles_admin_delete ON core.organization_roles
  FOR DELETE
  USING (app.is_org_admin_or_owner(tenant_id));

NOTIFY pgrst, 'reload schema';
