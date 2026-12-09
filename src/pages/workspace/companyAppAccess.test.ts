/**
 * 사내 앱 런처·라우트 접근 규칙
 * 실행: npx tsx src/pages/workspace/companyAppAccess.test.ts
 */
import assert from 'node:assert/strict';
import { mapPresetPermissionTokensToRoleMap } from '@/core/organizations/services/epRoleSeed';
import {
  canAccessCompanyApp,
  companyAppAccessFeatureKey,
  COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS,
  describeAppPermissionEffectiveState,
  getMemberFeatureTriState,
} from './companyAppAccess';
import { FEATURE_OPTION_I18N, EP_APPS_MESSAGES_KO, EP_APPS_MESSAGES_EN } from '@/core/i18n/epAppsMessages';

const emptyStaff = {
  role: 'staff',
  customRole: { permissions: mapPresetPermissionTokensToRoleMap([]) },
  feature_permissions: {},
};

assert.equal(
  canAccessCompanyApp('mbo', emptyStaff),
  false,
  'staff without company_app:mbo cannot open MBO'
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
  'legacy company_app:mbo false without duty → no access'
);

assert.equal(
  canAccessCompanyApp('grievances', {
    ...emptyStaff,
    feature_permissions: {
      [companyAppAccessFeatureKey('grievances')]: false,
      grievances_manage: true,
    },
  }),
  true,
  'legacy company_app false does not block duty-implied access'
);

assert.equal(
  canAccessCompanyApp('sop_risk', emptyStaff),
  true,
  'SOP openToAllMembers allows route access even when launcher-hidden'
);
assert.equal(
  canAccessCompanyApp('training', emptyStaff),
  true,
  'training openToAllMembers allows route access even when launcher-hidden'
);

assert.equal(
  canAccessCompanyApp('shuttle', emptyStaff),
  false,
  'shuttle is hiddenFromLauncher'
);

assert.equal(
  canAccessCompanyApp('shuttle', {
    ...emptyStaff,
    feature_permissions: { 'shuttle:manage': true },
  }),
  false,
  'hidden shuttle denies even with shuttle:manage duty'
);

assert.equal(
  canAccessCompanyApp('grievances', {
    ...emptyStaff,
    feature_permissions: { grievances_manage: true },
  }),
  true,
  'grievances_manage duty implies grievances app'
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
  'role grievances_manage implies grievances app'
);

assert.equal(
  canAccessCompanyApp('mbo', { role: 'admin', customRole: null, feature_permissions: {} }),
  true,
  'admin omnipotent opens MBO'
);

assert.equal(
  canAccessCompanyApp('mbo', { role: 'owner', customRole: null, feature_permissions: {} }),
  true,
  'owner omnipotent opens MBO'
);

assert.equal(
  canAccessCompanyApp('mbo', { role: 'manager', customRole: null, feature_permissions: {} }),
  false,
  'manager does not auto-open assignable apps without grant'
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
  'research is hiddenFromLauncher — denied for all roles'
);

assert.equal(
  canAccessCompanyApp('org_admin', {
    role: 'staff',
    customRole: null,
    feature_permissions: {},
  }),
  true,
  'org_admin is always open to signed-in members'
);
assert.equal(
  canAccessCompanyApp('org_admin', null),
  false,
  'org_admin still requires a member context'
);
assert.equal(
  canAccessCompanyApp('training', { role: 'staff', customRole: null, feature_permissions: {} }),
  true,
  'training is openToAllMembers (launcher-hidden still allows route access)'
);
assert.equal(
  canAccessCompanyApp('sop_risk', { role: 'staff', customRole: null, feature_permissions: {} }),
  true,
  'sop_risk is openToAllMembers (launcher-hidden still allows route access)'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'training' || o.appId === 'sop_risk'),
  'hidden/openToAllMembers apps are not in assignment options'
);
assert.equal(
  canAccessCompanyApp('volunteer', { role: 'owner', customRole: null }),
  false,
  'volunteer is hiddenFromLauncher — denied for all roles'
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
  'office_supply is hiddenFromLauncher — denied for all roles'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'office_supply'),
  'office_supply excluded from usage assignment options'
);
assert.equal(
  canAccessCompanyApp('supply_restock', { role: 'owner', customRole: null }),
  false,
  'supply_restock is hiddenFromLauncher — denied for all roles'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'supply_restock'),
  'supply_restock excluded from usage assignment options'
);
assert.equal(
  canAccessCompanyApp('resources', { role: 'owner', customRole: null }),
  false,
  'resources is hiddenFromLauncher — denied for all roles'
);
assert.ok(
  !COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.some((o) => o.appId === 'resources'),
  'resources excluded from usage assignment options'
);

assert.equal(
  describeAppPermissionEffectiveState('mbo', emptyStaff),
  'unset',
  'no grant → unset'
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
  'legacy false with no duty → denied display'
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
assert.equal(getMemberFeatureTriState('company_app:mbo', {}), 'unset');
assert.equal(getMemberFeatureTriState('company_app:mbo', { 'company_app:mbo': false }), 'denied');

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
