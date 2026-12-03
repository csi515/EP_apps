/**
 * 실행: npx tsx src/pages/workspace/staffAccess/staffAccessNav.test.ts
 */
import assert from 'node:assert/strict';
import {
  ORG_ADMIN_ACCESS,
  buildStaffAccessPath,
  parseStaffAccessSearch,
} from './staffAccessNav';

assert.deepEqual(parseStaffAccessSearch(''), {
  appId: null,
  memberId: null,
  intent: null,
  mode: null,
  grantMode: 'apps',
  dutyKey: null,
});

assert.deepEqual(parseStaffAccessSearch('?app=mbo&member=abc&intent=grant&mode=admin'), {
  appId: 'mbo',
  memberId: 'abc',
  intent: 'grant',
  mode: 'admin',
  grantMode: 'apps',
  dutyKey: null,
});

assert.deepEqual(parseStaffAccessSearch('?mode=duties&duty=volunteer%3Amanage&member=m1'), {
  appId: null,
  memberId: 'm1',
  intent: null,
  mode: null,
  grantMode: 'duties',
  dutyKey: 'volunteer:manage',
});

assert.equal(parseStaffAccessSearch('?app=org_admin').appId, null, 'self app not assignable');
assert.equal(parseStaffAccessSearch('?app=training').appId, null, 'openToAllMembers not assignable');
assert.equal(parseStaffAccessSearch('?app=sop_risk').appId, null, 'openToAllMembers not assignable');

assert.equal(
  buildStaffAccessPath({ appId: 'mbo', memberId: 'u1', intent: 'grant', grantMode: 'apps' }),
  `${ORG_ADMIN_ACCESS}?mode=apps&app=mbo&member=u1&intent=grant`
);
assert.equal(
  buildStaffAccessPath({ assign: true, appId: 'shuttle' }),
  `${ORG_ADMIN_ACCESS}?mode=apps&app=shuttle`
);
assert.equal(
  buildStaffAccessPath({ duties: true, dutyKey: 'volunteer:manage', memberId: 'm1' }),
  `${ORG_ADMIN_ACCESS}?mode=duties&duty=volunteer%3Amanage&member=m1`
);
assert.equal(buildStaffAccessPath({}), `${ORG_ADMIN_ACCESS}?mode=apps`);
assert.equal(buildStaffAccessPath({ grantMode: 'duties' }), `${ORG_ADMIN_ACCESS}?mode=duties`);

console.log('staffAccessNav.test.ts: ok');
