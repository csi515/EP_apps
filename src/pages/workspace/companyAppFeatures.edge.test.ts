/**
 * 로그인 후 홈 런처 기능 타일 게이트 (capability · 위임 권한)
 * 실행: npm run test:company-app-features-edge
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getIndustryPreset } from '@/app/presets/presetRegistry';
import {
  canAccessRndPortal,
  canManageResourceCatalog,
  canManageShuttleRoutes,
} from '@/domain/permissions';
import { mapPresetPermissionTokensToRoleMap } from '@/core/organizations/services/epRoleSeed';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');

console.log('[test:company-app-features-edge] start');

const preset = getIndustryPreset('personal_plant_ops');
assert.ok(preset);
const caps = new Set(preset!.capabilities as string[]);

for (const id of [
  'approval_workflow',
  'mbo',
  'research_project',
  'booking',
  'inventory',
  'whistleblower_grievance',
  'shuttle_dispatch',
  'sop_risk_assessment',
] as const) {
  assert.ok(caps.has(id), `missing capability ${id}`);
}

const launcher = readFileSync(
  join(root, 'src/pages/workspace/CompanyAppLauncherDashboard.tsx'),
  'utf8'
);
assert.match(launcher, /requiredAnyCapability/);
assert.match(launcher, /mbo|shuttle/);
assert.doesNotMatch(launcher, /id:\s*'research'/);
assert.doesNotMatch(launcher, /출결 패드|수강료|학부모/);
assert.doesNotMatch(
  launcher,
  /id:\s*'approvals'|label:\s*'전자 결재'|유해물질 MSDS|hazardous_substance_msds/,
  'standalone approval / MSDS launcher tiles must be removed'
);

const teamPerms = mapPresetPermissionTokensToRoleMap([
  'booking:book',
  'whistleblower_grievance:create',
  'mbo:view',
  'research_project:view',
]);
const team = { role: 'staff', customRole: { permissions: teamPerms } };
assert.equal(canAccessRndPortal(team), false, 'research_project:view alone must not open portal');
assert.equal(canManageResourceCatalog(team), false);
assert.equal(canManageShuttleRoutes(team), false);
assert.equal(teamPerms['mbo:goals:read'], true);
assert.equal(teamPerms['mbo:evaluations:read_all'], false, 'mbo:view alone keeps evaluations closed');

const hqPerms = mapPresetPermissionTokensToRoleMap([
  'approval_workflow:*',
  'mbo:*',
  'task_pipeline:*',
  'research_project:*',
  'resources:*',
]);
const hq = { role: 'staff', customRole: { permissions: hqPerms } };
assert.equal(canManageResourceCatalog(hq), true);
assert.equal(canAccessRndPortal(hq), true);
assert.equal(hqPerms['mbo:evaluations:read_all'], true);

// 059(오너 결정): 관리자 = admin 만 — owner 는 직급·기능 권한 없이는 관리 기능이 없다
const admin = { role: 'admin', customRole: null };
assert.equal(canManageResourceCatalog(admin), true);
assert.equal(canManageShuttleRoutes(admin), true);
assert.equal(canAccessRndPortal(admin), true);
const owner = { role: 'owner', customRole: null };
assert.equal(canManageResourceCatalog(owner), false);
assert.equal(canManageShuttleRoutes(owner), false);
assert.equal(canAccessRndPortal(owner), false);
const ownerWithHqRank = { role: 'owner', customRole: { permissions: hqPerms } };
assert.equal(canManageResourceCatalog(ownerWithHqRank), true, 'owner 는 직급 권한으로 판정');

const rolesUi = readFileSync(
  join(root, 'src/pages/settings/DynamicRoleSettingsPage.tsx'),
  'utf8'
);
assert.match(rolesUi, /RolePermissionMatrix/);
assert.match(rolesUi, /roles:assign|위임/);
assert.doesNotMatch(rolesUi, /seedMissingRecommendedRanks|roles-seed-recommended|추천 직급 추가/);
assert.match(rolesUi, /rankOrder|role-rank-order-input|roles-empty-create|\+ 새 직급 만들기/);
assert.match(rolesUi, /planAdjacentRankMove|peerRankOrderIds|roles-peer-badge/);
assert.doesNotMatch(rolesUi, /roles-normalize-order|roles-rank-order-conflict|rankOrderConflict|applyRankOrderSequence/);
assert.doesNotMatch(rolesUi, /assigneesDetails|배정된 직원 보기|listEnabledPermissionLabels/);
assert.doesNotMatch(rolesUi, /permission-dictionary|dictTitle|위임 가능 권한 사전/);
assert.doesNotMatch(rolesUi, /OwnershipTransferCard|소유권 이전/);
assert.doesNotMatch(rolesUi, /settingTab|직원 직급 지정|조직도·부서 관리/);
assert.match(rolesUi, /OrganizationPositionTitlesPanel|ep\.roles\.tabPositions|roles-positions-tabs/);

const positionsPanel = readFileSync(
  join(root, 'src/pages/settings/OrganizationPositionTitlesPanel.tsx'),
  'utf8',
);
assert.match(positionsPanel, /listOrganizationPositions|saveOrganizationPosition|deleteOrganizationPosition/);
assert.match(positionsPanel, /isOrgLeader|ep\.positions\./);
assert.doesNotMatch(positionsPanel, /organization_role|rank_order|직급 부여/);

const orgMemberRow = readFileSync(
  join(root, 'src/pages/organization/OrgMemberRow.tsx'),
  'utf8',
);
/** 조직도 보드는 직책만 — ACL 직급 select 제거 */
assert.doesNotMatch(orgMemberRow, /onOrgRoleChange|org-member-acl-role|canAssignRoles/);
assert.match(orgMemberRow, /org-member-position|listPositionOptionsForUnit|positionMasters/);
assert.doesNotMatch(orgMemberRow, /placement\.custom_role_id/);

