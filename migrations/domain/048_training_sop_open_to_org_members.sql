-- 교육관리·SOP/위험성평가: UI「조직 멤버 전원 관리」와 RLS 정렬
-- can_manage_* 는 활성 조직 멤버면 true (레거시 manage 키·admin 특별 케이스는 하위 호환으로 유지)

CREATE OR REPLACE FUNCTION core.can_manage_training_ack(p_org uuid)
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
      AND m.is_active = true
      AND m.deleted_at IS NULL
  );
$$;

COMMENT ON FUNCTION core.can_manage_training_ack(uuid) IS
  '교육관리: 활성 조직 멤버면 관리 가능 (런처 openToAllMembers 정책과 정렬)';

CREATE OR REPLACE FUNCTION core.can_manage_risk_assessments(p_org uuid)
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
      AND m.is_active = true
      AND m.deleted_at IS NULL
  );
$$;

COMMENT ON FUNCTION core.can_manage_risk_assessments(uuid) IS
  'SOP·위험성평가: 활성 조직 멤버면 관리 가능 (런처 openToAllMembers 정책과 정렬)';

-- PostgREST: NOTIFY pgrst, 'reload schema';
