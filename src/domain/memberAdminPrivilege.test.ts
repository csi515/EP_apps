/**
 * 실행: npx tsx src/domain/memberAdminPrivilege.test.ts
 * 조직 관리 P0 — 임직원 관리 위임자 권한 상승 방지 (SQL 057 과 동일 규칙)
 */
import assert from 'node:assert/strict';
import {
  allowedProvisionBaseRoles,
  canMemberAdminTarget,
  checkGrantablePermissions,
  checkMemberAdminTarget,
  checkProvisionRequest,
  isFullMemberAdminRole,
  isLastActiveAdmin,
  memberPrivilegeKeys,
  type MemberAdminActor,
} from './memberAdminPrivilege';

const STAFF_ROLE = { attendance: true, booking: true, grievances_manage: true };
const BUJANG_ROLE = { ...STAFF_ROLE, policies: true, 'roles:assign': true, 'members:manage': true };

const delegate: MemberAdminActor = {
  role: 'staff',
  featurePermissions: { 'members:manage': true, 'roles:assign': true, 'company_app:mbo': false },
  rolePermissions: STAFF_ROLE,
  hasLeaderScope: false,
};
const admin: MemberAdminActor = { role: 'admin' };
const owner: MemberAdminActor = { role: 'owner' };

// ── 키 정규화 ──
assert.deepEqual(
  [...memberPrivilegeKeys({ members_manage: true, 'company_app:mbo': true, x: false }, { 'roles:manage': true })].sort(),
  ['members:manage', 'roles:assign'],
);
// 059(오너 결정): 관리자 = admin 만(+ 레거시 플랫폼 super_admin). owner/director 는 관리자가 아니다.
assert.equal(isFullMemberAdminRole('admin'), true);
assert.equal(isFullMemberAdminRole('super_admin'), true);
assert.equal(isFullMemberAdminRole('owner'), false);
assert.equal(isFullMemberAdminRole('director'), false);
assert.equal(isFullMemberAdminRole('manager'), false);
assert.equal(isFullMemberAdminRole('staff'), false);

// ── 대상 판정 (P0 #1 비밀번호 재설정·#2 비활성/삭제·직급/기능권한) ──
const staffPeer = { role: 'staff', rolePermissions: STAFF_ROLE };
assert.equal(canMemberAdminTarget(delegate, staffPeer), true, '위임자 → 동급 사원');
assert.equal(canMemberAdminTarget(delegate, { role: 'admin' }), false, '위임자 → 관리자');
assert.equal(canMemberAdminTarget(delegate, { role: 'manager', rolePermissions: STAFF_ROLE }), false, '위임자 → manager');
assert.equal(canMemberAdminTarget(delegate, { role: 'owner' }), false, '위임자 → 대표');
assert.equal(
  canMemberAdminTarget(delegate, { role: 'staff', rolePermissions: STAFF_ROLE, featurePermissions: { 'mbo:goals:write': true } }),
  false,
  '위임자 → 미보유 권한 보유 직원',
);
assert.equal(
  canMemberAdminTarget(delegate, { role: 'staff', rolePermissions: STAFF_ROLE, hasLeaderScope: true }),
  false,
  '위임자 → 조직장(DESCENDANTS) 배치 직원',
);
assert.equal(
  canMemberAdminTarget({ ...delegate, hasLeaderScope: true }, { role: 'staff', rolePermissions: STAFF_ROLE, hasLeaderScope: true }),
  true,
  '조직장 위임자 → 조직장 배치 동급 직원',
);
assert.equal(
  canMemberAdminTarget(delegate, { role: 'staff', featurePermissions: { members_manage: true } }),
  true,
  '별칭(members_manage)은 정규화되어 부분집합 판정',
);
assert.equal(
  canMemberAdminTarget(delegate, { role: 'staff', featurePermissions: { 'company_app:grievances': true } }),
  true,
  'company_app:* 는 권한 비교에서 제외',
);
assert.equal(canMemberAdminTarget(admin, { role: 'admin' }), true, '전권 → 관리자');
assert.equal(canMemberAdminTarget(admin, { role: 'manager' }), true, '전권 → manager');
// 059: owner 는 위임 키가 없으면 아무도 관리 못 하고(관리자 아님), 관리자는 owner 를 일반 멤버처럼 관리한다
assert.equal(canMemberAdminTarget(owner, { role: 'admin' }), false, '대표(owner) → 관리자: 불가(059)');
assert.equal(canMemberAdminTarget(owner, staffPeer), false, '위임 키 없는 owner → 사원: 불가');
assert.equal(
  canMemberAdminTarget({ role: 'owner', rolePermissions: BUJANG_ROLE }, staffPeer),
  true,
  '직급(members:manage) 가진 owner 는 위임자처럼 사원 관리',
);
assert.equal(
  canMemberAdminTarget({ role: 'owner', rolePermissions: BUJANG_ROLE }, { role: 'admin' }),
  false,
  '직급 가진 owner 도 관리자 대상은 불가(규칙 11)',
);
assert.equal(canMemberAdminTarget(admin, { role: 'owner' }), true, '관리자 → 대표(owner) 멤버: 허용(059)');
assert.equal(canMemberAdminTarget(admin, { role: 'director' }), true, '관리자 → director: 허용(059)');
const denied = checkMemberAdminTarget(delegate, { role: 'admin' });
assert.equal(denied.ok, false);
assert.match(denied.ok ? '' : denied.reason, /권한 상승 방지/);

