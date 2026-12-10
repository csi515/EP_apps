/**
 * 사내 앱 런처·라우트 접근 규칙
 * 실행: npx tsx src/pages/workspace/companyAppAccess.test.ts
 */
import assert from 'node:assert/strict';
import { mapPresetPermissionTokensToRoleMap } from '@/core/organizations/services/epRoleSeed';
import {
  canAccessCompanyApp,
  canEnterOrgAdminApp,
  resolveOrgAdminDelegation,
  companyAppAccessFeatureKey,
  COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS,
  describeAppPermissionEffectiveState,
  getMemberFeatureTriState,
  isCompanyAppUsageToggleEnabled,
  patchFeaturePermissionMap,
} from './companyAppAccess';
import { FEATURE_OPTION_I18N, EP_APPS_MESSAGES_KO, EP_APPS_MESSAGES_EN } from '@/core/i18n/epAppsMessages';

const emptyStaff = {
  role: 'staff',
  customRole: { permissions: mapPresetPermissionTokensToRoleMap([]) },
  feature_permissions: {},
};

assert.equal(
  canAccessCompanyApp('mbo', emptyStaff),
  true,
  'staff default-allows MBO without company_app:mbo'
);

assert.equal(
  canAccessCompanyApp('mbo', {
    ...emptyStaff,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: true },
  }),
  true,
  'explicit company_app:mbo true grants access'
);

assert.equal(
  canAccessCompanyApp('mbo', {
    ...emptyStaff,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: false },
  }),
  false,
  'explicit company_app:mbo false blocks access'
);

assert.equal(
  canAccessCompanyApp('grievances', {
    ...emptyStaff,
    feature_permissions: {
      [companyAppAccessFeatureKey('grievances')]: false,
      grievances_manage: true,
    },
  }),
  false,
  'explicit company_app false blocks even with duty key'
);

// 시범 운영(MBO·조직 관리·노경 건의함만): openToAllMembers(sop_risk/training)도 범위 밖이면 URL 진입 불가.
// (이전에는 런처에서만 숨기고 직접 URL은 멤버 전원에게 열려 있었다)
assert.equal(
  canAccessCompanyApp('sop_risk', emptyStaff),
  false,
  'SOP is outside pilot scope — openToAllMembers must not bypass the scope'
);
assert.equal(
  canAccessCompanyApp('training', emptyStaff),
  false,
  'training is outside pilot scope — openToAllMembers must not bypass the scope'
);
assert.equal(
  canAccessCompanyApp('sop_risk', { role: 'admin', customRole: null }),
  false,
  'out-of-scope apps are denied even for admin'
);

assert.equal(
  canAccessCompanyApp('shuttle', emptyStaff),
  false,
  'shuttle is outside pilot scope'
);

assert.equal(
  canAccessCompanyApp('shuttle', {
    ...emptyStaff,
    feature_permissions: { 'shuttle:manage': true },
  }),
  false,
  'out-of-scope shuttle denies even with shuttle:manage duty'
);

assert.equal(
  canAccessCompanyApp('grievances', {
    ...emptyStaff,
    feature_permissions: { grievances_manage: true },
  }),
  true,
  'grievances accessible by default (duty also ok)'
);

assert.equal(
  canAccessCompanyApp('grievances', {
    role: 'staff',
    customRole: {
      permissions: mapPresetPermissionTokensToRoleMap([]),
    },
    permissions: { grievances_manage: true },
    feature_permissions: {},
  }),
  true,
  'role grievances_manage still allows grievances app'
);

assert.equal(
  canAccessCompanyApp('mbo', { role: 'admin', customRole: null, feature_permissions: {} }),
  true,
  'admin omnipotent opens MBO'
);

assert.equal(
  canAccessCompanyApp('mbo', { role: 'owner', customRole: null, feature_permissions: {} }),
  true,
  'owner opens MBO like any staff (default-allow), not as an administrator (059)'
);
assert.equal(
  canAccessCompanyApp('mbo', {
    role: 'owner',
    customRole: null,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: false },
  }),
  false,
  '059: owner is not omnipotent — an explicit company_app:mbo=false blocks the owner like staff'
);

assert.equal(
  canAccessCompanyApp('mbo', { role: 'manager', customRole: null, feature_permissions: {} }),
  true,
  'manager default-allows assignable apps'
);

assert.equal(
  canAccessCompanyApp('mbo', {
    role: 'manager',
    customRole: null,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: false },
  }),
  false,
  'manager cannot bypass explicit deny'
);

assert.equal(
  canAccessCompanyApp('research', { role: 'owner', customRole: null }),
  false,
  'research is outside pilot scope — denied for all roles'
);

