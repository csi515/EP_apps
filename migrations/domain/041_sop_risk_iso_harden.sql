-- ISO 문서통제 보강: 승인본 live UPDATE 차단, WORM 결재선, 검토자≠승인자 RPC

-- 1) 클라이언트 UPDATE는 DRAFT만 (manage 포함). 상태 전이는 SECURITY DEFINER RPC만.
DROP POLICY IF EXISTS risk_assessments_update ON core.risk_assessments;
CREATE POLICY risk_assessments_update ON core.risk_assessments
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND status = 'DRAFT'
    AND (
      core.can_manage_risk_assessments(organization_id)
      OR core.can_mutate_risk_assessment_draft(
        organization_id,
        department_id,
        created_by,
        status
      )
    )
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND status = 'DRAFT'
    AND (
      core.can_manage_risk_assessments(organization_id)
      OR core.can_mutate_risk_assessment_draft(
        organization_id,
        department_id,
        created_by,
        status
      )
    )
  );

-- 2) submit: intendedApprover 필수 + 검토자≠승인자
CREATE OR REPLACE FUNCTION core.submit_risk_assessment_for_review(
  p_assessment_id uuid,
  p_reviewer_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.risk_assessments%ROWTYPE;
  v_uid uuid := app.current_user_id();
  v_approver_id uuid;
  v_approver_text text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'reviewer required';
  END IF;

  SELECT * INTO v_doc
  FROM core.risk_assessments
  WHERE id = p_assessment_id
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
  IF NOT core.can_mutate_risk_assessment_draft(
    v_doc.organization_id,
    v_doc.department_id,
    v_doc.created_by,
    v_doc.status
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM core.organization_members m
    WHERE m.organization_id = v_doc.organization_id
      AND m.user_id = p_reviewer_id
      AND m.is_active = true
      AND m.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'reviewer not in organization';
  END IF;

  v_approver_text := NULLIF(btrim(COALESCE(v_doc.snapshot_payload->>'intendedApproverId', '')), '');
  IF v_approver_text IS NULL THEN
    RAISE EXCEPTION 'approver required';
  END IF;
  BEGIN
    v_approver_id := v_approver_text::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'approver required';
  END;
  IF v_approver_id = p_reviewer_id THEN
    RAISE EXCEPTION 'reviewer and approver must differ';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM core.organization_members m
    WHERE m.organization_id = v_doc.organization_id
      AND m.user_id = v_approver_id
      AND m.is_active = true
      AND m.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'approver not in organization';
  END IF;

  DELETE FROM core.document_approval_lines WHERE assessment_id = v_doc.id;

  INSERT INTO core.document_approval_lines (
    assessment_id, organization_id, step_order, step_type,
    assignee_id, assignee_name, action_status, action_at
  ) VALUES (
    v_doc.id, v_doc.organization_id, 1, 'DRAFT',
    v_doc.created_by, core.risk_assessment_user_display_name(v_doc.created_by),
    'APPROVED', now()
  );

  INSERT INTO core.document_approval_lines (
    assessment_id, organization_id, step_order, step_type,
    assignee_id, assignee_name, action_status
  ) VALUES (
    v_doc.id, v_doc.organization_id, 2, 'REVIEW',
    p_reviewer_id, core.risk_assessment_user_display_name(p_reviewer_id),
    'WAIT'
  );

  UPDATE core.risk_assessments
  SET
    status = 'REVIEW_PENDING',
    snapshot_payload = jsonb_set(
      COALESCE(snapshot_payload, '{}'::jsonb),
      '{intendedReviewerId}',
      to_jsonb(p_reviewer_id::text),
      true
    ),
    updated_at = now()
  WHERE id = v_doc.id;
END;
$$;

-- 3) approve: WORM에 approval_lines 동결, version conflict 시 예외
CREATE OR REPLACE FUNCTION core.approve_risk_assessment_step(
  p_assessment_id uuid,
  p_step_order int,
  p_comment text DEFAULT NULL,
  p_signature text DEFAULT NULL,
  p_next_assignee_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.risk_assessments%ROWTYPE;
  v_line core.document_approval_lines%ROWTYPE;
  v_uid uuid := app.current_user_id();
  v_sig text := NULLIF(btrim(COALESCE(p_signature, '')), '');
  v_rev_type text;
  v_rev_reason text;
  v_payload jsonb;
  v_lines jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_step_order NOT IN (2, 3) THEN
    RAISE EXCEPTION 'invalid step';
  END IF;
  IF v_sig IS NULL THEN
    RAISE EXCEPTION 'signature required';
  END IF;

  SELECT * INTO v_doc
  FROM core.risk_assessments
  WHERE id = p_assessment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF NOT app.is_org_member(v_doc.organization_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT * INTO v_line
  FROM core.document_approval_lines
  WHERE assessment_id = v_doc.id
    AND step_order = p_step_order
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'line not found';
  END IF;
  IF v_line.action_status <> 'WAIT' THEN
    RAISE EXCEPTION 'line not waiting';
  END IF;
  IF v_line.assignee_id <> v_uid THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF p_step_order = 2 THEN
    IF v_doc.status <> 'REVIEW_PENDING' THEN
      RAISE EXCEPTION 'invalid status';
    END IF;
    IF p_next_assignee_id IS NULL THEN
      RAISE EXCEPTION 'approver required';
    END IF;
    IF p_next_assignee_id = v_uid THEN
      RAISE EXCEPTION 'reviewer and approver must differ';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM core.organization_members m
      WHERE m.organization_id = v_doc.organization_id
        AND m.user_id = p_next_assignee_id
        AND m.is_active = true
        AND m.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'approver not in organization';
    END IF;

    UPDATE core.document_approval_lines
    SET
      action_status = 'APPROVED',
      comment = NULLIF(btrim(COALESCE(p_comment, '')), ''),
      signature_data = v_sig,
      action_at = now()
    WHERE id = v_line.id;

    DELETE FROM core.document_approval_lines
    WHERE assessment_id = v_doc.id AND step_order = 3;

    INSERT INTO core.document_approval_lines (
      assessment_id, organization_id, step_order, step_type,
      assignee_id, assignee_name, action_status
    ) VALUES (
      v_doc.id, v_doc.organization_id, 3, 'APPROVE',
      p_next_assignee_id, core.risk_assessment_user_display_name(p_next_assignee_id),
      'WAIT'
    );

    UPDATE core.risk_assessments
    SET
      status = 'APPROVAL_PENDING',
      snapshot_payload = jsonb_set(
        COALESCE(snapshot_payload, '{}'::jsonb),
        '{intendedApproverId}',
        to_jsonb(p_next_assignee_id::text),
        true
      ),
      updated_at = now()
    WHERE id = v_doc.id;
    RETURN;
  END IF;

  IF v_doc.status <> 'APPROVAL_PENDING' THEN
    RAISE EXCEPTION 'invalid status';
  END IF;

  UPDATE core.document_approval_lines
  SET
    action_status = 'APPROVED',
    comment = NULLIF(btrim(COALESCE(p_comment, '')), ''),
    signature_data = v_sig,
    action_at = now()
  WHERE id = v_line.id;

  v_rev_type := COALESCE(
    NULLIF(btrim(v_doc.snapshot_payload->>'_pendingRevisionType'), ''),
    CASE WHEN v_doc.current_version <= 1 THEN 'INITIAL' ELSE 'PERIODIC' END
  );
  IF v_rev_type NOT IN ('INITIAL', 'PERIODIC', 'OCCASIONAL') THEN
    v_rev_type := 'PERIODIC';
  END IF;
  v_rev_reason := COALESCE(
    NULLIF(btrim(v_doc.snapshot_payload->>'_pendingRevisionReason'), ''),
    CASE WHEN v_rev_type = 'INITIAL' THEN '최초 승인' ELSE '승인 완료' END
  );

  v_payload := COALESCE(v_doc.snapshot_payload, '{}'::jsonb);

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'step_order', l.step_order,
        'step_type', l.step_type,
        'assignee_id', l.assignee_id,
        'assignee_name', l.assignee_name,
        'action_status', l.action_status,
        'action_at', l.action_at,
        'comment', l.comment,
        'has_signature', (NULLIF(btrim(COALESCE(l.signature_data, '')), '') IS NOT NULL)
      )
      ORDER BY l.step_order
    ),
    '[]'::jsonb
  )
  INTO v_lines
  FROM core.document_approval_lines l
  WHERE l.assessment_id = v_doc.id;

  INSERT INTO core.risk_assessment_revisions (
    assessment_id,
    organization_id,
    version,
    revision_type,
    revision_reason,
    snapshot_payload,
    approved_by,
    approved_at
  ) VALUES (
    v_doc.id,
    v_doc.organization_id,
    v_doc.current_version,
    v_rev_type,
    v_rev_reason,
    jsonb_build_object(
      'id', v_doc.id,
      'document_no', v_doc.document_no,
      'title', v_doc.title,
      'process_name', v_doc.process_name,
      'department_id', v_doc.department_id,
      'current_version', v_doc.current_version,
      'status', 'APPROVED',
      'revised_by', v_payload->>'_pendingRevisedBy',
      'revised_by_name', v_payload->>'_pendingRevisedByName',
      'revised_at', v_payload->>'_pendingRevisedAt',
      'approval_lines', v_lines,
      'payload', v_payload
    ),
    v_uid,
    now()
  );

  UPDATE core.risk_assessments
  SET
    status = 'APPROVED',
    snapshot_payload = (COALESCE(snapshot_payload, '{}'::jsonb)
      - '_pendingRevisionType'
      - '_pendingRevisionReason'
      - '_pendingRevisedBy'
      - '_pendingRevisedByName'
      - '_pendingRevisedAt'),
    updated_at = now()
  WHERE id = v_doc.id;

  SELECT * INTO v_doc FROM core.risk_assessments WHERE id = p_assessment_id;
  PERFORM core.seed_risk_assessment_repledges(v_doc);
END;
$$;

GRANT EXECUTE ON FUNCTION core.submit_risk_assessment_for_review(uuid, uuid)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.approve_risk_assessment_step(uuid, int, text, text, uuid)
  TO app_user, app_admin, authenticator;

COMMENT ON POLICY risk_assessments_update ON core.risk_assessments IS
  'ISO: client UPDATE only while DRAFT; status transitions via SECURITY DEFINER RPC.';
COMMENT ON FUNCTION core.submit_risk_assessment_for_review(uuid, uuid) IS
  'ISO: require intendedApprover and reviewer <> approver before opening review.';
COMMENT ON FUNCTION core.approve_risk_assessment_step(uuid, int, text, text, uuid) IS
  'ISO: freeze approval_lines into WORM revision; fail hard on version conflict.';
