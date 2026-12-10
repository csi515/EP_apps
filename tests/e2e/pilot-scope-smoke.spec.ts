/**
 * 시범 운영 범위 스모크: MBO · 조직 관리 · 노경 건의함만 열려 있고, 나머지 앱은 렌더되지 않는다.
 * 범위는 VITE_ENABLED_COMPANY_APPS(미설정 시 기본값)로 정한다 — 전체 범위로 띄운 환경에서는 건너뛴다.
 * suite: npx playwright test tests/e2e/pilot-scope-smoke.spec.ts
 */
import { test, expect } from '@playwright/test';
import { loginAsOwner } from './helpers';

const scopeEnv = (process.env.VITE_ENABLED_COMPANY_APPS || '').trim();

const OUT_OF_SCOPE_ROUTE_URLS = [
  '/workspace/training',
  '/workspace/training/manage',
  '/workspace/sop-risk',
  '/workspace/sop-risk/inbox',
  '/workspace/shuttle/my',
  '/workspace/volunteer',
  '/workspace/office-supply',
  '/workspace/supply-restock',
  '/workspace/resources',
  '/rnd/projects',
];

/**
 * 셸 탭 URL로도 같은 화면이 열리던 경로.
 * 범위 안내를 보여 주거나, 기존 역할 가드(useTabGuard)가 워크스페이스 홈으로 돌려보낸다 — 둘 다 앱은 렌더되지 않는다.
 */
const OUT_OF_SCOPE_TAB_URLS = [
  '/sop-risk',
  '/risk-approvals',
  '/supply-restock',
  '/research-projects',
  '/patents',
  '/fleet',
];

test.describe('pilot-scope-smoke', () => {
  test.skip(
    Boolean(scopeEnv),
    `VITE_ENABLED_COMPANY_APPS=${scopeEnv} — 시범 운영 기본 범위가 아닌 환경`,
  );

  test('launcher shows only the pilot apps and out-of-scope URLs do not render', async ({ page }) => {
    await loginAsOwner(page);

    await page.goto('/workspace');
    const launcher = page.getByTestId('company-app-launcher');
    await expect(launcher).toBeVisible({ timeout: 45000 });
    for (const path of ['/workspace/mbo', '/workspace/grievances', '/workspace/org-admin']) {
      await expect(launcher.locator(`a[href="${path}"]`)).toHaveCount(1);
    }
    for (const path of [
      '/workspace/training',
      '/workspace/sop-risk',
      '/workspace/shuttle/my',
      '/workspace/volunteer',
      '/workspace/office-supply',
      '/workspace/supply-restock',
      '/workspace/resources',
      '/rnd',
    ]) {
      await expect(launcher.locator(`a[href="${path}"]`)).toHaveCount(0);
    }

    const notice = page.getByTestId('company-app-out-of-pilot');
    for (const url of OUT_OF_SCOPE_ROUTE_URLS) {
      await page.goto(url);
      await expect(notice, `${url} must show the out-of-pilot notice`).toBeVisible({ timeout: 45000 });
      // 앱 본문이 렌더되지 않아야 한다
      await expect(page.getByTestId('desktop-sop-risk-matrix')).toHaveCount(0);
    }
    for (const url of OUT_OF_SCOPE_TAB_URLS) {
      await page.goto(url);
      await expect(
        notice.or(launcher),
        `${url} must show the out-of-pilot notice or fall back to the workspace home`,
      ).toBeVisible({ timeout: 45000 });
      await expect(page.getByTestId('desktop-sop-risk-matrix')).toHaveCount(0);
    }
  });
});
