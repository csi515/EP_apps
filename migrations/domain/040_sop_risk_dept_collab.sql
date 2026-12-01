-- 작업표준·위험성평가: 동일 부서 초안 공동편집 + 개정 기안 메타 + 구성원 실명 목록

CREATE OR REPLACE FUNCTION core.is_risk_assessment_dept_member(
  p_organization_id uuid,
  p_department_id uuid,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT COALESCE(
    (
      SELECT true
      FROM core.department_members dm
      JOIN core.organization_members m
        ON m.id = dm.member_id
       AND m.organization_id = dm.organization_id
      WHERE dm.organization_id = p_organization_id
        AND dm.department_id = p_department_id
        AND m.user_id = p_user_id
        AND m.is_active = true
        AND m.deleted_at IS NULL
      LIMIT 1
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION core.can_mutate_risk_assessment_draft(
  p_organization_id uuid,
  p_department_id uuid,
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
    p_status = 'DRAFT'
    AND app.current_user_id() IS NOT NULL
    AND app.is_org_member(p_organization_id)
    AND (
      p_created_by = app.current_user_id()
      OR core.can_manage_risk_assessments(p_organization_id)
      OR (
        p_department_id IS NOT NULL
        AND core.is_risk_assessment_dept_member(
          p_organization_id,
          p_department_id,
          app.current_user_id()
        )
      )
    );
$$;

DROP POLICY IF EXISTS risk_assessments_update ON core.risk_assessments;
CREATE POLICY risk_assessments_update ON core.risk_assessments
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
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
    AND (
      core.can_manage_risk_assessments(organization_id)
      OR (
        status = 'DRAFT'
        AND core.can_mutate_risk_assessment_draft(
          organization_id,
          department_id,
          created_by,
          status
        )
      )
    )
  );

-- DELETE는 작성자/관리자만 (공동편집자도 삭제 불가)
DROP POLICY IF EXISTS risk_assessments_delete ON core.risk_assessments;
CREATE POLICY risk_assessments_delete ON core.risk_assessments
  FOR DELETE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND status = 'DRAFT'
    AND (
      core.can_manage_risk_assessments(organization_id)
      OR created_by = app.current_user_id()
    )
  );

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

CREATE OR REPLACE FUNCTION core.revise_risk_assessment(
  p_assessment_id uuid,
  p_revision_type text,
  p_revision_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, app, public
AS $$
DECLARE
  v_doc core.risk_assessments%ROWTYPE;
  v_uid uuid := app.current_user_id();
  v_type text := upper(NULLIF(btrim(COALESCE(p_revision_type, '')), ''));
  v_reason text := NULLIF(btrim(COALESCE(p_revision_reason, '')), '');
  v_payload jsonb;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF v_type IS NULL OR v_type NOT IN ('PERIODIC', 'OCCASIONAL') THEN
    RAISE EXCEPTION 'invalid revision type';
  END IF;
  IF v_reason IS NULL OR char_length(v_reason) < 4 THEN
    RAISE EXCEPTION 'revision reason required';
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
  IF v_doc.status NOT IN ('APPROVED', 'LOCKED') THEN
    RAISE EXCEPTION 'invalid status';
  END IF;
  IF v_doc.created_by <> v_uid
     AND NOT core.can_manage_risk_assessments(v_doc.organization_id)
     AND NOT (
       v_doc.department_id IS NOT NULL
       AND core.is_risk_assessment_dept_member(
         v_doc.organization_id,
         v_doc.department_id,
         v_uid
       )
     )
  THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  DELETE FROM core.document_approval_lines WHERE assessment_id = v_doc.id;

  v_name := core.risk_assessment_user_display_name(v_uid);
  v_payload := COALESCE(v_doc.snapshot_payload, '{}'::jsonb);
  v_payload := jsonb_set(v_payload, '{_pendingRevisionType}', to_jsonb(v_type), true);
  v_payload := jsonb_set(v_payload, '{_pendingRevisionReason}', to_jsonb(v_reason), true);
  v_payload := jsonb_set(v_payload, '{_pendingRevisedBy}', to_jsonb(v_uid::text), true);
  v_payload := jsonb_set(v_payload, '{_pendingRevisedByName}', to_jsonb(COALESCE(v_name, v_uid::text)), true);
  v_payload := jsonb_set(v_payload, '{_pendingRevisedAt}', to_jsonb(to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), true);

  UPDATE core.risk_assessments
  SET
    status = 'DRAFT',
    current_version = v_doc.current_version + 1,
    occasional_review_required = (v_type = 'OCCASIONAL'),
    snapshot_payload = v_payload,
    updated_at = now()
  WHERE id = v_doc.id;
END;
$$;

-- 최종 승인 시 pending 개정 메타는 payload에 남기고 헤더에서는 정리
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
      'payload', v_payload
    ),
    v_uid,
    now()
  )
  ON CONFLICT (assessment_id, version) DO NOTHING;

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

CREATE OR REPLACE FUNCTION core.list_risk_org_members(p_organization_id uuid)
RETURNS TABLE (
  user_id uuid,
  role text,
  full_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = core, app, public
AS $$
  SELECT
    m.user_id,
    m.role::text,
    COALESCE(
      NULLIF(btrim(u.full_name), ''),
      NULLIF(btrim(u.login_id), ''),
      m.role::text
    ) AS full_name
  FROM core.organization_members m
  JOIN app.users u ON u.id = m.user_id
  WHERE m.organization_id = p_organization_id
    AND m.is_active = true
    AND m.deleted_at IS NULL
    AND app.is_org_member(p_organization_id)
  ORDER BY full_name ASC, m.user_id ASC;
$$;

GRANT EXECUTE ON FUNCTION core.is_risk_assessment_dept_member(uuid, uuid, uuid)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.can_mutate_risk_assessment_draft(uuid, uuid, uuid, text)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.list_risk_org_members(uuid)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.submit_risk_assessment_for_review(uuid, uuid)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.revise_risk_assessment(uuid, text, text)
  TO app_user, app_admin, authenticator;
GRANT EXECUTE ON FUNCTION core.approve_risk_assessment_step(uuid, int, text, text, uuid)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.is_risk_assessment_dept_member(uuid, uuid, uuid) IS
  '위험성평가 문서 부서의 활성 구성원 여부';
COMMENT ON FUNCTION core.can_mutate_risk_assessment_draft(uuid, uuid, uuid, text) IS
  '초안 저장/검토요청: 작성자·동일 부서원·안전관리자';
COMMENT ON FUNCTION core.list_risk_org_members(uuid) IS
  '조직 멤버 실명 목록 (app.users.full_name)';