assert.equal(
  canAccessCompanyApp('org_admin', {
    role: 'staff',
    customRole: null,
    feature_permissions: {},
  }),
  false,
  'org_admin is denied for staff'
);
assert.equal(
  canAccessCompanyApp('org_admin', {
    role: 'manager',
    customRole: null,
    feature_permissions: {},
  }),
  false,
  'org_admin is denied for manager'
);
assert.equal(
  canAccessCompanyApp('org_admin', {
    role: 'admin',
    customRole: null,
    feature_permissions: {},
  }),
  true,
  'org_admin is open to admin'
);
assert.equal(
  canAccessCompanyApp('org_admin', {
    role: 'owner',
    customRole: null,
    feature_permissions: {},
  }),
  false,
  '059(오너 결정): owner 는 관리자가 아니다 — 위임 키 없는 owner 는 조직 관리 앱에 못 들어온다'
);
assert.equal(
  canAccessCompanyApp('org_admin', {
    role: 'owner',
    customRole: { permissions: { 'members:manage': true } },
    feature_permissions: {},
  }),
  true,
  'owner with a delegation key on the rank enters like any delegate'
);
assert.equal(
  canAccessCompanyApp('org_admin', { role: 'director', customRole: null, feature_permissions: {} }),
  false,
  'director is treated like owner (not an administrator)'
);
// ── 위임자 진입(P1 #4 오너 결정): members:manage·roles:assign·org_structure:manage 보유자는 조직 관리 앱에 들어온다 ──
// 이전 단언은 "전권만"이었으나, 위임 권한이 화면에서 쓸모없던 문제를 해소하도록 의도된 동작이 바뀌었다.
// 전권 전용 화면(직급 템플릿)과 서버 대상 제한(규칙 11)은 그대로이며 manager 역할만으로는 여전히 진입할 수 없다.
for (const key of ['members:manage', 'members_manage', 'roles:assign', 'roles_assign', 'roles:manage', 'org_structure:manage']) {
  assert.equal(
    canAccessCompanyApp('org_admin', { role: 'staff', customRole: null, feature_permissions: { [key]: true } }),
    true,
    `org_admin is open to a delegate holding ${key} (feature_permissions)`
  );
  assert.equal(
    canAccessCompanyApp('org_admin', {
      role: 'manager',
      customRole: { permissions: { [key]: true } },
      feature_permissions: {},
    }),
    true,
    `org_admin is open to a delegate holding ${key} (rank permissions)`
  );
}
assert.equal(
  canAccessCompanyApp('org_admin', { role: 'staff', customRole: null, feature_permissions: { 'members:manage': false } }),
  false,
  'explicit false is not a delegation'
);
assert.equal(
  canAccessCompanyApp('org_admin', {
    role: 'staff',
    customRole: null,
    feature_permissions: { 'mbo:goals:write': true, grievances_manage: true, 'resources:manage': true, 'company_app:org_admin': true },
  }),
  false,
  'other duty keys / company_app:org_admin do not open org_admin'
);
{
  const staffDelegate = { role: 'staff', customRole: null, feature_permissions: { 'members:manage': true } };
  assert.deepEqual(resolveOrgAdminDelegation(staffDelegate), { full: false, members: true, roles: false, structure: false });
  assert.deepEqual(
    resolveOrgAdminDelegation({ role: 'staff', customRole: null, feature_permissions: { 'roles:assign': true } }),
    { full: false, members: false, roles: true, structure: false }
  );
  assert.deepEqual(
    resolveOrgAdminDelegation({ role: 'admin', customRole: null, feature_permissions: {} }),
    { full: true, members: true, roles: true, structure: true }
  );
  assert.deepEqual(
    resolveOrgAdminDelegation({ role: 'manager', customRole: null, feature_permissions: {} }),
    { full: false, members: false, roles: false, structure: false },
    'manager role alone grants no delegation'
  );
  assert.equal(canEnterOrgAdminApp(null), false);
}
assert.equal(
  canAccessCompanyApp('org_admin', null),
  false,
  'org_admin still requires a member context'
);
assert.equal(
  canAccessCompanyApp('training', { role: 'staff', customRole: null, feature_permissions: {} }),
  false,
  'training is openToAllMembers but outside pilot scope — route denied'
);
assert.equal(
  canAccessCompanyApp('sop_risk', { role: 'staff', customRole: null, feature_permissions: {} }),
  false,
  'sop_risk is openToAllMembers but outside pilot scope — route denied'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'training' || o.appId === 'sop_risk'),
  'hidden/openToAllMembers apps are not in assignment options'
);
assert.equal(
  canAccessCompanyApp('volunteer', { role: 'owner', customRole: null }),
  false,
  'volunteer is outside pilot scope — denied for all roles'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'volunteer' || o.appId === 'shuttle'),
  'volunteer/shuttle excluded from usage assignment options'
);

