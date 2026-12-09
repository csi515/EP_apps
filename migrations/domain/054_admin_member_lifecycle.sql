-- 임직원 활성/비활성 세션 파기 보강 + 소프트 삭제(admin_delete_member)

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

COMMENT ON FUNCTION core.admin_deactivate_member(uuid, uuid, boolean) IS
  '임직원 활성/비활성. 비활성 시 세션 파기·token_version 증가. 대표·본인 금지';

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
  '임직원 소프트 삭제(deleted_at). 부서 배치 제거·세션 파기. 대표·본인 금지';

NOTIFY pgrst, 'reload schema';
