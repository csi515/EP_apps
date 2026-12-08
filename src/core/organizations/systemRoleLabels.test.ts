import assert from 'node:assert/strict';
import {
  buildCredentialHandoffText,
  formatSystemRoleLabel,
  isValidLoginId,
  normalizeLoginIdInput,
} from './systemRoleLabels';

assert.equal(formatSystemRoleLabel('owner'), '대표이사');
assert.equal(formatSystemRoleLabel('admin'), '시스템 관리자');
assert.equal(formatSystemRoleLabel('director'), '이사(전권)');
assert.equal(formatSystemRoleLabel('super_admin'), '최고 관리자');
assert.equal(formatSystemRoleLabel('manager'), '운영 매니저');
assert.equal(formatSystemRoleLabel('staff'), '일반 직원');
assert.equal(formatSystemRoleLabel('unknown'), '일반 직원');
assert.equal(formatSystemRoleLabel(null), '일반 직원');

assert.equal(normalizeLoginIdInput('  PmcmAdmin  '), 'pmcmadmin');
assert.equal(isValidLoginId('rndlead'), true);
assert.equal(isValidLoginId('a'), false);
assert.equal(isValidLoginId('owner@ep.local'), false);
assert.equal(isValidLoginId('user.name_1'), true);

const handoff = buildCredentialHandoffText({
  loginId: 'rndlead',
  password: 'Tmp123!',
  appName: 'EP_apps',
});
assert.match(handoff, /아이디: rndlead/);
assert.match(handoff, /초기 비밀번호: Tmp123!/);
assert.match(handoff, /접속: EP_apps/);
assert.match(handoff, /비밀번호를 변경/);

console.log('systemRoleLabels.test.ts: ok');