assert.equal(
  canAccessCompanyApp('research', {
    role: 'staff',
    customRole: { permissions: mapPresetPermissionTokensToRoleMap(['research_project:view']) },
  }),
  false,
  'research_project:view alone must not open research portal launcher'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'research'),
  'research excluded from usage assignment options'
);
assert.equal(
  canAccessCompanyApp('office_supply', { role: 'owner', customRole: null }),
  false,
  'office_supply is outside pilot scope — denied for all roles'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'office_supply'),
  'office_supply excluded from usage assignment options'
);
assert.equal(
  canAccessCompanyApp('supply_restock', { role: 'owner', customRole: null }),
  false,
  'supply_restock is outside pilot scope — denied for all roles'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'supply_restock'),
  'supply_restock excluded from usage assignment options'
);
assert.equal(
  canAccessCompanyApp('resources', { role: 'owner', customRole: null }),
  false,
  'resources is outside pilot scope — denied for all roles'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'resources'),
  'resources excluded from usage assignment options'
);

assert.equal(
  describeAppPermissionEffectiveState('mbo', emptyStaff),
  'granted',
  'no grant → default granted'
);
assert.equal(
  describeAppPermissionEffectiveState('mbo', {
    ...emptyStaff,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: true },
  }),
  'granted'
);
assert.equal(
  describeAppPermissionEffectiveState('mbo', {
    ...emptyStaff,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: false },
  }),
  'denied',
  'explicit false → denied display'
);
assert.equal(
  describeAppPermissionEffectiveState('shuttle', {
    ...emptyStaff,
    feature_permissions: { 'shuttle:manage': true },
  }),
  'unset',
  'hidden app → unset even with duty key'
);
assert.equal(
  describeAppPermissionEffectiveState('mbo', { role: 'admin', customRole: null }),
  'granted',
  'omnipotent → granted'
);
assert.equal(
  describeAppPermissionEffectiveState('org_admin', emptyStaff),
  'unset',
  'org_admin unset for staff'
);
assert.equal(
  describeAppPermissionEffectiveState('org_admin', { role: 'staff', customRole: null, feature_permissions: { 'roles:assign': true } }),
  'granted',
  'org_admin granted for a delegate'
);
assert.equal(
  describeAppPermissionEffectiveState('org_admin', { role: 'admin', customRole: null }),
  'granted',
  'org_admin granted for admin'
);
assert.equal(getMemberFeatureTriState('company_app:mbo', {}), 'unset');
assert.equal(getMemberFeatureTriState('company_app:mbo', { 'company_app:mbo': false }), 'denied');

assert.equal(
  isCompanyAppUsageToggleEnabled({}, 'company_app:mbo'),
  true,
  'usage toggle ON by default'
);
assert.equal(
  isCompanyAppUsageToggleEnabled({ 'company_app:mbo': false }, 'company_app:mbo'),
  false,
  'usage toggle OFF when denied'
);
assert.deepEqual(patchFeaturePermissionMap({ 'company_app:mbo': false }, 'company_app:mbo', true), {});
assert.deepEqual(patchFeaturePermissionMap({}, 'company_app:mbo', false), {
  'company_app:mbo': false,
});
assert.deepEqual(patchFeaturePermissionMap({}, 'grievances_manage', true), {
  grievances_manage: true,
});
assert.deepEqual(patchFeaturePermissionMap({ grievances_manage: true }, 'grievances_manage', false), {});

for (const opt of COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS) {
  assert.ok(FEATURE_OPTION_I18N[opt.key], `FEATURE_OPTION_I18N missing ${opt.key}`);
  assert.ok(opt.labelKey.startsWith('ep.feature.'), `${opt.key} labelKey`);
  assert.ok(EP_APPS_MESSAGES_KO[opt.labelKey], `KO missing ${opt.labelKey}`);
  assert.ok(EP_APPS_MESSAGES_EN[opt.labelKey], `EN missing ${opt.labelKey}`);
  assert.ok(EP_APPS_MESSAGES_KO[opt.descKey], `KO missing ${opt.descKey}`);
  assert.ok(EP_APPS_MESSAGES_EN[opt.descKey], `EN missing ${opt.descKey}`);
}

assert.equal(Object.keys(EP_APPS_MESSAGES_KO).length, Object.keys(EP_APPS_MESSAGES_EN).length);

console.log('companyAppAccess.test.ts: ok');
