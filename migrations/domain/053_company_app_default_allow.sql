-- 사내 앱 기본 허용: 멤버면 게시 앱 이용, company_app:* 명시 false만 차단.
-- 조직 관리(org_admin)는 전권 역할만. grant 회수 시 company_app 키는 false 저장.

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

  -- 조직 관리: 전권 역할만
  IF p_app_id = 'org_admin' THEN
    RETURN v_role IN ('owner', 'admin', 'director', 'super_admin');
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
  IF v_role IN ('owner', 'admin', 'director', 'super_admin') THEN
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
$$;

COMMENT ON FUNCTION core.can_access_company_app(uuid, text) IS
  '사내 게시 앱 접근: 기본 허용, company_app:* 명시 false 차단, org_admin은 전권만';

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

COMMENT ON FUNCTION core.grant_member_feature_permission(uuid, text, boolean) IS
  'feature_permissions 부여/회수. company_app:* 는 허용=키삭제·차단=false, 그 외는 허용=true·회수=키삭제';

NOTIFY pgrst, 'reload schema';
