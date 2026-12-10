/**
 * personal_plant_ops 런처 타일 게이트.
 * 실행: npx tsx src/pages/workspace/companyAppLauncherGate.test.ts
 */
import assert from 'node:assert/strict';
import { INDUSTRY_PRESETS } from '@/app/presets/presetRegistry';
import { readFileSync } from 'node:fs';
import { resolveEnabledCaps, tileAllowed } from './CompanyAppLauncherDashboard';
import { canAccessCompanyApp } from './companyAppAccess';
import { PUBLISHED_COMPANY_APPS, isCompanyAppEnabled } from './publishedCompanyApps';

const plant = INDUSTRY_PRESETS.personal_plant_ops;
assert.ok(plant);

const presetCaps = plant.capabilities as readonly string[];
const defaultHidden = (plant.defaultSettings as { hidden_capabilities?: string[] })?.hidden_capabilities ?? [];
assert.ok(presetCaps.includes('facility_incident_report'), 'incident cap in product bundle');
assert.ok(presetCaps.includes('seat_room'), 'seat_room in product bundle');
assert.deepEqual(
  defaultHidden.slice().sort(),
  [
    'facility_incident_report',
    'recipe_bom',
    'rental_equipment',
    'safety_consent',
    'seat_room',
  ].sort(),
  'default hidden_capabilities snapshot',
);

const enabled = resolveEnabledCaps(
  'personal_plant_ops',
  [],
  [],
  []
);

assert.ok(enabled.includes('approval_workflow'));
assert.ok(enabled.includes('mbo'));
assert.ok(enabled.includes('inventory'));
assert.ok(enabled.includes('whistleblower_grievance'));
assert.ok(enabled.includes('office_supply_request'));
assert.ok(enabled.includes('shuttle_dispatch'));
assert.ok(!enabled.includes('recipe_bom'), 'default hidden BOM');
assert.ok(enabled.includes('supply_restock'), 'supply_restock now visible by default');
assert.ok(enabled.includes('sop_risk_assessment'), 'SOP required');
assert.ok(!enabled.includes('facility_incident_report'), 'incident app hidden');
assert.ok(!enabled.includes('seat_room'), 'seat_room default hidden');
assert.ok(enabled.includes('task_pipeline'));
assert.ok(enabled.includes('maintenance_checklist'));
assert.ok(enabled.includes('equipment_lifecycle'));

assert.equal(tileAllowed({ requiredAnyCapability: ['vehicle_shuttle'] } as never, enabled), false);
assert.equal(tileAllowed({ requiredAnyCapability: ['feedbacks'] } as never, enabled), false);
assert.equal(tileAllowed({ requiredAnyCapability: ['booking', 'seat_room'] } as never, enabled), true);
assert.equal(tileAllowed({ requiredAnyCapability: ['office_supply_request'] } as never, enabled), true);
assert.equal(tileAllowed({ requiredAnyCapability: ['supply_restock'] } as never, enabled), true);
assert.equal(tileAllowed({ requiredAnyCapability: ['shuttle_dispatch'] } as never, enabled), true);
assert.equal(tileAllowed({ requiredAnyCapability: ['facility_incident_report'] } as never, enabled), false);
assert.equal(
  tileAllowed({ requiredAnyCapability: ['research_project'] } as never, enabled, false),
  false,
  'R&D tile blocked without member app access'
);

assert.equal(plant.readinessLevel, 'basic_ui');

// ── 시범 운영 범위: 런처 타일 노출 = 운영 범위 ──
// 프리셋 capability가 켜져 있어도(위 enabled) 범위 밖 앱은 어떤 역할에게도 타일이 보이면 안 된다.
const members = [
  { role: 'owner', customRole: null, feature_permissions: {} },
  { role: 'admin', customRole: null, feature_permissions: {} },
  { role: 'staff', customRole: null, feature_permissions: {} },
  // 위임자(P1 #4): members:manage 보유 일반 직원 — 조직 관리 타일이 보인다
  { role: 'staff', customRole: null, feature_permissions: { 'members:manage': true } },
];
for (const app of PUBLISHED_COMPANY_APPS) {
  for (const member of members) {
    const memberOk = canAccessCompanyApp(app.id, member);
    const visible = tileAllowed({ requiredAnyCapability: app.capabilities } as never, enabled, memberOk);
    if (!isCompanyAppEnabled(app.id)) {
      assert.equal(visible, false, `${app.id}: tile hidden for ${member.role} (outside pilot scope)`);
    } else if (app.id === 'org_admin') {
      const delegated = member.feature_permissions?.['members:manage'] === true;
      assert.equal(
        visible,
        // 059(오너 결정): 관리자 = admin 만 — owner 는 위임 키가 있어야 타일이 보인다
        member.role === 'admin' || delegated,
        'org_admin tile: admin and delegates (members:manage / roles:assign / org_structure:manage) only'
      );
    } else {
      assert.equal(visible, true, `${app.id}: tile visible for ${member.role}`);
    }
  }
}

// 홈 브리핑의 SOP 결재 대기 조회도 범위 밖이면 하지 않는다(범위 밖 앱 링크가 홈에 섞이지 않게).
const launcherSrc = readFileSync(new URL('./CompanyAppLauncherDashboard.tsx', import.meta.url), 'utf8');
assert.match(launcherSrc, /!isCompanyAppEnabled\('sop_risk'\)/, 'SOP pending count is scope-gated');
assert.match(launcherSrc, /canAccessCompanyApp\(/, 'tiles use the shared access rule (includes scope)');

console.log('companyAppLauncherGate.test.ts: ok');
