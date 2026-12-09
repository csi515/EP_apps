-- 노경 건의 전체 열람: owner/admin 자동 허용 제거 — grievances_manage(또는 feedbacks:read_all) 명시만

CREATE OR REPLACE FUNCTION app.can_manage_grievances(p_org uuid)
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
        COALESCE((r.permissions->>'grievances_manage')::boolean, false)
        OR COALESCE((r.permissions->>'feedbacks:read_all')::boolean, false)
        OR COALESCE((m.feature_permissions->>'grievances_manage')::boolean, false)
        OR COALESCE((m.feature_permissions->>'feedbacks:read_all')::boolean, false)
      )
  );
$$;

COMMENT ON FUNCTION app.can_manage_grievances(uuid) IS
  '노경 건의 담당: grievances_manage 또는 feedbacks:read_all 명시 배정만 (전권 역할 자동 허용 없음)';

NOTIFY pgrst, 'reload schema';
