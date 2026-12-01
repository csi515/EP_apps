-- 교육 실시 기록: 누구나 작성 + 선택적 검토·승인

ALTER TABLE core.training_sessions
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS intended_reviewer_member_id uuid
    REFERENCES core.organization_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS intended_approver_member_id uuid
    REFERENCES core.organization_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS decision_comment text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'training_sessions_status_chk'
      AND conrelid = 'core.training_sessions'::regclass
  ) THEN
    ALTER TABLE core.training_sessions
      ADD CONSTRAINT training_sessions_status_chk
      CHECK (status IN ('DRAFT', 'REVIEW_PENDING', 'APPROVAL_PENDING', 'APPROVED'));
  END IF;
END $$;

-- 마이그레이션 시점 기존 행은 확정본으로 백필
UPDATE core.training_sessions
SET status = 'APPROVED',
    approved_at = COALESCE(approved_at, updated_at, created_at, now())
WHERE status = 'DRAFT';

CREATE INDEX IF NOT EXISTS idx_training_sessions_org_status
  ON core.training_sessions (organization_id, status, held_at DESC);

CREATE OR REPLACE FUNCTION core.can_mutate_training_session_draft(
  p_organization_id uuid,
  p_created_by uuid,
  p_status text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT
    COALESCE(p_status, '') = 'DRAFT'
    AND app.is_org_member(p_organization_id)
    AND (
      core.can_manage_training_ack(p_organization_id)
      OR (
        p_created_by IS NOT NULL
        AND p_created_by = app.current_org_member_id(p_organization_id)
      )
    );
$$;

GRANT EXECUTE ON FUNCTION core.can_mutate_training_session_draft(uuid, uuid, text)
  TO app_user, app_admin, authenticator;

-- RLS: 실시 기록
DROP POLICY IF EXISTS training_sessions_insert ON core.training_sessions;
DROP POLICY IF EXISTS training_sessions_update ON core.training_sessions;
DROP POLICY IF EXISTS training_sessions_delete ON core.training_sessions;

CREATE POLICY training_sessions_insert ON core.training_sessions
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_member(organization_id)
    AND status = 'DRAFT'
    AND created_by = app.current_org_member_id(organization_id)
  );

CREATE POLICY training_sessions_update ON core.training_sessions
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR core.can_mutate_training_session_draft(organization_id, created_by, status)
    )
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR (
        status = 'DRAFT'
        AND created_by = app.current_org_member_id(organization_id)
      )
    )
  );

CREATE POLICY training_sessions_delete ON core.training_sessions
  FOR DELETE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR core.can_mutate_training_session_draft(organization_id, created_by, status)
    )
  );

-- 출석: DRAFT 작성자 또는 manage
DROP POLICY IF EXISTS training_attendance_insert ON core.training_attendance;
DROP POLICY IF EXISTS training_attendance_update ON core.training_attendance;
DROP POLICY IF EXISTS training_attendance_delete ON core.training_attendance;

CREATE POLICY training_attendance_insert ON core.training_attendance
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR EXISTS (
        SELECT 1 FROM core.training_sessions s
        WHERE s.id = session_id
          AND core.can_mutate_training_session_draft(s.organization_id, s.created_by, s.status)
      )
    )
  );

CREATE POLICY training_attendance_update ON core.training_attendance
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR EXISTS (
        SELECT 1 FROM core.training_sessions s
        WHERE s.id = session_id
          AND core.can_mutate_training_session_draft(s.organization_id, s.created_by, s.status)
      )
    )
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR EXISTS (
        SELECT 1 FROM core.training_sessions s
        WHERE s.id = session_id
          AND core.can_mutate_training_session_draft(s.organization_id, s.created_by, s.status)
      )
    )
  );

CREATE POLICY training_attendance_delete ON core.training_attendance
  FOR DELETE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND (
      core.can_manage_training_ack(organization_id)
      OR EXISTS (
        SELECT 1 FROM core.training_sessions s
        WHERE s.id = session_id
          AND core.can_mutate_training_session_draft(s.organization_id, s.created_by, s.status)
      )
    )
  );

