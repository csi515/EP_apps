import assert from 'node:assert/strict';
import { mapPresetPermissionTokensToRoleMap } from './epRoleSeed';
import { mapTokensToPermissionMap } from '../../../../server/local-auth/permissionProfiles';

const allStar = mapPresetPermissionTokensToRoleMap(['*']);
assert.equal(allStar['rnd_portal:access'], true);
assert.equal(allStar['roles:assign'], true);
assert.equal(allStar.resources_manage, true);

const hq = mapPresetPermissionTokensToRoleMap([
  'approval_workflow:*',
  'mbo:*',
  'task_pipeline:*',
  'research_project:*',
  'resources:*',
]);
assert.equal(hq['rnd_portal:access'], true);
assert.equal(hq['research:write'], true);
assert.equal(hq['research:gate:decide'], true);
assert.equal(hq['resources:manage'], true);
assert.equal(hq.booking, true);
assert.equal(hq['roles:assign'], true);
assert.equal(hq.billing_invoices, false);

const member = mapPresetPermissionTokensToRoleMap([
  'booking:book',
  'whistleblower_grievance:create',
  'mbo:view',
  'research_project:view',
]);
assert.equal(member.booking, true);
assert.equal(member['rnd_portal:access'], false, 'research_project:view alone must not open portal');
assert.equal(member['research:read'], true);
assert.equal(member['research:write'], false);
assert.equal(
  member.grievances_manage,
  false,
  'whistleblower_grievance:create is submit-only — must not grant the grievance manager duty'
);
assert.equal(member['feedbacks:read_all'], false, 'create must not grant read_all of every grievance');
assert.equal(member['ownership:transfer'], false);
assert.equal(member['roles:assign'], false, 'mbo:view alone must not grant role delegation');
assert.equal(member['members:manage'], false);
assert.equal(member.resources_manage, false, 'booking:book alone must not grant resource catalog admin');
assert.equal(member['resources:manage'], false);
assert.equal(member['mbo:goals:read'], true, 'mbo:view maps to goals:read');
assert.equal(
  member['mbo:evaluations:read_all'],
  false,
  'mbo:view must not grant evaluations:read_all'
);

const leader = mapPresetPermissionTokensToRoleMap([
  'approval_workflow:submit',
  'approval_workflow:view',
  'mbo:update',
  'task_pipeline:*',
]);
assert.equal(leader['roles:assign'], true, 'mbo:update / task_pipeline:* grants delegation');
assert.equal(leader['members:manage'], true);
assert.equal(leader.resources_manage, false, 'leader without resources:* keeps catalog admin off');
assert.equal(leader['mbo:goals:write'], true);
assert.equal(leader['mbo:evaluations:read_all'], true, 'mbo:update grants evaluations:read_all');

console.log('epRoleSeed.test.ts: ok');

/** 노경 담당(전체 열람)은 manage/read_all/* 토큰만 */
for (const token of [
  'whistleblower_grievance:manage',
  'whistleblower_grievance:read_all',
  'whistleblower_grievance:*',
  'feedbacks:*',
  'feedbacks:read_all',
]) {
  const m = mapPresetPermissionTokensToRoleMap([token]);
  assert.equal(m.grievances_manage, true, `${token} → grievances_manage`);
  assert.equal(m['feedbacks:read_all'], true, `${token} → feedbacks:read_all`);
}
for (const token of ['whistleblower_grievance:create', 'whistleblower_grievance', 'whistleblower_grievance:view']) {
  const m = mapPresetPermissionTokensToRoleMap([token]);
  assert.equal(m.grievances_manage, false, `${token} must not grant grievances_manage`);
  assert.equal(m['feedbacks:read_all'], false, `${token} must not grant read_all`);
}
assert.equal(mapPresetPermissionTokensToRoleMap(['*']).grievances_manage, true, '* keeps full power');

/** server/local-auth 의 축약 매퍼와 같은 결과여야 한다(두 곳이 어긋나면 시드가 다시 번진다) */
for (const tokens of [
  ['booking:book', 'whistleblower_grievance:create', 'mbo:view', 'research_project:view'],
  ['whistleblower_grievance:create'],
  ['whistleblower_grievance:manage'],
  ['whistleblower_grievance:read_all'],
  ['feedbacks:*'],
  ['*'],
]) {
  const a = mapPresetPermissionTokensToRoleMap(tokens);
  const b = mapTokensToPermissionMap(tokens);
  assert.equal(b.grievances_manage, a.grievances_manage, `local-auth grievances_manage parity: ${tokens.join(',')}`);
  assert.equal(b['feedbacks:read_all'], a['feedbacks:read_all'], `local-auth read_all parity: ${tokens.join(',')}`);
}
console.info('epRoleSeed grievance mapping: ok');
