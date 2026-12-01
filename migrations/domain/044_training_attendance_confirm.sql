-- 교육 출석: 작성자 지명 + 본인 클릭 참석 확인(서명 대체)

ALTER TABLE core.training_attendance
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS confirmed_by_member_id uuid
    REFERENCES core.organization_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirm_user_agent text;

COMMENT ON COLUMN core.training_attendance.confirmed_at IS
  '참석자 본인 클릭 확인 시각(서명 대체). NULL이면 지명 대기.';
COMMENT ON TABLE core.training_attendance IS
  '교육관리: 실시 세션 참석 지명 + 본인 확인. confirmed_at=클릭 서명.';

-- 레거시: 담당자가 일괄 기록한 행은 대행 확정으로 백필
UPDATE core.training_attendance
SET confirmed_at = COALESCE(confirmed_at, recorded_at, created_at, now()),
    confirmed_by_member_id = COALESCE(confirmed_by_member_id, member_id)
WHERE confirmed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_training_attendance_pending_confirm
  ON core.training_attendance (organization_id, member_id)
  WHERE confirmed_at IS NULL;

-- DRAFT 전용 지명 동기화 (비-DRAFT 전면 교체 금지)
CREATE OR REPLACE FUNCTION core.replace_training_session_nominees(
  p_session_id uuid,
  p_member_ids jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.training_sessions%ROWTYPE;
  v_uid uuid := app.current_user_id();
  v_actor uuid;
  v_item jsonb;
  v_attendee uuid;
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
  IF v_doc.status <> 'DRAFT' THEN
    RAISE EXCEPTION 'not draft';
  END IF;

  v_actor := app.current_org_member_id(v_doc.organization_id);
  IF NOT (
    core.can_manage_training_ack(v_doc.organization_id)
    OR (v_doc.created_by IS NOT NULL AND v_doc.created_by = v_actor)
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  DELETE FROM core.training_attendance WHERE session_id = p_session_id;

  IF p_member_ids IS NULL OR jsonb_typeof(p_member_ids) <> 'array' THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_member_ids)
  LOOP
    BEGIN
      IF jsonb_typeof(v_item) = 'string' THEN
        v_attendee := NULLIF(btrim(v_item #>> '{}'), '')::uuid;
      ELSE
        v_attendee := NULLIF(btrim(COALESCE(v_item->>'member_id', v_item->>'id', '')), '')::uuid;
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'invalid member';
    END;
    IF v_attendee IS NULL THEN
      CONTINUE;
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
      organization_id, session_id, member_id, status,
      recorded_by, recorded_at, confirmed_at, confirmed_by_member_id, confirm_user_agent
    ) VALUES (
      v_doc.organization_id, p_session_id, v_attendee, 'PRESENT',
      v_uid, now(), NULL, NULL, NULL
    )
    ON CONFLICT (session_id, member_id) DO NOTHING;
  END LOOP;
END;
$$;

-- 하위 호환: DRAFT에서만 동작, 지명만 동기화(확인 필드 초기화)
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
  v_ids jsonb := '[]'::jsonb;
  v_item jsonb;
  v_attendee text;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    PERFORM core.replace_training_session_nominees(p_session_id, '[]'::jsonb);
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_attendee := NULLIF(btrim(COALESCE(v_item->>'member_id', '')), '');
    IF v_attendee IS NOT NULL THEN
      v_ids := v_ids || jsonb_build_array(v_attendee);
    END IF;
  END LOOP;

  PERFORM core.replace_training_session_nominees(p_session_id, v_ids);
END;
$$;

CREATE OR REPLACE FUNCTION core.confirm_training_session_attendance(
  p_session_id uuid,
  p_user_agent text DEFAULT NULL
)
RETURNS core.training_attendance
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.training_sessions%ROWTYPE;
  v_member uuid;
  v_row core.training_attendance%ROWTYPE;
  v_ua text := NULLIF(btrim(COALESCE(p_user_agent, '')), '');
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
  IF v_doc.status NOT IN ('DRAFT', 'REVIEW_PENDING', 'APPROVAL_PENDING', 'APPROVED') THEN
    RAISE EXCEPTION 'invalid status';
  END IF;

  v_member := app.current_org_member_id(v_doc.organization_id);
  IF v_member IS NULL THEN
    RAISE EXCEPTION 'not a member';
  END IF;

  SELECT * INTO v_row
  FROM core.training_attendance
  WHERE session_id = p_session_id
    AND member_id = v_member
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not nominated';
  END IF;

  IF v_row.confirmed_at IS NOT NULL THEN
    RETURN v_row;
  END IF;

  UPDATE core.training_attendance
  SET
    status = 'PRESENT',
    confirmed_at = now(),
    confirmed_by_member_id = v_member,
    confirm_user_agent = v_ua,
    recorded_by = app.current_user_id(),
    recorded_at = now()
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION core.set_training_attendance_outcome(
  p_session_id uuid,
  p_member_id uuid,
  p_status text
)
RETURNS core.training_attendance
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.training_sessions%ROWTYPE;
  v_status text := upper(NULLIF(btrim(COALESCE(p_status, '')), ''));
  v_row core.training_attendance%ROWTYPE;
BEGIN
  IF app.current_user_id() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF v_status IS NULL OR v_status NOT IN ('ABSENT', 'EXCUSED') THEN
    RAISE EXCEPTION 'invalid status';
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
  IF NOT core.can_manage_training_ack(v_doc.organization_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT * INTO v_row
  FROM core.training_attendance
  WHERE session_id = p_session_id
    AND member_id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not nominated';
  END IF;
  IF v_row.confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION 'already confirmed';
  END IF;

  UPDATE core.training_attendance
  SET
    status = v_status,
    recorded_by = app.current_user_id(),
    recorded_at = now()
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION core.replace_training_session_nominees(uuid, jsonb)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.replace_training_attendance(uuid, jsonb)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.confirm_training_session_attendance(uuid, text)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.set_training_attendance_outcome(uuid, uuid, text)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.replace_training_session_nominees(uuid, jsonb) IS
  'DRAFT 실시 기록 참석 지명 동기화. 비-DRAFT 금지.';
COMMENT ON FUNCTION core.confirm_training_session_attendance(uuid, text) IS
  '지명된 본인이 클릭으로 참석 확인(서명 대체).';
COMMENT ON FUNCTION core.set_training_attendance_outcome(uuid, uuid, text) IS
  'manage: 미확인 지명자에 ABSENT/EXCUSED 설정.';
