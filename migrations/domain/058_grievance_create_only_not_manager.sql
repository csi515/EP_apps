-- 058: 노경 건의함 P0 — 접수 전용 권한(whistleblower_grievance:create)이 담당자 권한(grievances_manage)으로 번진 직급 정정
--
-- 배경: 직급 시드의 토큰→권한 매핑이 `whistleblower_grievance:` 접두사를 모두 담당자 권한으로 매핑해,
--   프리셋 '사원'(booking:book, whistleblower_grievance:create, …)이 grievances_manage / feedbacks:read_all 을 가졌다.
--   app.can_manage_grievances(055)가 이 키를 보므로 일반 사원이 전 건의와 작성자(author_user_id)를 열람할 수 있었다.
--   (매핑 수정: src/core/organizations/services/epRoleSeed.ts, server/local-auth/permissionProfiles.ts)
--
-- 이 마이그레이션은 이미 생성된 직급 데이터를 정정한다.
--   - 대상: 이름이 '사원'(프리셋 접수 전용 직급)이고, 담당 키가 켜져 있으며,
--           직급 위임/임직원 관리(roles:assign, members:manage)가 없고,
--           켜진 권한이 사원 기본 묶음(passes·attendance·booking·mbo:goals:read·research:read·rnd_portal:access)
--           + 노경 담당 2키 안에 있는 직급.
--   - 제외: `*`(전권)·manage/read_all 토큰 직급(대표이사·임원 등), 이름이 다른 직급, 담당 키만 가진 업무형 직급.
--   - 개인별 feature_permissions 의 명시 배정(예: grievance@ep.local)은 건드리지 않는다.
-- 멱등: 정정 후에는 담당 키가 꺼져 있어 재실행해도 대상이 없다.

DO $$
DECLARE
  v_count integer;
BEGIN
  UPDATE core.organization_roles r
  SET permissions = r.permissions
        || jsonb_build_object('grievances_manage', false, 'feedbacks:read_all', false)
  WHERE r.name = '사원'
    AND (
      COALESCE((r.permissions->>'grievances_manage')::boolean, false)
      OR COALESCE((r.permissions->>'feedbacks:read_all')::boolean, false)
    )
    AND NOT COALESCE((r.permissions->>'roles:assign')::boolean, false)
    AND NOT COALESCE((r.permissions->>'members:manage')::boolean, false)
    AND NOT COALESCE((r.permissions->>'members_manage')::boolean, false)
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_each(r.permissions) e
      WHERE e.value = 'true'::jsonb
        AND e.key NOT IN (
          'passes', 'attendance', 'booking', 'mbo:goals:read', 'research:read', 'rnd_portal:access',
          'grievances_manage', 'feedbacks:read_all'
        )
    );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RAISE NOTICE '058: 접수 전용 직급에서 노경 담당 권한 회수 %건', v_count;
END $$;

NOTIFY pgrst, 'reload schema';
