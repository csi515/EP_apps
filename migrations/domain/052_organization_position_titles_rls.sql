-- 직책 마스터 테이블 RLS·GRANT (051 후속 — PostgREST app_user 접근)
ALTER TABLE core.organization_position_titles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS organization_position_titles_tenant ON core.organization_position_titles;
CREATE POLICY organization_position_titles_tenant ON core.organization_position_titles
  FOR ALL TO app_user
  USING (app.is_org_member(organization_id))
  WITH CHECK (app.is_org_member(organization_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON core.organization_position_titles TO app_user, authenticator;
