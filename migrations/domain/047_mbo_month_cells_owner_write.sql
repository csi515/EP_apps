-- MBO 월 칸: 과제 담당자·goals:write·org admin 쓰기 허용
-- (036은 can_write_mbo_goals만 허용 → 담당자 ensure/셀 저장이 막힘)

DROP POLICY IF EXISTS mbo_project_month_cells_insert ON core.mbo_project_month_cells;
DROP POLICY IF EXISTS mbo_project_month_cells_update ON core.mbo_project_month_cells;
DROP POLICY IF EXISTS mbo_project_month_cells_delete ON core.mbo_project_month_cells;

CREATE OR REPLACE FUNCTION core.can_write_mbo_month_cell(p_org uuid, p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT
    app.is_org_admin_or_owner(p_org)
    OR core.can_write_mbo_goals(p_org)
    OR EXISTS (
      SELECT 1
      FROM core.mbo_projects p
      WHERE p.id = p_project_id
        AND p.organization_id = p_org
        AND p.owner_id = app.current_user_id()
    );
$$;

GRANT EXECUTE ON FUNCTION core.can_write_mbo_month_cell(uuid, uuid)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.can_write_mbo_month_cell(uuid, uuid) IS
  '월 칸 쓰기: org admin, mbo:goals:write, 또는 해당 실행 과제 담당자';

CREATE POLICY mbo_project_month_cells_insert ON core.mbo_project_month_cells
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_member(organization_id)
    AND core.can_write_mbo_month_cell(organization_id, project_id)
  );

CREATE POLICY mbo_project_month_cells_update ON core.mbo_project_month_cells
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND core.can_write_mbo_month_cell(organization_id, project_id)
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND core.can_write_mbo_month_cell(organization_id, project_id)
  );

CREATE POLICY mbo_project_month_cells_delete ON core.mbo_project_month_cells
  FOR DELETE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND core.can_write_mbo_month_cell(organization_id, project_id)
  );

NOTIFY pgrst, 'reload schema';
