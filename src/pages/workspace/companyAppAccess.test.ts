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

const staffMbo = {
  role: 'staff',
  customRole: { permissions: mapPresetPermissionTokensToRoleMap(['mbo:view']) },
  feature_permissions: {},
};

assert.equal(canAccessCompanyApp('mbo', staffMbo), true, 'mbo:view grants MBO app');

assert.equal(
  canAccessCompanyApp('mbo', {
    role: 'staff',
    customRole: { permissions: mapPresetPermissionTokensToRoleMap([]) },
    feature_permissions: {},
  }),
  true,
  'MBO launcher is open to org members without mbo:view'
);

assert.equal(
  canAccessCompanyApp('mbo', {
    ...staffMbo,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: false },
  }),
  false,
  'explicit company_app:mbo false blocks despite role'
);

assert.equal(
  canAccessCompanyApp('mbo', {
    role: 'staff',
    customRole: { permissions: mapPresetPermissionTokensToRoleMap([]) },
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: true },
  }),
  true,
  'explicit company_app:mbo true without role'
);

assert.equal(
  canAccessCompanyApp('sop_risk', staffMbo),
  true,
  'SOP app is open to org members for view and dept collab edit'
);

assert.equal(
  canAccessCompanyApp('sop_risk', {
    role: 'staff',
    customRole: null,
    feature_permissions: { 'safety:manage': true },
  }),
  true,
  'safety:manage feature opens SOP app'
);

assert.equal(
  canAccessCompanyApp('research', { role: 'owner', customRole: null }),
  false,
  'research is hiddenFromLauncher — denied for all roles'
);

assert.equal(
  canAccessCompanyApp('app_access', {
    role: 'staff',
    customRole: null,
    feature_permissions: {},
  }),
  true,
  'app_access is always open to signed-in members'
);
assert.equal(
  canAccessCompanyApp('app_access', null),
  false,
  'app_access still requires a member context'
);

assert.equal(
  canAccessCompanyApp('sop_risk', { role: 'manager', customRole: null, feature_permissions: {} }),
  true,
  'org admin (manager) sees all apps including SOP'
);

assert.equal(
  canAccessCompanyApp('mbo', {
    role: 'manager',
    customRole: null,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: false },
  }),
  true,
  'org admin bypasses explicit company_app deny'
);

assert.equal(
  canAccessCompanyApp('research', {
    role: 'staff',
    customRole: { permissions: mapPresetPermissionTokensToRoleMap(['research_project:view']) },
  }),
  false,
  'research_project:view alone must not open research portal launcher'
);
assert.equal(
  canAccessCompanyApp('research', {
    role: 'staff',
    customRole: {
      permissions: mapPresetPermissionTokensToRoleMap(['research_project:update', 'rnd_portal:access']),
    },
  }),
  false,
  'research stays hidden even with portal tokens while hiddenFromLauncher'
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
  describeAppPermissionEffectiveState('mbo', staffMbo),
  'role',
  'mbo:view → role state'
);
assert.equal(
  describeAppPermissionEffectiveState('mbo', {
    ...staffMbo,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: false },
  }),
  'denied'
);
assert.equal(
  describeAppPermissionEffectiveState('mbo', {
    role: 'staff',
    customRole: null,
    feature_permissions: { [companyAppAccessFeatureKey('mbo')]: true },
  }),
  'granted'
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
