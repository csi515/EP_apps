/**
 * 실행: npx tsx src/core/organizations/services/orgMemberAdminService.test.ts
 */
import assert from 'node:assert/strict';
import {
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

/** 갱신 후 granted 반영 — feature_permissions 변경 시 요약 재계산 */
const beforeGrant = summarizeMemberEffectiveAccess(
  { ...member, feature_permissions: {} },
  role
);
const afterGrant = summarizeMemberEffectiveAccess(
  {
    ...member,
    feature_permissions: {
      'company_app:mbo': true,
      'company_app:grievances': true,
    },
  },
  role
);
assert.ok(afterGrant.granted > beforeGrant.granted);
assert.ok(afterGrant.byApp.some((a) => a.appId === 'grievances' && a.state === 'granted'));

const pwd = generateInitialPassword(12);
assert.equal(pwd.length, 12);

console.log('orgMemberAdminService.test.ts: ok');
