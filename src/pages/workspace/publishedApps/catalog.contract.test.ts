/**
 * 게시 앱 카탈로그 자체 계약: 런처 타일 수와 1:1
 * 실행: npx tsx src/pages/workspace/publishedApps/catalog.contract.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLISHED_COMPANY_APPS } from '../publishedCompanyApps';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const launcher = readFileSync(
  join(root, 'src/pages/workspace/CompanyAppLauncherDashboard.tsx'),
  'utf8'
);

assert.equal(PUBLISHED_COMPANY_APPS.length, 11, 'published app count');

for (const app of PUBLISHED_COMPANY_APPS) {
  if (app.hiddenFromLauncher) {
    assert.doesNotMatch(
      launcher,
      new RegExp(`id:\\s*'${app.id}'`),
      `hidden app ${app.id} must not appear in launcher`,
    );
    continue;
  }
  assert.match(launcher, new RegExp(`id:\\s*'${app.id}'`), `launcher has ${app.id}`);
}

assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'research' && a.hiddenFromLauncher),
  'research stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'office_supply' && a.hiddenFromLauncher),
  'office_supply stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'supply_restock' && a.hiddenFromLauncher),
  'supply_restock stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'resources' && a.hiddenFromLauncher),
  'resources stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'shuttle' && a.hiddenFromLauncher),
  'shuttle stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'sop_risk' && a.hiddenFromLauncher),
  'sop_risk stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'volunteer' && a.hiddenFromLauncher),
  'volunteer stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'training' && a.hiddenFromLauncher),
  'training stays in catalog but hiddenFromLauncher',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'mbo' && !a.hiddenFromLauncher),
  'mbo remains visible',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'grievances' && !a.hiddenFromLauncher),
  'grievances remains visible',
);
assert.ok(
  PUBLISHED_COMPANY_APPS.some((a) => a.id === 'org_admin' && !a.hiddenFromLauncher),
  'org_admin remains visible',
);

assert.doesNotMatch(launcher, /id:\s*'facility[_-]incident'|id:\s*'facility'/);
assert.match(launcher, /errorNotification:\s*false/, 'home approvals must suppress Failed to fetch toast');

console.log('publishedApps/catalog.contract.test.ts: ok');
