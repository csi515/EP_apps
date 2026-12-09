/**
 * 실행: npx tsx src/core/organizations/orgUnitPositionEngine.test.ts
 */
import assert from 'node:assert/strict';
import {
  ORG_POSITION_CEO,
  ORG_POSITION_GLOBAL,
  ORG_POSITION_MEMBER,
  defaultLeaderPositionForUnitKind,
  defaultPositionTitleForUnitKind,
  formatDepartmentBreadcrumb,
  formatMemberListPositionBadge,
  isOrgLeaderPosition,
  listPositionOptionsForUnit,
  resolveDisplayPositionTitle,
  scopeTypeForPosition,
} from './orgUnitPositionEngine';

assert.equal(defaultLeaderPositionForUnitKind('센터'), '센터장');
assert.equal(defaultLeaderPositionForUnitKind('팀'), '팀장');
assert.equal(defaultPositionTitleForUnitKind('팀', false), ORG_POSITION_MEMBER);

const masters = [
  { name: '팀장', is_org_leader: true, scope_hint: 'DESCENDANTS' as const },
  { name: ORG_POSITION_MEMBER, is_org_leader: false, scope_hint: 'SELF_ONLY' as const },
  { name: ORG_POSITION_GLOBAL, is_org_leader: false, scope_hint: 'GLOBAL' as const },
  { name: '커스텀조직장', is_org_leader: true, scope_hint: 'DESCENDANTS' as const },
];

assert.equal(scopeTypeForPosition('팀장', masters), 'DESCENDANTS');
assert.equal(scopeTypeForPosition(ORG_POSITION_MEMBER, masters), 'SELF_ONLY');
assert.equal(scopeTypeForPosition(ORG_POSITION_GLOBAL, masters), 'GLOBAL');
assert.equal(scopeTypeForPosition('커스텀조직장', masters), 'DESCENDANTS');
assert.equal(isOrgLeaderPosition('커스텀조직장', masters), true);
assert.equal(isOrgLeaderPosition(ORG_POSITION_MEMBER, masters), false);

const opts = listPositionOptionsForUnit('팀', masters);
assert.equal(opts[0], '팀장');
assert.ok(opts.includes('커스텀조직장'));

assert.equal(
  resolveDisplayPositionTitle({
    unitKind: '팀',
    scopeType: 'DESCENDANTS',
    positionTitle: null,
  }),
  '팀장',
);

assert.equal(formatMemberListPositionBadge('팀장'), '팀장');
assert.equal(formatMemberListPositionBadge(ORG_POSITION_MEMBER), null);
assert.equal(formatMemberListPositionBadge(''), null);
assert.equal(formatMemberListPositionBadge(null), null);

/** 저장값 우선 — scope/unitKind 파생보다 positionTitle */
assert.equal(
  resolveDisplayPositionTitle({
    unitKind: '팀',
    scopeType: 'SELF_ONLY',
    positionTitle: '파트장',
  }),
  '파트장',
);
assert.equal(
  resolveDisplayPositionTitle({
    unitKind: '팀',
    scopeType: 'GLOBAL',
    positionTitle: null,
  }),
  ORG_POSITION_GLOBAL,
);
assert.equal(
  resolveDisplayPositionTitle({
    unitKind: '센터',
    scopeType: 'DESCENDANTS',
    positionTitle: '  ',
  }),
  '센터장',
);

/** masters 없을 때 옵션·휴리스틱 */
const noMasterOpts = listPositionOptionsForUnit('팀');
assert.equal(noMasterOpts[0], '팀장');
assert.ok(noMasterOpts.includes(ORG_POSITION_MEMBER));
assert.ok(noMasterOpts.includes(ORG_POSITION_GLOBAL));
assert.equal(isOrgLeaderPosition('공장장'), true, '~장 휴리스틱');
assert.equal(isOrgLeaderPosition('연구원'), false);
assert.equal(scopeTypeForPosition('공장장'), 'DESCENDANTS');
assert.equal(scopeTypeForPosition(ORG_POSITION_GLOBAL), 'GLOBAL');
assert.equal(defaultLeaderPositionForUnitKind('미정유형'), '미정유형장');

assert.equal(
  formatDepartmentBreadcrumb('t1', [
    { id: 'g1', name: '연구개발그룹', parentId: null },
    { id: 't1', name: '연구개발1팀', parentId: 'g1' },
  ]),
  '연구개발그룹 · 연구개발1팀',
);
assert.equal(
  formatDepartmentBreadcrumb('g1', [{ id: 'g1', name: '연구개발그룹', parentId: null }]),
  '연구개발그룹',
);
assert.equal(formatDepartmentBreadcrumb(null, []), '');
assert.equal(defaultLeaderPositionForUnitKind(null), ORG_POSITION_CEO);

console.log('orgUnitPositionEngine.test.ts: ok');
