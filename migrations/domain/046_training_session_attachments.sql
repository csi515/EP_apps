-- 교육 실시 증빙 첨부 (현장 사진 / 교안) — PG bytea SoT

CREATE TABLE IF NOT EXISTS core.training_session_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES core.training_sessions(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('PHOTO', 'MATERIAL')),
  file_name text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 15728640),
  storage_path text NOT NULL,
  /** base64 payload — PostgREST 호환; 오브젝트 스토리지 이전 시 storage_path 사용 */
  content text NOT NULL,
  uploaded_by uuid REFERENCES core.organization_members(id) ON DELETE SET NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_training_session_attachments_session
  ON core.training_session_attachments (session_id, kind);

COMMENT ON TABLE core.training_session_attachments IS
  '교육관리: 실시 세션 증빙(PHOTO 최대 2, MATERIAL). content=base64 텍스트 SoT.';

ALTER TABLE core.training_session_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS training_session_attachments_select ON core.training_session_attachments;
CREATE POLICY training_session_attachments_select
  ON core.training_session_attachments FOR SELECT
  USING (app.is_org_member(organization_id));

DROP POLICY IF EXISTS training_session_attachments_insert ON core.training_session_attachments;
CREATE POLICY training_session_attachments_insert
  ON core.training_session_attachments FOR INSERT
  WITH CHECK (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR EXISTS (
        SELECT 1 FROM core.training_sessions s
        WHERE s.id = session_id
          AND s.organization_id = organization_id
          AND s.created_by = app.current_org_member_id(organization_id)
      )
    )
  );

DROP POLICY IF EXISTS training_session_attachments_delete ON core.training_session_attachments;
CREATE POLICY training_session_attachments_delete
  ON core.training_session_attachments FOR DELETE
  USING (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR EXISTS (
        SELECT 1 FROM core.training_sessions s
        WHERE s.id = session_id
          AND s.organization_id = organization_id
          AND s.created_by = app.current_org_member_id(organization_id)
      )
    )
  );

GRANT SELECT, INSERT, DELETE ON core.training_session_attachments TO app_user, app_admin, authenticator;
