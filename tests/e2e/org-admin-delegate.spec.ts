/**
 * 조직 관리 위임자 진입(P1 #4 오너 결정): members:manage·roles:assign 위임자(rndhead = 부장 직급, manager)는
 * 런처 타일과 라우트로 조직 관리에 들어오고, 임직원 화면에서 관리 가능한 행만 액션을 받는다.
 * 관리자(admin) 전용(직급 템플릿·사업장 설정·마법사, 059)은 닫힌 채로 남고, 위임 키 없는 직원은 들어오지 못한다.
 * suite: npx playwright test tests/e2e/org-admin-delegate.spec.ts
 */
import { test, expect, type Page } from '@playwright/test';

const scopeEnv = (process.env.VITE_ENABLED_COMPANY_APPS || '').trim();

async function loginAs(page: Page, id: string) {
  await page.goto('/login');
  await expect(page.getByTestId('login-container')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('input-email').fill(id);
  await page.getByTestId('input-password').fill('EpTest123!');
  await page.getByTestId('btn-email-submit').click();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 45000 });
}

test.describe('org-admin-delegate', () => {
  test.skip(Boolean(scopeEnv), `VITE_ENABLED_COMPANY_APPS=${scopeEnv} — 시범 운영 기본 범위가 아닌 환경`);

  test('delegate (members:manage + roles:assign) enters org_admin but not full-power screens', async ({ page }) => {
    await loginAs(page, 'rndhead');

    // 런처 타일
    await page.goto('/workspace');
    const launcher = page.getByTestId('company-app-launcher');
    await expect(launcher).toBeVisible({ timeout: 45000 });
    await expect(launcher.locator('a[href="/workspace/org-admin"]')).toHaveCount(1);

    // 라우트 게이트 → 임직원 화면
    await page.goto('/workspace/org-admin');
    await expect(page).toHaveURL(/\/workspace\/org-admin\/members/, { timeout: 45000 });
    await expect(page.getByTestId('member-list-page')).toBeVisible({ timeout: 45000 });
    await expect(page.getByTestId('company-app-access-denied')).toHaveCount(0);

    // 관리자(admin)·팀장·대표(owner) 등 staff 가 아닌 행은 위임자에게 "보호" — 행 액션 없음(서버 규칙 11 과 동일)
    await expect(page.getByTestId('member-row-protected').first()).toBeVisible({ timeout: 45000 });

    // 직급 템플릿(직급·직책) 탭은 관리자(admin)만 — 직접 URL도 /my 로 돌려보낸다
    await expect(page.getByRole('link', { name: '직급·직책' })).toHaveCount(0);
    await page.goto('/workspace/org-admin/roles');
    await expect(page).toHaveURL(/\/workspace\/org-admin\/my/, { timeout: 45000 });

    // 사업장 설정·마법사는 시범 운영 동안 관리자 전용 유지
    for (const url of ['/workspace/settings', '/workspace/setup-wizard', '/onboarding/ep-setup']) {
      await page.goto(url);
      await expect(launcher, `${url} must redirect the delegate to the workspace home`).toBeVisible({ timeout: 45000 });
      await expect(page).toHaveURL(/\/workspace\/?$/);
    }
  });

  test('plain staff without a delegation key cannot enter org_admin', async ({ page }) => {
    await loginAs(page, 'staff@ep.local');
    await page.goto('/workspace');
    const launcher = page.getByTestId('company-app-launcher');
    await expect(launcher).toBeVisible({ timeout: 45000 });
    await expect(launcher.locator('a[href="/workspace/org-admin"]')).toHaveCount(0);
    await page.goto('/workspace/org-admin/members');
    await expect(page.getByTestId('member-list-page')).toHaveCount(0);
    await expect(page.getByTestId('company-app-access-denied')).toBeVisible({ timeout: 45000 });
  });
});
