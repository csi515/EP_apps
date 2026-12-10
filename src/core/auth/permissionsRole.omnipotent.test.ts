/**
 * 실행: npx tsx src/core/auth/permissionsRole.omnipotent.test.ts
 */
import assert from 'node:assert/strict';
import { isOmnipotentOrgRole, isOrgAdmin } from './permissionsRole';
import {
  canManageRoles,
  canManageOrgStructure,
  evaluateMemberAccess,
  getCallerEffectivePermissions,
  ROLE_PERMISSION_KEYS,
} from '@/domain/permissions';

// 059(오너 결정): 전권(관리자) = admin 만(+ 레거시 플랫폼 super_admin). owner/director 는 직원과 같다.
assert.equal(isOmnipotentOrgRole('owner'), false);
assert.equal(isOmnipotentOrgRole('admin'), true);
assert.equal(isOmnipotentOrgRole('director'), false);
assert.equal(isOmnipotentOrgRole('super_admin'), true);
assert.equal(isOmnipotentOrgRole('manager'), false);
assert.equal(isOrgAdmin('manager'), true);

for (const role of ['admin', 'super_admin'] as const) {
  const perms = getCallerEffectivePermissions({ role });
  for (const key of ROLE_PERMISSION_KEYS) {
    assert.equal(perms[key], true, `${role} must have ${key}`);
  }
  assert.equal(canManageRoles({ role }), true);
  assert.equal(canManageOrgStructure({ role }), true);
  assert.equal(evaluateMemberAccess({ role }, 'billing_invoices', 'read'), true);
  assert.equal(
    evaluateMemberAccess(
      { role, customRole: { permissions: { billing_invoices: false } } },
      'billing_invoices',
      'read',
    ),
    true,
    `${role} bypasses limited customRole`,
  );
}

for (const role of ['owner', 'director'] as const) {
  assert.equal(canManageRoles({ role }), false, `${role} has no admin shortcut (059)`);
  assert.equal(canManageOrgStructure({ role }), false);
  assert.equal(evaluateMemberAccess({ role }, 'billing_invoices', 'read'), false);
  assert.equal(
    canManageRoles({ role, customRole: { permissions: { 'roles:assign': true } } }),
    true,
    `${role} gets roles:assign from the rank like staff`,
  );
}

assert.equal(canManageRoles({ role: 'manager' }), false);
assert.equal(canManageOrgStructure({ role: 'manager' }), true);

console.log('permissionsRole.omnipotent.test.ts: ok');
