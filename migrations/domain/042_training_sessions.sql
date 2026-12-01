-- 교육관리: 실시 세션(일시·강사·주제) + 출석 대장 (기존 course/ack 유지)

CREATE TABLE IF NOT EXISTS core.training_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
  course_id uuid REFERENCES core.training_courses(id) ON DELETE SET NULL,
  title text NOT NULL,
  held_at timestamptz NOT NULL,
  instructor_member_id uuid REFERENCES core.organization_members(id) ON DELETE SET NULL,
  instructor_name text,
  location text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT training_sessions_title_chk CHECK (char_length(btrim(title)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_training_sessions_org_held
  ON core.training_sessions (organization_id, held_at DESC);

CREATE INDEX IF NOT EXISTS idx_training_sessions_course
  ON core.training_sessions (course_id)
  WHERE course_id IS NOT NULL;

COMMENT ON TABLE core.training_sessions IS
  '교육관리: 실시 회차(주제·일시·강사). course_id는 선택(단발 기록 허용).';

CREATE TABLE IF NOT EXISTS core.training_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES core.training_sessions(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES core.organization_members(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PRESENT'
    CHECK (status IN ('PRESENT', 'ABSENT', 'EXCUSED')),
  recorded_by uuid,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT training_attendance_session_member_uq UNIQUE (session_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_training_attendance_session
  ON core.training_attendance (session_id);

CREATE INDEX IF NOT EXISTS idx_training_attendance_member
  ON core.training_attendance (organization_id, member_id, recorded_at DESC);

COMMENT ON TABLE core.training_attendance IS
  '교육관리: 실시 세션 출석(담당자 기록). PRESENT/ABSENT/EXCUSED.';

ALTER TABLE core.training_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.training_attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS training_sessions_select ON core.training_sessions;
DROP POLICY IF EXISTS training_sessions_insert ON core.training_sessions;
DROP POLICY IF EXISTS training_sessions_update ON core.training_sessions;
DROP POLICY IF EXISTS training_sessions_delete ON core.training_sessions;

CREATE POLICY training_sessions_select ON core.training_sessions
  FOR SELECT TO app_user
  USING (app.is_org_member(organization_id));

CREATE POLICY training_sessions_insert ON core.training_sessions
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  );

CREATE POLICY training_sessions_update ON core.training_sessions
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  );

CREATE POLICY training_sessions_delete ON core.training_sessions
  FOR DELETE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  );

DROP POLICY IF EXISTS training_attendance_select ON core.training_attendance;
DROP POLICY IF EXISTS training_attendance_insert ON core.training_attendance;
DROP POLICY IF EXISTS training_attendance_update ON core.training_attendance;
DROP POLICY IF EXISTS training_attendance_delete ON core.training_attendance;

CREATE POLICY training_attendance_select ON core.training_attendance
  FOR SELECT TO app_user
  USING (app.is_org_member(organization_id));

CREATE POLICY training_attendance_insert ON core.training_attendance
  FOR INSERT TO app_user
  WITH CHECK (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  );

CREATE POLICY training_attendance_update ON core.training_attendance
  FOR UPDATE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  )
  WITH CHECK (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  );

CREATE POLICY training_attendance_delete ON core.training_attendance
  FOR DELETE TO app_user
  USING (
    app.is_org_member(organization_id)
    AND core.can_manage_training_ack(organization_id)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON core.training_sessions TO app_user, authenticator;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.training_attendance TO app_user, authenticator;

-- 세션 출석 일괄 교체 (원자적)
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
  v_org uuid;
  v_uid uuid := app.current_user_id();
  v_item jsonb;
  v_member uuid;
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT organization_id INTO v_org
  FROM core.training_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF NOT app.is_org_member(v_org) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT core.can_manage_training_ack(v_org) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  DELETE FROM core.training_attendance WHERE session_id = p_session_id;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    BEGIN
      v_member := NULLIF(btrim(COALESCE(v_item->>'member_id', '')), '')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'invalid member';
    END;
    IF v_member IS NULL THEN
      CONTINUE;
    END IF;
    v_status := upper(NULLIF(btrim(COALESCE(v_item->>'status', 'PRESENT')), ''));
    IF v_status IS NULL OR v_status NOT IN ('PRESENT', 'ABSENT', 'EXCUSED') THEN
      v_status := 'PRESENT';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM core.organization_members m
      WHERE m.id = v_member
        AND m.organization_id = v_org
        AND m.is_active = true
        AND m.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'member not in organization';
    END IF;

    INSERT INTO core.training_attendance (
      organization_id, session_id, member_id, status, recorded_by, recorded_at
    ) VALUES (
      v_org, p_session_id, v_member, v_status, v_uid, now()
    );
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION core.replace_training_attendance(uuid, jsonb)
  TO app_user, app_admin, authenticator;

COMMENT ON FUNCTION core.replace_training_attendance(uuid, jsonb) IS
  '교육 실시 세션 출석 일괄 교체(manage only).';
