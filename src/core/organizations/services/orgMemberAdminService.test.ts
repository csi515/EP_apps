/**
 * 실행: npx tsx src/core/organizations/services/orgMemberAdminService.test.ts
 */
import assert from 'node:assert/strict';
import {
  enrichMembersWithOrgTreePlacement,
  generateInitialPassword,
  summarizeMemberEffectiveAccess,
} from './orgMemberAdminService';
import type { DynamicMemberRow, DynamicRoleRow } from './dynamicRoleService';
import { EMPTY_ROLE_PERMISSIONS } from '@/domain/permissions';
import { listAssignablePublishedApps } from '@/pages/workspace/publishedCompanyApps';

const member: DynamicMemberRow = {
  id: 'm1',
  user_id: 'u1',
  role: 'staff',
  organization_role_id: 'r1',
  login_id: 'kim.cs',
  name: '김철수',
  feature_permissions: {
    'company_app:mbo': true,
  },
};

const role: DynamicRoleRow = {
  id: 'r1',
  name: '팀원',
  description: '',
  is_system: false,
  permissions: { ...EMPTY_ROLE_PERMISSIONS, 'mbo:goals:read': true },
};

const assignableCount = listAssignablePublishedApps().filter((a) => a.id !== 'org_admin').length;
const summary = summarizeMemberEffectiveAccess(member, role);
assert.equal(summary.total, assignableCount);
assert.equal(summary.byApp.length, assignableCount);
assert.ok(summary.granted >= 1);
assert.ok(summary.byApp.some((a) => a.appId === 'mbo' && a.state === 'granted'));

/** 기본 허용 → 명시 차단 시 granted 감소 */
const defaultAllow = summarizeMemberEffectiveAccess(
  { ...member, feature_permissions: {} },
  role
);
const afterDeny = summarizeMemberEffectiveAccess(
  {
    ...member,
    feature_permissions: {
      'company_app:mbo': false,
      'company_app:grievances': false,
    },
  },
  role
);
assert.equal(defaultAllow.granted, assignableCount);
assert.ok(afterDeny.granted < defaultAllow.granted);
assert.ok(afterDeny.byApp.some((a) => a.appId === 'mbo' && a.state === 'denied'));
assert.ok(afterDeny.byApp.some((a) => a.appId === 'grievances' && a.state === 'denied'));

const pwd = generateInitialPassword(12);
assert.equal(pwd.length, 12);

/** 조직도 주 배치가 임직원 소속 표시를 덮어씀 (로컬 join 값과 불일치해도 트리 우선) */
{
  const stale: DynamicMemberRow = {
    ...member,
    department_id: 'stale-dept',
    department_name: '구버전부서',
    department_path: '/stale/',
    department_scope_type: 'SELF_ONLY',
  };
  const [aligned] = enrichMembersWithOrgTreePlacement(
    [stale],
    [{ id: 'd-real', name: '생산파트', path: '/d-real/', unitKind: '파트' }],
    [
      {
        id: 'dm1',
        member_id: 'm1',
        department_id: 'd-real',
        scope_type: 'DESCENDANTS',
        position_title: '파트장',
      },
    ],
  );
  assert.equal(aligned.department_id, 'd-real');
  assert.equal(aligned.department_name, '생산파트');
  assert.equal(aligned.department_path, '/d-real/');
  assert.equal(aligned.department_scope_type, 'DESCENDANTS');
  assert.equal(aligned.department_position_title, '파트장');
  assert.equal(aligned.department_unit_kind, '파트');
}

console.log('orgMemberAdminService.test.ts: ok');
