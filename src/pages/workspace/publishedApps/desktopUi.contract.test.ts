/**
 * 게시 앱 데스크탑 우선·공통 UI 가드레일.
 * 실행: npx tsx src/pages/workspace/publishedApps/desktopUi.contract.test.ts
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLISHED_COMPANY_APPS } from '../publishedCompanyApps';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

const CAPABILITY_ROOTS: Record<string, readonly string[]> = {
  research: ['src/capabilities/research_project'],
  mbo: ['src/capabilities/mbo/ui'],
  shuttle: ['src/capabilities/shuttle_dispatch/ui'],
  resources: [
    'src/capabilities/resources/ui',
    'src/pages/workspace/WorkspaceResourcesPage.tsx',
  ],
  sop_risk: ['src/capabilities/sop_risk_assessment/components'],
  grievances: ['src/capabilities/whistleblower_grievance/components'],
  volunteer: ['src/capabilities/volunteer_activity/ui'],
  office_supply: ['src/capabilities/office_supply_request/ui'],
  supply_restock: ['src/capabilities/supply_restock/ui'],
  training: ['src/capabilities/training_ack/ui'],
  app_access: [
    'src/pages/workspace/WorkspaceStaffAccessPage.tsx',
    'src/pages/workspace/staffAccess',
  ],
};

const ALLOWED_FIXED_INSET = new Set([
  'src/shared/components/ui/Modal.tsx',
]);

function listTsxFiles(absPath: string): string[] {
  if (!existsSync(absPath)) return [];
  const st = statSync(absPath);
  if (st.isFile()) {
    return absPath.endsWith('.tsx') || absPath.endsWith('.ts') ? [absPath] : [];
  }
  const out: string[] = [];
  for (const name of readdirSync(absPath)) {
    if (name === 'node_modules' || name.endsWith('.test.ts') || name.endsWith('.test.tsx')) {
      continue;
    }
    out.push(...listTsxFiles(join(absPath, name)));
  }
  return out;
}

function relPosix(abs: string): string {
  return relative(root, abs).split('\\').join('/');
}

console.log('[test:published-desktop-ui] start');

assert.match(
  readFileSync(join(root, 'docs/EP_UI_INTERACTION.md'), 'utf8'),
  /데스크탑 우선/
);
assert.match(
  readFileSync(join(root, 'src/shared/components/ui/workPageSpacing.ts'), 'utf8'),
  /px-4/
);

for (const app of PUBLISHED_COMPANY_APPS) {
  const roots = CAPABILITY_ROOTS[app.id] ?? [];
  assert.ok(roots.length > 0, `${app.id}: capability roots defined`);

  const files = new Set<string>();
  files.add(join(root, app.pageRel));
  for (const surface of app.errorSurfaceRels) {
    files.add(join(root, surface));
  }
  for (const capRoot of roots) {
    for (const f of listTsxFiles(join(root, capRoot))) {
      files.add(f);
    }
  }

  for (const abs of files) {
    if (!existsSync(abs)) continue;
    if (!abs.endsWith('.tsx') && !abs.endsWith('.ts')) continue;
    const rel = relPosix(abs);
    const src = readFileSync(abs, 'utf8');

    if (!ALLOWED_FIXED_INSET.has(rel)) {
      assert.doesNotMatch(
        src,
        /fixed inset-0/,
        `${rel}: custom fixed inset-0 금지 — shared Modal 사용`
      );
    }

    assert.doesNotMatch(
      src,
      /from ['"]@\/components\/common\/ResponsiveTable['"]/,
      `${rel}: legacy ResponsiveTable import 금지 — @/shared/components/ui 사용`
    );

    assert.doesNotMatch(
      src,
      /data-testid=["']sop-step-cards["']/,
      `${rel}: 모바일 카드 주 UI(sop-step-cards) 금지`
    );
  }
}

console.log('publishedApps/desktopUi.contract.test.ts: ok');