const roleService = readFileSync(
  join(root, 'src/core/organizations/services/dynamicRoleService.ts'),
  'utf8',
);
assert.match(roleService, /rank_order:\s*input\.rankOrder/);

const memberList = readFileSync(join(root, 'src/pages/members/MemberList.tsx'), 'utf8');
assert.match(memberList, /MemberAppAccessModal|appSummary/);
assert.match(memberList, /assign_role|위임|직급|MemberRoleAssignModal|MemberProvisionModal/);
assert.match(memberList, /ep\.members\.|MemberProvisionModal/);
assert.match(memberList, /ep\.members\.roleAssign\.appsCta|roleAssignSuccessMemberId/);
assert.match(memberList, /MemberPositionModal|formatDepartmentBreadcrumb|onSetPosition/);
assert.doesNotMatch(memberList, /StaffAccessMemberSheet/);
assert.doesNotMatch(memberList, /members-bulk-open|members-hub-org-tab|members-hub-apps-tab|HubTab/);
assert.doesNotMatch(memberList, /members-side-deeplinks|직급 템플릿 편집|openOrgBulk/);

const accessDenied = readFileSync(
  join(root, 'src/pages/workspace/CompanyAppAccessDeniedPage.tsx'),
  'utf8'
);
assert.match(accessDenied, /ep\.access\.denied/);
assert.match(accessDenied, /buildStaffAccessPath|listAssignablePublishedApps/);
assert.match(accessDenied, /ep\.access\.denied\.notAssignable/);
assert.doesNotMatch(
  readFileSync(join(root, 'src/pages/workspace/CompanyAppAccessGate.tsx'), 'utf8'),
  /Navigate|redirectTo/
);

const staffAccessPage = readFileSync(
  join(root, 'src/pages/workspace/WorkspaceStaffAccessPage.tsx'),
  'utf8'
);
/** 앱·담당은 임직원 모달로 일원화 — /access 는 members 리다이렉트 */
assert.match(staffAccessPage, /OrgAdminAccessPage|ORG_ADMIN_MEMBERS|appAccess/);
assert.doesNotMatch(staffAccessPage, /summarizeMemberEffectiveAccess/);

console.log('companyAppFeatures.edge.test.ts: ok');
