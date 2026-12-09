/**
 * 직급(ACL)과 배치 직책(position_title) 분리 + 직책→scope 파생 계약.
 * 실행: npx tsx src/core/organizations/orgPositionPlacement.contract.test.ts
 */
import assert from 'node:assert/strict';
import {
  ORG_POSITION_GLOBAL,
  ORG_POSITION_MEMBER,
  scopeTypeForPosition,
  resolveDisplayPositionTitle,
} from './orgUnitPositionEngine';
import { enrichMembersWithOrgTreePlacement } from './services/orgMemberAdminService';
import type { DynamicMemberRow, DynamicRoleRow } from './services/dynamicRoleService';
import { EMPTY_ROLE_PERMISSIONS } from '@/domain/permissions';
import { scopeTypeFromPositionRow } from './services/organizationPositionService';

const masters = [
  { name: '팀장', is_org_leader: true, scope_hint: 'DESCENDANTS' as const },
  { name: ORG_POSITION_MEMBER, is_org_leader: false, scope_hint: 'SELF_ONLY' as const },
  { name: ORG_POSITION_GLOBAL, is_org_leader: false, scope_hint: 'GLOBAL' as const },
];

/** UI(MemberList/OrgBoard)와 동일: 직책 선택 → scopeTypeForPosition */
assert.equal(scopeTypeForPosition('팀장', masters), 'DESCENDANTS');
assert.equal(scopeTypeForPosition(ORG_POSITION_MEMBER, masters), 'SELF_ONLY');
assert.equal(scopeTypeForPosition(ORG_POSITION_GLOBAL, masters), 'GLOBAL');
assert.equal(
  scopeTypeFromPositionRow(
    masters.find((m) => m.name === '팀장')
      ? { name: '팀장', is_org_leader: true, scope_hint: 'DESCENDANTS' }
      : null,
  ),
  scopeTypeForPosition('팀장', masters),
  '마스터 row hint와 엔진 파생이 일치',
);

const member: DynamicMemberRow = {
  id: 'm1',
  user_id: 'u1',
  role: 'staff',
  organization_role_id: 'role-acl-과장',
  login_id: 'kim',
  name: '김철수',
  department_id: 'old',
  department_name: '구부서',
  department_scope_type: 'SELF_ONLY',
  department_position_title: ORG_POSITION_MEMBER,
};

const role: DynamicRoleRow = {
  id: 'role-acl-과장',
  name: '과장',
  description: '',
  is_system: false,
  permissions: { ...EMPTY_ROLE_PERMISSIONS },
};

const [placed] = enrichMembersWithOrgTreePlacement(
  [member],
  [{ id: 'team-1', name: '연구1팀', path: '/g/t/', unitKind: '팀' }],
  [
    {
      id: 'dm1',
      member_id: 'm1',
      department_id: 'team-1',
      scope_type: 'DESCENDANTS',
      position_title: '팀장',
    },
  ],
);

assert.equal(placed.organization_role_id, 'role-acl-과장', '직책 배치가 ACL 직급 id를 바꾸지 않음');
assert.equal(role.id, placed.organization_role_id);
assert.equal(placed.department_position_title, '팀장');
assert.equal(placed.department_scope_type, 'DESCENDANTS');
assert.equal(placed.department_id, 'team-1');
assert.notEqual(
  placed.department_position_title,
  role.name,
  '배치 직책명과 ACL 직급명은 독립',
);

assert.equal(
  resolveDisplayPositionTitle({
    unitKind: '팀',
    scopeType: 'DESCENDANTS',
    positionTitle: '팀장',
  }),
  '팀장',
);
assert.equal(
  resolveDisplayPositionTitle({
    unitKind: '팀',
    scopeType: 'SELF_ONLY',
    positionTitle: null,
  }),
  ORG_POSITION_MEMBER,
);

/** 직책만 바뀌는 시나리오: ACL 직급 id/이름은 유지, scope만 직책 hint 따름 */
{
  const beforeRoleId = placed.organization_role_id;
  const nextTitle = ORG_POSITION_MEMBER;
  const nextScope = scopeTypeForPosition(nextTitle, masters);
  assert.equal(nextScope, 'SELF_ONLY');
  const [afterTitleOnly] = enrichMembersWithOrgTreePlacement(
    [{ ...placed, organization_role_id: beforeRoleId }],
    [{ id: 'team-1', name: '연구1팀', path: '/g/t/', unitKind: '팀' }],
    [
      {
        id: 'dm1',
        member_id: 'm1',
        department_id: 'team-1',
        scope_type: nextScope,
        position_title: nextTitle,
      },
    ],
  );
  assert.equal(afterTitleOnly.organization_role_id, beforeRoleId, '직책 변경이 ACL 직급을 건드리지 않음');
  assert.equal(afterTitleOnly.department_position_title, ORG_POSITION_MEMBER);
  assert.equal(afterTitleOnly.department_scope_type, 'SELF_ONLY');
}

/** 직급만 바뀌는 시나리오: 배치는 유지 */
{
  const [afterRankOnly] = enrichMembersWithOrgTreePlacement(
    [{ ...placed, organization_role_id: 'role-acl-차장' }],
    [{ id: 'team-1', name: '연구1팀', path: '/g/t/', unitKind: '팀' }],
    [
      {
        id: 'dm1',
        member_id: 'm1',
        department_id: 'team-1',
        scope_type: 'DESCENDANTS',
        position_title: '팀장',
      },
    ],
  );
  assert.equal(afterRankOnly.organization_role_id, 'role-acl-차장');
  assert.equal(afterRankOnly.department_position_title, '팀장');
  assert.equal(afterRankOnly.department_scope_type, 'DESCENDANTS');
}

console.log('orgPositionPlacement.contract.test.ts: ok');
