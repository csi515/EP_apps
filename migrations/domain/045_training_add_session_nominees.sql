-- 확정·결재 중 세션: manage만 누락 인원 INSERT-only (기존 명단 삭제·교체 금지)

CREATE OR REPLACE FUNCTION core.add_training_session_nominees(
  p_session_id uuid,
  p_member_ids jsonb
)
RETURNS integer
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
  v_inserted integer := 0;
  v_rowcount integer := 0;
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
  IF NOT core.can_manage_training_ack(v_doc.organization_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_doc.status NOT IN ('REVIEW_PENDING', 'APPROVAL_PENDING', 'APPROVED') THEN
    RAISE EXCEPTION 'invalid status for add-only nominees';
  END IF;

  v_actor := app.current_org_member_id(v_doc.organization_id);

  IF p_member_ids IS NULL OR jsonb_typeof(p_member_ids) <> 'array' THEN
    RETURN 0;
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
      v_actor, now(), NULL, NULL, NULL
    )
    ON CONFLICT (session_id, member_id) DO NOTHING;

    GET DIAGNOSTICS v_rowcount = ROW_COUNT;
    v_inserted := v_inserted + v_rowcount;
  END LOOP;

  RETURN v_inserted;
END;
$$;

GRANT EXECUTE ON FUNCTION core.add_training_session_nominees(uuid, jsonb)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.add_training_session_nominees(uuid, jsonb) IS
  '교육관리: REVIEW/APPROVAL/APPROVED 세션에 manage만 누락 대상자 INSERT-only. 기존 명단 불변.';