CREATE OR REPLACE FUNCTION core.replace_training_attendance(
  p_session_id uuid,
  p_rows jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.training_sessions%ROWTYPE;
  v_uid uuid := app.current_user_id();
  v_member_id uuid;
  v_item jsonb;
  v_attendee uuid;
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO v_doc
  FROM core.training_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF NOT app.is_org_member(v_doc.organization_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  v_member_id := app.current_org_member_id(v_doc.organization_id);
  IF NOT (
    core.can_manage_training_ack(v_doc.organization_id)
    OR (
      v_doc.status = 'DRAFT'
      AND v_doc.created_by IS NOT NULL
      AND v_doc.created_by = v_member_id
    )
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  DELETE FROM core.training_attendance WHERE session_id = p_session_id;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    BEGIN
      v_attendee := NULLIF(btrim(COALESCE(v_item->>'member_id', '')), '')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'invalid member';
    END;
    IF v_attendee IS NULL THEN
      CONTINUE;
    END IF;
    v_status := upper(NULLIF(btrim(COALESCE(v_item->>'status', 'PRESENT')), ''));
    IF v_status IS NULL OR v_status NOT IN ('PRESENT', 'ABSENT', 'EXCUSED') THEN
      v_status := 'PRESENT';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM core.organization_members m
      WHERE m.id = v_attendee
        AND m.organization_id = v_doc.organization_id
        AND m.is_active = true
        AND m.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'member not in organization';
    END IF;

    INSERT INTO core.training_attendance (
      organization_id, session_id, member_id, status, recorded_by, recorded_at
    ) VALUES (
      v_doc.organization_id, p_session_id, v_attendee, v_status, v_uid, now()
    );
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION core.submit_training_session(p_session_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.training_sessions%ROWTYPE;
  v_member uuid;
  v_next text;
BEGIN
  IF app.current_user_id() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO v_doc
  FROM core.training_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF NOT app.is_org_member(v_doc.organization_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_doc.status <> 'DRAFT' THEN
    RAISE EXCEPTION 'not draft';
  END IF;

  v_member := app.current_org_member_id(v_doc.organization_id);
  IF NOT (
    core.can_manage_training_ack(v_doc.organization_id)
    OR (v_doc.created_by IS NOT NULL AND v_doc.created_by = v_member)
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF v_doc.intended_reviewer_member_id IS NOT NULL
     AND v_doc.intended_approver_member_id IS NOT NULL
     AND v_doc.intended_reviewer_member_id = v_doc.intended_approver_member_id
  THEN
    RAISE EXCEPTION 'reviewer and approver must differ';
  END IF;

  IF v_doc.intended_reviewer_member_id IS NOT NULL THEN
    v_next := 'REVIEW_PENDING';
  ELSIF v_doc.intended_approver_member_id IS NOT NULL THEN
    v_next := 'APPROVAL_PENDING';
  ELSE
    v_next := 'APPROVED';
  END IF;

  UPDATE core.training_sessions
  SET
    status = v_next,
    submitted_at = now(),
    approved_at = CASE WHEN v_next = 'APPROVED' THEN now() ELSE NULL END,
    decision_comment = NULL,
    updated_at = now()
  WHERE id = v_doc.id;
END;
$$;

CREATE OR REPLACE FUNCTION core.decide_training_session(
  p_session_id uuid,
  p_action text,
  p_comment text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.training_sessions%ROWTYPE;
  v_member uuid;
  v_action text := lower(NULLIF(btrim(COALESCE(p_action, '')), ''));
  v_comment text := NULLIF(btrim(COALESCE(p_comment, '')), '');
BEGIN
  IF app.current_user_id() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF v_action IS NULL OR v_action NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'invalid action';
  END IF;

  SELECT * INTO v_doc
  FROM core.training_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF NOT app.is_org_member(v_doc.organization_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  v_member := app.current_org_member_id(v_doc.organization_id);

  IF v_action = 'reject' THEN
    IF v_doc.status = 'REVIEW_PENDING' THEN
      IF v_doc.intended_reviewer_member_id IS DISTINCT FROM v_member
         AND NOT core.can_manage_training_ack(v_doc.organization_id)
      THEN
        RAISE EXCEPTION 'forbidden';
      END IF;
    ELSIF v_doc.status = 'APPROVAL_PENDING' THEN
      IF v_doc.intended_approver_member_id IS DISTINCT FROM v_member
         AND NOT core.can_manage_training_ack(v_doc.organization_id)
      THEN
        RAISE EXCEPTION 'forbidden';
      END IF;
    ELSE
      RAISE EXCEPTION 'invalid status';
    END IF;

    UPDATE core.training_sessions
    SET
      status = 'DRAFT',
      decision_comment = v_comment,
      submitted_at = NULL,
      approved_at = NULL,
      updated_at = now()
    WHERE id = v_doc.id;
    RETURN;
  END IF;

  -- approve
  IF v_doc.status = 'REVIEW_PENDING' THEN
    IF v_doc.intended_reviewer_member_id IS DISTINCT FROM v_member
       AND NOT core.can_manage_training_ack(v_doc.organization_id)
    THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
    IF v_doc.intended_approver_member_id IS NOT NULL THEN
      UPDATE core.training_sessions
      SET
        status = 'APPROVAL_PENDING',
        decision_comment = v_comment,
        updated_at = now()
      WHERE id = v_doc.id;
    ELSE
      UPDATE core.training_sessions
      SET
        status = 'APPROVED',
        approved_at = now(),
        decision_comment = v_comment,
        updated_at = now()
      WHERE id = v_doc.id;
    END IF;
    RETURN;
  END IF;

  IF v_doc.status = 'APPROVAL_PENDING' THEN
    IF v_doc.intended_approver_member_id IS DISTINCT FROM v_member
       AND NOT core.can_manage_training_ack(v_doc.organization_id)
    THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
    UPDATE core.training_sessions
    SET
      status = 'APPROVED',
      approved_at = now(),
      decision_comment = v_comment,
      updated_at = now()
    WHERE id = v_doc.id;
    RETURN;
  END IF;

  RAISE EXCEPTION 'invalid status';
END;
$$;

GRANT EXECUTE ON FUNCTION core.replace_training_attendance(uuid, jsonb)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.submit_training_session(uuid)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.decide_training_session(uuid, text, text)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.submit_training_session(uuid) IS
  '실시 기록 제출: 검토/승인 선택에 따라 REVIEW/APPROVAL/즉시 APPROVED';
COMMENT ON FUNCTION core.decide_training_session(uuid, text, text) IS
  '실시 기록 검토·승인 또는 반려(DRAFT 복귀)';
