/**
 * 실행: npx tsx src/core/organizations/services/organizationPositionService.test.ts
 */
import assert from 'node:assert/strict';
import {
  ORG_POSITION_CEO,
  ORG_POSITION_GLOBAL,
  ORG_POSITION_MEMBER,
  DEFAULT_ORG_POSITION_SEEDS,
} from '../orgUnitPositionEngine';
import {
  buildDefaultPositionRows,
  buildOrganizationPositionSaveFields,
  deleteOrganizationPosition,
  mapOrganizationPositionRow,
  scopeTypeFromPositionRow,
  shouldInsertOrganizationPosition,
} from './organizationPositionService';

const orgId = 'org-test-1';
const defaults = buildDefaultPositionRows(orgId);
assert.equal(defaults.length, DEFAULT_ORG_POSITION_SEEDS.length);
assert.equal(defaults[0]?.organization_id, orgId);
assert.equal(defaults[0]?.id, `seed-${orgId}-0`);
assert.ok(defaults.some((r) => r.name === ORG_POSITION_CEO && r.scope_hint === 'DESCENDANTS'));
assert.ok(defaults.some((r) => r.name === ORG_POSITION_MEMBER && r.scope_hint === 'SELF_ONLY'));
assert.ok(defaults.some((r) => r.name === ORG_POSITION_GLOBAL && r.scope_hint === 'GLOBAL'));
assert.deepEqual(
  defaults.map((r) => r.sort_order),
  [...defaults.map((r) => r.sort_order)].sort((a, b) => a - b),
  '시드 sort_order는 오름차순',
);

assert.deepEqual(
  mapOrganizationPositionRow({
    id: 'p1',
    organization_id: orgId,
    name: ' 팀장 ',
    is_org_leader: true,
    scope_hint: 'DESCENDANTS',
    sort_order: 60,
  }),
  {
    id: 'p1',
    organization_id: orgId,
    name: '팀장',
    is_org_leader: true,
    scope_hint: 'DESCENDANTS',
    sort_order: 60,
  },
);

assert.equal(
  mapOrganizationPositionRow({
    id: 'p2',
    organization_id: orgId,
    name: '커스텀',
    is_org_leader: true,
    scope_hint: 'bogus',
  }).scope_hint,
  'DESCENDANTS',
  '잘못된 hint + 조직장 → DESCENDANTS',
);

assert.equal(
  mapOrganizationPositionRow({
    id: 'p3',
    organization_id: orgId,
    name: '일반',
    is_org_leader: false,
    scope_hint: 'unknown',
  }).scope_hint,
  'SELF_ONLY',
  '잘못된 hint + 비조직장 → SELF_ONLY',
);

assert.equal(
  mapOrganizationPositionRow({
    id: 'p4',
    organization_id: orgId,
    name: '누락',
    is_org_leader: false,
  }).sort_order,
  100,
  'sort_order 기본 100',
);

assert.equal(
  scopeTypeFromPositionRow({
    name: '팀장',
    is_org_leader: true,
    scope_hint: 'DESCENDANTS',
  }),
  'DESCENDANTS',
);
assert.equal(
  scopeTypeFromPositionRow({
    name: ORG_POSITION_GLOBAL,
    is_org_leader: false,
    scope_hint: 'GLOBAL',
  }),
  'GLOBAL',
);
assert.equal(
  scopeTypeFromPositionRow(null, ORG_POSITION_GLOBAL),
  'GLOBAL',
  '행 없을 때 fallbackTitle GLOBAL',
);
assert.equal(
  scopeTypeFromPositionRow({ name: '특임', is_org_leader: true, scope_hint: 'SELF_ONLY' }),
  'SELF_ONLY',
  'scope_hint가 is_org_leader보다 우선',
);
assert.equal(scopeTypeFromPositionRow(null, '구성원'), 'SELF_ONLY');
assert.equal(
  scopeTypeFromPositionRow({ name: '특임', is_org_leader: true, scope_hint: '' as never }, null),
  'DESCENDANTS',
  '빈 hint면 is_org_leader로 DESCENDANTS',
);

assert.throws(
  () => buildOrganizationPositionSaveFields({ name: '  ', isOrgLeader: false }),
  /직책명/,
);
assert.deepEqual(
  buildOrganizationPositionSaveFields({ name: ' 특임 ', isOrgLeader: true }),
  {
    name: '특임',
    scope_hint: 'DESCENDANTS',
    is_org_leader: true,
    sort_order: 100,
  },
);
assert.equal(
  buildOrganizationPositionSaveFields({
    name: ORG_POSITION_GLOBAL,
    isOrgLeader: false,
  }).scope_hint,
  'GLOBAL',
);
assert.equal(
  buildOrganizationPositionSaveFields({
    name: ORG_POSITION_MEMBER,
    isOrgLeader: false,
  }).sort_order,
  200,
);
assert.equal(
  buildOrganizationPositionSaveFields({
    name: '특임',
    isOrgLeader: false,
    scopeHint: 'GLOBAL',
  }).scope_hint,
  'GLOBAL',
  '명시 scopeHint 우선',
);

assert.equal(shouldInsertOrganizationPosition(null), true);
assert.equal(shouldInsertOrganizationPosition('seed-org-0'), true);
assert.equal(shouldInsertOrganizationPosition('uuid-real'), false);

await assert.rejects(
  () => deleteOrganizationPosition(orgId, 'seed-org-0'),
  /기본 직책/,
);

console.log('organizationPositionService.test.ts: ok');
