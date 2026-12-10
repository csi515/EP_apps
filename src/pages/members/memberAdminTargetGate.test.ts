/**
 * 실행: npx tsx src/pages/members/memberAdminTargetGate.test.ts
 * 임직원 관리 화면 — 위임자 대상·발급 옵션 게이트 (서버 057 과 동일 규칙)
 */
import assert from 'node:assert/strict';
import {
  buildCallerMemberAdminContext,
  canCallerAdminMember,
  filterProvisionableRoles,
  provisionBaseRoleOptions,
} from './memberAdminTargetGate';

const STAFF_ROLE = { attendance: true, booking: true, grievances_manage: true };
const BUJANG_ROLE = { ...STAFF_ROLE, policies: true, 'roles:assign': true, 'members:manage': true };

// ── UI 게이트 어댑터 ──
const roles = [
  { id: 'r-staff', permissions: STAFF_ROLE },
  { id: 'r-bujang', permissions: BUJANG_ROLE },
];
const caller = buildCallerMemberAdminContext({
  role: 'staff',
  featurePermissions: null,
  selfRow: {
    role: 'staff',
    organization_role_id: 'r-staff',
    feature_permissions: { 'members:manage': true },
    department_scope_type: 'SELF_ONLY',
  },
  roles,
});
assert.equal(caller.hasLeaderScope, false);
assert.equal(canCallerAdminMember(caller, { role: 'staff', organization_role_id: 'r-staff' }, roles), true);
assert.equal(canCallerAdminMember(caller, { role: 'staff', organization_role_id: 'r-bujang' }, roles), false);
assert.equal(canCallerAdminMember(caller, { role: 'admin' }, roles), false);
assert.equal(
  canCallerAdminMember(caller, { role: 'staff', organization_role_id: 'r-staff', department_scope_type: 'DESCENDANTS' }, roles),
  false,
);
assert.deepEqual(provisionBaseRoleOptions(caller), ['staff']);
assert.deepEqual(filterProvisionableRoles(caller, roles).map((r) => r.id), ['r-staff']);
const adminCaller = buildCallerMemberAdminContext({ role: 'admin', roles });
assert.deepEqual(provisionBaseRoleOptions(adminCaller), ['staff', 'manager', 'admin']);
assert.deepEqual(filterProvisionableRoles(adminCaller, roles).map((r) => r.id), ['r-staff', 'r-bujang']);
assert.equal(canCallerAdminMember(adminCaller, { role: 'manager' }, roles), true);
assert.equal(canCallerAdminMember(adminCaller, { role: 'owner' }, roles), false);

console.info('memberAdminTargetGate.test: ok');
