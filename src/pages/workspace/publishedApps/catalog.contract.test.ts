/**
 * 게시 앱 카탈로그 자체 계약: 런처 타일 선언과 1:1, 시범 운영 범위(companyAppScope)와 정합.
 * 실행: npx tsx src/pages/workspace/publishedApps/catalog.contract.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PUBLISHED_COMPANY_APPS,
  isCompanyAppEnabled,
  listAssignablePublishedApps,
  listLauncherPublishedApps,
} from '../publishedCompanyApps';
import { PILOT_ENABLED_COMPANY_APPS } from '../companyAppScope';
import { LAUNCHER_TILELESS_APP_IDS } from './assertPublishedAppContract';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const launcher = readFileSync(
  join(root, 'src/pages/workspace/CompanyAppLauncherDashboard.tsx'),
  'utf8'
);

assert.equal(PUBLISHED_COMPANY_APPS.length, 11, 'published app count');

/** 연구소는 런처 타일이 없다(/rnd URL로만 진입). 나머지는 카탈로그 전체를 타일로 선언한다. */
for (const app of PUBLISHED_COMPANY_APPS) {
  if (LAUNCHER_TILELESS_APP_IDS.has(app.id)) {
    assert.doesNotMatch(launcher, new RegExp(`id:\\s*'${app.id}'`), `${app.id} has no launcher tile`);
    continue;
  }
  assert.match(launcher, new RegExp(`id:\\s*'${app.id}'`), `launcher declares ${app.id}`);
}

// ── 시범 운영 범위: 기본(env 미설정) 상태에서는 MBO · 조직 관리 · 노경 건의함만 ──
assert.deepEqual(
  [...PILOT_ENABLED_COMPANY_APPS].sort(),
  ['grievances', 'mbo', 'org_admin'],
  'pilot scope default'
);
// 이 테스트는 VITE_ENABLED_COMPANY_APPS가 없는 기본 환경을 전제로 한다(전체 범위 회귀는 companyAppScope.test.ts).
const enabledIds = PUBLISHED_COMPANY_APPS.filter((a) => isCompanyAppEnabled(a.id)).map((a) => a.id);
if (!process.env.VITE_ENABLED_COMPANY_APPS) {
  assert.deepEqual(enabledIds.slice().sort(), ['grievances', 'mbo', 'org_admin']);
  for (const id of ['research', 'shuttle', 'resources', 'sop_risk', 'volunteer', 'office_supply', 'supply_restock', 'training'] as const) {
    assert.equal(isCompanyAppEnabled(id), false, `${id} stays in catalog but is outside pilot scope`);
  }
  assert.deepEqual(
    listLauncherPublishedApps().map((a) => a.id).sort(),
    ['grievances', 'mbo'],
    'launcher list excludes out-of-scope apps (org_admin has its own tile)'
  );
  assert.deepEqual(
    listAssignablePublishedApps().map((a) => a.id).sort(),
    ['grievances', 'mbo'],
    'assignable list excludes out-of-scope apps'
  );
}
assert.ok(enabledIds.includes('org_admin'), 'org_admin is always enabled (lock-out guard)');

assert.doesNotMatch(launcher, /id:\s*'facility[_-]incident'|id:\s*'facility'/);
assert.match(launcher, /errorNotification:\s*false/, 'home approvals must suppress Failed to fetch toast');

console.log('publishedApps/catalog.contract.test.ts: ok');