// ── 발급 (P0 #2) ──
assert.deepEqual(allowedProvisionBaseRoles('staff'), ['staff']);
assert.deepEqual(allowedProvisionBaseRoles('manager'), ['staff']);
assert.deepEqual(allowedProvisionBaseRoles('admin'), ['staff', 'manager', 'admin']);
assert.deepEqual(allowedProvisionBaseRoles('owner'), ['staff'], '059: owner 는 관리자 발급 불가');
assert.equal(checkProvisionRequest(delegate, { baseRole: 'admin' }).ok, false);
assert.equal(checkProvisionRequest(delegate, { baseRole: 'manager' }).ok, false);
assert.equal(checkProvisionRequest(delegate, { baseRole: 'staff', scopeType: 'DESCENDANTS' }).ok, false);
assert.equal(checkProvisionRequest(delegate, { baseRole: 'staff', organizationRolePermissions: BUJANG_ROLE }).ok, false);
assert.equal(checkProvisionRequest(delegate, { baseRole: 'staff', organizationRolePermissions: STAFF_ROLE }).ok, true);
assert.equal(checkProvisionRequest(admin, { baseRole: 'admin', scopeType: 'DESCENDANTS', organizationRolePermissions: BUJANG_ROLE }).ok, true);
assert.equal(checkProvisionRequest(admin, { baseRole: 'owner' }).ok, false, 'owner 발급은 누구도 불가');

// ── 기능 권한 부여 ──
assert.equal(checkGrantablePermissions(delegate, { 'mbo:goals:write': true }).ok, false);
assert.equal(checkGrantablePermissions(delegate, { members_manage: true }).ok, true);
assert.equal(checkGrantablePermissions(delegate, { 'company_app:mbo': true }).ok, true);
assert.equal(checkGrantablePermissions(admin, { 'mbo:goals:write': true }).ok, true);

// ── 잠금 방지(059): 마지막 활성 관리자 ──
assert.equal(isLastActiveAdmin({ role: 'admin', isActive: true }, 1), true);
assert.equal(isLastActiveAdmin({ role: 'admin', isActive: true }, 2), false);
assert.equal(isLastActiveAdmin({ role: 'admin', isActive: false }, 1), false, '이미 비활성이면 대상 아님');
assert.equal(isLastActiveAdmin({ role: 'owner', isActive: true }, 0), false, 'owner 는 관리자 아님');
assert.equal(isLastActiveAdmin({ role: 'staff', isActive: true }, 1), false);

console.info('memberAdminPrivilege.test: ok');
