/**
 * 시범 운영 범위 스모크: MBO · 조직 관리 · 노경 건의함만 열려 있고, 나머지 앱은 렌더되지 않는다.
 * 범위는 VITE_ENABLED_COMPANY_APPS(미설정 시 기본값)로 정한다 — 전체 범위로 띄운 환경에서는 건너뛴다.
 * suite: npx playwright test tests/e2e/pilot-scope-smoke.spec.ts
 */
import { test, expect } from '@playwright/test';
import { loginAsAdmin, loginAsOwner } from './helpers';

const scopeEnv = (process.env.VITE_ENABLED_COMPANY_APPS || '').trim();
const platformScopeEnv = (process.env.VITE_ENABLED_PLATFORM_FEATURES || '').trim();

/** 시범 운영에서 닫힌 플랫폼 기능(전자결재·재고) 경로 — 전용 라우트와 셸 탭 경로 */
const CLOSED_PLATFORM_URLS = [
  '/workspace/approvals',
  '/workspace/inventory',
  '/approvals',
  '/approval-workflow',
  '/inventory',
];

/** 관리자(admin) 전용 화면 — 059: owner·director 는 직원과 같다 */
const ADMIN_ONLY_URLS = ['/workspace/settings', '/workspace/setup-wizard', '/onboarding/ep-setup'];

async function loginAs(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await expect(page.getByTestId('login-container')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('input-email').fill(email);
  await page.getByTestId('input-password').fill(password);
  await page.getByTestId('btn-email-submit').click();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 45000 });
}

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
    await loginAsAdmin(page);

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

  test('e-approval and inventory are closed for everyone (admin included)', async ({ page }) => {
    test.skip(
      Boolean(platformScopeEnv),
      `VITE_ENABLED_PLATFORM_FEATURES=${platformScopeEnv} — 플랫폼 기능 기본 범위가 아닌 환경`,
    );
    await loginAsAdmin(page);
    const notice = page.getByTestId('company-app-out-of-pilot');
    const launcher = page.getByTestId('company-app-launcher');

    await page.goto('/workspace');
    await expect(launcher).toBeVisible({ timeout: 45000 });
    // 홈 "결재 대기" 알림 진입점도 없다
    await expect(page.getByText(/결재 대기 \d+건/)).toHaveCount(0);

    for (const url of CLOSED_PLATFORM_URLS) {
      await page.goto(url);
      await expect(
        notice.or(launcher),
        `${url} must show the out-of-pilot notice or fall back to the workspace home`,
      ).toBeVisible({ timeout: 45000 });
      await expect(page.locator('body')).not.toContainText('전사 전자결재함');
      await expect(page.locator('body')).not.toContainText('스마트 재고');
    }
    for (const url of ['/workspace/approvals', '/workspace/inventory']) {
      await page.goto(url);
      await expect(notice, `${url} must show the out-of-pilot notice`).toBeVisible({ timeout: 45000 });
    }
  });

  test('business settings and Zero-Setup wizard are admin-only', async ({ page }) => {
    // 관리자(admin): 진입 가능
    await loginAsAdmin(page);
    for (const url of ADMIN_ONLY_URLS) {
      await page.goto(url);
      await expect
        .poll(() => new URL(page.url()).pathname, { message: `${url} stays reachable for admin` })
        .toBe(url);
      await expect(page.locator('body')).toContainText(/설정|마법사|초기 구성/, { timeout: 45000 });
    }

    // 일반 직원·대표(owner, 059): 워크스페이스 홈으로 돌려보낸다
    const launcher = page.getByTestId('company-app-launcher');
    const signOut = async () => {
      await page.getByRole('button', { name: '계정 메뉴' }).click();
      await page.getByRole('menuitem', { name: '로그아웃' }).click();
      await expect(page).toHaveURL(/\/login/, { timeout: 45000 });
    };
    const expectRedirectHome = async (who: string) => {
      for (const url of ADMIN_ONLY_URLS) {
        await page.goto(url);
        await expect(launcher, `${url} must redirect ${who} to the workspace home`).toBeVisible({
          timeout: 45000,
        });
        await expect(page).toHaveURL(/\/workspace\/?$/);
      }
    };
    await signOut();
    await loginAs(page, 'staff@ep.local', 'EpTest123!');
    await expectRedirectHome('staff');

    await page.goto('/workspace');
    await expect(launcher).toBeVisible({ timeout: 45000 });
    await signOut();
    await loginAsOwner(page);
    await expectRedirectHome('owner');
  });
});
