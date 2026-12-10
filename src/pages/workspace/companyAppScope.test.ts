/**
 * 시범 운영 범위(companyAppScope) 계약.
 * 실행: npx tsx src/pages/workspace/companyAppScope.test.ts
 *
 * - env 파서 규칙(기본/all/목록/오타/조직 관리 잠금 방지)
 * - 기본 범위(MBO·조직 관리·노경 건의함)에서 런처·배정·진입 판정
 * - VITE_ENABLED_COMPANY_APPS로 코드 수정 없이 재활성화되는지 (별도 프로세스로 모듈을 새로 로드해 검증)
 * - 라우트·셸 탭 게이트가 범위를 쓰는지(정적)
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ALWAYS_ENABLED_COMPANY_APPS,
  PILOT_ENABLED_COMPANY_APPS,
  resolveCompanyAppScope,
  resolvePlatformFeatureForPath,
  resolvePlatformFeatureScope,
} from './companyAppScope';
import { PUBLISHED_COMPANY_APPS, type PublishedCompanyAppId } from './publishedCompanyApps';
import { TAB_COMPANY_APP, isTabOutOfPilotScope } from '@/app/industry/genericIndustryTabs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const ALL = PUBLISHED_COMPANY_APPS.map((a) => a.id);
const sorted = (set: ReadonlySet<string>) => [...set].sort();

// ── env 파서 ──
for (const raw of [undefined, null, '', '   ']) {
  const scope = resolveCompanyAppScope(raw, ALL);
  assert.equal(scope.source, 'default', `blank env → default (${JSON.stringify(raw)})`);
  assert.deepEqual(sorted(scope.enabled), ['grievances', 'mbo', 'org_admin']);
}
assert.deepEqual([...PILOT_ENABLED_COMPANY_APPS].sort(), ['grievances', 'mbo', 'org_admin']);

for (const raw of ['all', 'ALL', ' * ']) {
  const scope = resolveCompanyAppScope(raw, ALL);
  assert.equal(scope.source, 'all');
  assert.deepEqual(sorted(scope.enabled), [...ALL].sort(), `"${raw}" enables every catalog app`);
}

const list = resolveCompanyAppScope('mbo, training  sop_risk,,', ALL);
assert.equal(list.source, 'env');
assert.deepEqual(sorted(list.enabled), ['mbo', 'org_admin', 'sop_risk', 'training'], 'list + forced org_admin');
assert.equal(list.enabled.has('grievances'), false, 'unlisted app stays off');

const typo = resolveCompanyAppScope('mbo,grievence', ALL);
assert.deepEqual(typo.unknown, ['grievence']);
assert.deepEqual(sorted(typo.enabled), ['mbo', 'org_admin'], 'unknown ids are ignored, valid ones kept');

const onlyTypos = resolveCompanyAppScope('nope,whatever', ALL);
assert.equal(onlyTypos.source, 'default', 'no valid id → fall back to the pilot default (never "all")');
assert.deepEqual(sorted(onlyTypos.enabled), ['grievances', 'mbo', 'org_admin']);

for (const id of ALWAYS_ENABLED_COMPANY_APPS) {
  assert.equal(resolveCompanyAppScope('mbo', ALL).enabled.has(id), true, `${id} cannot be disabled`);
}
assert.ok(
  PILOT_ENABLED_COMPANY_APPS.every((id) => ALL.includes(id)),
  'pilot ids exist in the catalog'
);

// ── 셸 탭 → 앱 매핑 ──
for (const [tab, appId] of Object.entries(TAB_COMPANY_APP)) {
  assert.ok(ALL.includes(appId), `tab ${tab} maps to a catalog app (${appId})`);
}
if (!process.env.VITE_ENABLED_COMPANY_APPS) {
  for (const tab of [
    'sop-risk', 'risk-approvals', 'supply-restock', 'fleet',
    'lab-projects', 'research-projects', 'research-project-gates', 'patents', 'patent-ip-asset',
  ]) {
    assert.equal(isTabOutOfPilotScope(tab), true, `${tab} is blocked in the shell`);
  }
  for (const tab of ['mbo', 'grievances', 'whistleblower-grievances']) {
    assert.equal(isTabOutOfPilotScope(tab), false, `${tab} stays reachable`);
  }
  // 플랫폼 탭은 앱 범위와 무관하게 유지(소유자 판단 대상으로 보고만 한다)
  for (const tab of ['dashboard', 'intranet-hub', 'approvals', 'approval-workflow', 'inventory', 'bookings', 'seat-rooms', 'settings', 'account']) {
    assert.equal(isTabOutOfPilotScope(tab), false, `platform tab ${tab} is not an app tab`);
  }
}

// ── 정적: 라우트·셸이 범위 게이트를 사용 ──
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const gate = read('src/pages/workspace/CompanyAppAccessGate.tsx');
assert.match(gate, /isCompanyAppEnabled\(appId\)/);
assert.match(gate, /CompanyAppOutOfPilotPage/);
const shell = read('src/app/industry/GenericIndustryShell.tsx');
assert.match(shell, /isTabOutOfPilotScope\(activeTab\)/, 'shell blocks out-of-scope tabs');
assert.match(shell, /isTabOutOfPilotScope\(item\.tab\)/, 'shell hides out-of-scope nav items');
const outPage = read('src/pages/workspace/CompanyAppOutOfPilotPage.tsx');
assert.match(outPage, /data-testid="company-app-out-of-pilot"/);

// 카탈로그 앱 경로의 모든 Route가 CompanyAppAccessGate 안에 있어야 한다.
const appLines = read('src/App.tsx').split('\n');
const APP_ROUTE = /path="(\/workspace\/(resources|shuttle|sop-risk|volunteer|office-supply|supply-restock|training|mbo|grievances|feedbacks|org-admin)[^"]*|\/rnd)"/;
let checked = 0;
appLines.forEach((line, i) => {
  if (!APP_ROUTE.test(line)) return;
  if (/<Navigate /.test(line)) return; // 레거시 리다이렉트
  const window = appLines.slice(i, i + 4).join('\n');
  assert.match(window, /CompanyAppAccessGate appId="/, `route must be gated: ${line.trim()}`);
  checked += 1;
});
assert.ok(checked >= 15, `expected to verify the app routes, got ${checked}`);

// ── 재활성화: env만 바꿔 모듈을 새로 로드 ──
function probe(env: string | undefined, platformEnv?: string): {
  enabled: string[];
  source: string;
  launcher: string[];
  assignable: string[];
  staff: Record<string, boolean>;
  admin: Record<string, boolean>;
  owner: Record<string, boolean>;
  tabBlocked: boolean;
  platform: {
    eApproval: boolean;
    inventory: boolean;
    approvalsTabBlocked: boolean;
    inventoryTabBlocked: boolean;
    pathApprovals: string | null;
    pathInventory: string | null;
  };
} {
  const modUrl = pathToFileURL(join(here, 'companyAppAccess.ts')).href;
  const catUrl = pathToFileURL(join(here, 'publishedCompanyApps.ts')).href;
  const tabsUrl = pathToFileURL(join(root, 'src/app/industry/genericIndustryTabs.ts')).href;
  const code = `
    const acc = await import(${JSON.stringify(modUrl)});
    const cat = await import(${JSON.stringify(catUrl)});
    const tabs = await import(${JSON.stringify(tabsUrl)});
    const staff = { role: 'staff', customRole: null, feature_permissions: {} };
    const admin = { role: 'admin', customRole: null, feature_permissions: {} };
    const owner = { role: 'owner', customRole: null, feature_permissions: {} };
    const ids = cat.PUBLISHED_COMPANY_APPS.map((a) => a.id);
    console.log(JSON.stringify({
      enabled: ids.filter((id) => cat.isCompanyAppEnabled(id)),
      source: cat.getCompanyAppScope().source,
      launcher: cat.listLauncherPublishedApps().map((a) => a.id),
      assignable: cat.listAssignablePublishedApps().map((a) => a.id),
      staff: Object.fromEntries(ids.map((id) => [id, acc.canAccessCompanyApp(id, staff)])),
      admin: Object.fromEntries(ids.map((id) => [id, acc.canAccessCompanyApp(id, admin)])),
      owner: Object.fromEntries(ids.map((id) => [id, acc.canAccessCompanyApp(id, owner)])),
      tabBlocked: tabs.isTabOutOfPilotScope('sop-risk'),
      platform: {
        eApproval: cat.isPlatformFeatureEnabled('e_approval'),
        inventory: cat.isPlatformFeatureEnabled('inventory'),
        approvalsTabBlocked: tabs.isTabOutOfPilotPlatformScope('approvals'),
        inventoryTabBlocked: tabs.isTabOutOfPilotPlatformScope('inventory'),
        pathApprovals: cat.resolveOutOfScopePlatformFeatureForPath('/workspace/approvals'),
        pathInventory: cat.resolveOutOfScopePlatformFeatureForPath('/inventory'),
      },
    }));
  `;
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  delete childEnv.VITE_ENABLED_COMPANY_APPS;
  delete childEnv.VITE_ENABLED_PLATFORM_FEATURES;
  if (env !== undefined) childEnv.VITE_ENABLED_COMPANY_APPS = env;
  if (platformEnv !== undefined) childEnv.VITE_ENABLED_PLATFORM_FEATURES = platformEnv;
  const out = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], {
    cwd: root,
    env: childEnv,
    encoding: 'utf8',
  });
  return JSON.parse(out.trim().split('\n').pop() as string);
}

const base = probe(undefined);
assert.equal(base.source, 'default');
assert.deepEqual(base.enabled.slice().sort(), ['grievances', 'mbo', 'org_admin']);
assert.deepEqual(base.launcher.slice().sort(), ['grievances', 'mbo']);
assert.deepEqual(base.assignable.slice().sort(), ['grievances', 'mbo']);
assert.equal(base.staff.mbo, true);
assert.equal(base.staff.grievances, true);
assert.equal(base.staff.org_admin, false, 'plain staff never opens org_admin');
for (const id of ALL as PublishedCompanyAppId[]) {
  if (['mbo', 'grievances', 'org_admin'].includes(id)) continue;
  assert.equal(base.staff[id], false, `${id}: staff denied in pilot`);
  assert.equal(base.admin[id], false, `${id}: admin denied in pilot`);
  assert.equal(base.owner[id], false, `${id}: owner denied in pilot`);
}
// 059(오너 결정): 관리자 = admin 만. owner(직급·위임 키 없음)는 조직 관리 앱에 못 들어가고 MBO·건의함은 직원처럼 이용
assert.equal(base.admin.org_admin, true);
assert.equal(base.owner.org_admin, false, 'owner without delegation keys is staff-level');
assert.equal(base.owner.mbo, true);
assert.equal(base.owner.grievances, true);
assert.equal(base.tabBlocked, true);

const reenabled = probe('mbo,org_admin,grievances,training,sop_risk');
assert.equal(reenabled.source, 'env');
assert.equal(reenabled.staff.training, true, 'training re-enabled via env only');
assert.equal(reenabled.staff.sop_risk, true, 'sop_risk re-enabled via env only');
assert.equal(reenabled.staff.shuttle, false, 'unlisted apps remain off');
assert.ok(reenabled.launcher.includes('sop_risk') && reenabled.launcher.includes('training'));
assert.ok(!reenabled.assignable.includes('training'), 'openToAllMembers apps are never assignable');
assert.ok(reenabled.assignable.includes('grievances'));
assert.equal(reenabled.tabBlocked, false, 'shell tab opens again when sop_risk is in scope');

const everything = probe('all');
assert.equal(everything.source, 'all');
assert.deepEqual(everything.enabled.slice().sort(), [...ALL].sort());
assert.equal(everything.staff.shuttle, true);
assert.equal(everything.staff.volunteer, true);
assert.equal(everything.admin.research, true);

const garbage = probe('totally,wrong');
assert.equal(garbage.source, 'default', 'garbage env falls back to the pilot default');
assert.deepEqual(garbage.enabled.slice().sort(), ['grievances', 'mbo', 'org_admin']);

console.log('companyAppScope.test.ts: ok');

// ─────────────────────────────────────────────────────────────
// 플랫폼 기능 범위 (전자결재 · 재고)
// ─────────────────────────────────────────────────────────────
for (const raw of [undefined, null, '', '  ', 'none', 'NONE']) {
  const scope = resolvePlatformFeatureScope(raw);
  assert.equal(scope.enabled.size, 0, `platform blank/none → nothing enabled (${JSON.stringify(raw)})`);
}
assert.equal(resolvePlatformFeatureScope('none').source, 'none');
for (const raw of ['all', '*']) {
  assert.deepEqual([...resolvePlatformFeatureScope(raw).enabled].sort(), ['e_approval', 'inventory']);
}
assert.deepEqual([...resolvePlatformFeatureScope('e_approval').enabled], ['e_approval']);
assert.deepEqual(resolvePlatformFeatureScope('inventory bogus').unknown, ['bogus']);
assert.deepEqual([...resolvePlatformFeatureScope('inventory bogus').enabled], ['inventory']);
assert.equal(resolvePlatformFeatureScope('bogus').source, 'default', 'garbage → default (nothing)');
assert.equal(resolvePlatformFeatureScope('bogus').enabled.size, 0);

const pathCases: Array<[string, string | null]> = [
  ['/workspace/approvals', 'e_approval'],
  ['/workspace/approvals?requestId=1', 'e_approval'],
  ['/approvals', 'e_approval'],
  ['/approval-workflow', 'e_approval'],
  ['/workspace/inventory', 'inventory'],
  ['/inventory', 'inventory'],
  ['/workspace/mbo', null],
  ['/workspace/settings', null],
  ['/workspace/setup-wizard', null],
  ['/workspace', null],
];
for (const [path, expected] of pathCases) {
  assert.equal(resolvePlatformFeatureForPath(path), expected, `platform feature for ${path}`);
}

// ── 정적: 전용 라우트·셸 탭·홈 알림이 플랫폼 범위를 사용 ──
const appSrc = read('src/App.tsx');
assert.match(appSrc, /path="\/workspace\/approvals" element=\{<PilotPlatformFeatureGate featureId="e_approval">/);
assert.match(appSrc, /path="\/workspace\/inventory" element=\{<PilotPlatformFeatureGate featureId="inventory">/);
assert.match(appSrc, /path="\/workspace\/setup-wizard" element=\{<OrgAdminOnlyRoute>/);
assert.match(appSrc, /path="\/onboarding\/ep-setup" element=\{<OrgAdminOnlyRoute>/);
const shellSrc = read('src/app/industry/GenericIndustryShell.tsx');
assert.match(shellSrc, /isTabOutOfPilotPlatformScope\(activeTab\)/, 'shell blocks out-of-scope platform tabs');
assert.doesNotMatch(shellSrc, /<Navigate to="\/workspace"/, 'admin-only redirect lives in the route guard, not inside the shell (avoids redirect loop)');
const launcherSrc2 = read('src/pages/workspace/CompanyAppLauncherDashboard.tsx');
assert.match(launcherSrc2, /isPlatformFeatureEnabled\('e_approval'\)/, 'home pending-approval alert is scope-gated');
const overlaySrc = read('src/capabilities/mbo/ui/MboManagementOverlayStack.tsx');
assert.match(overlaySrc, /resolveMboPlanApprovalRequestRoute\(/, 'MBO approval request uses the route resolver');
assert.match(overlaySrc, /w\.planApprovalObjectiveId && isPlatformFeatureEnabled\('e_approval'\)/, 'e-approval modal never opens out of scope');

assert.deepEqual(
  base.platform,
  {
    eApproval: false,
    inventory: false,
    approvalsTabBlocked: true,
    inventoryTabBlocked: true,
    pathApprovals: 'e_approval',
    pathInventory: 'inventory',
  },
  'platform features (e-approval, inventory) are closed by default'
);
const platformReenabled = probe(undefined, 'e_approval');
assert.equal(platformReenabled.platform.eApproval, true, 'e-approval re-enabled via env');
assert.equal(platformReenabled.platform.inventory, false, 'inventory stays closed unless listed');
assert.equal(platformReenabled.platform.approvalsTabBlocked, false);
assert.equal(platformReenabled.platform.pathApprovals, null);
const platformAll = probe(undefined, 'all');
assert.equal(platformAll.platform.eApproval && platformAll.platform.inventory, true);
assert.equal(platformAll.platform.inventoryTabBlocked, false);
