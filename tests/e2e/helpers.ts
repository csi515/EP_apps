import { type Page, expect } from '@playwright/test';

/**
 * 059(오너 결정): 관리자 권한은 조직 역할 admin 만 가진다.
 * 로컬 기본 관리자 = admin@ep.local, 대표(owner) = 김대표(rndceo — 직급 권한만, 관리자 화면 불가).
 * 스테이징은 env로 덮어쓴다 (EP_STAGING_EMAIL 은 관리자 계정이어야 한다).
 */
export const E2E_ADMIN_LOGIN = process.env.EP_STAGING_EMAIL || 'admin@ep.local';
export const E2E_OWNER_LOGIN = process.env.EP_STAGING_OWNER_EMAIL || 'rndceo';
export const E2E_PASSWORD = process.env.EP_STAGING_PASSWORD || 'EpTest123!';
/** @deprecated 관리자 로그인 = E2E_ADMIN_LOGIN */
export const E2E_EMAIL = E2E_ADMIN_LOGIN;

/** 로그인 폼 제출 후 보호 경로로 이동할 때까지 대기 */
export async function loginWith(page: Page, loginId: string, password = E2E_PASSWORD) {
  await page.goto('/login');
  await expect(page.getByTestId('login-container')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('input-email').fill(loginId);
  await page.getByTestId('input-password').fill(password);
  await page.getByTestId('btn-email-submit').click();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 45000 });
}

/** 조직 관리자(admin) 로그인 — 설정·마법사·조직 관리·MBO 관리 흐름 */
export async function loginAsAdmin(page: Page) {
  await loginWith(page, E2E_ADMIN_LOGIN);
}

/** 대표(owner) 로그인 — 059 이후 직급 권한만 가진 일반 임직원 */
export async function loginAsOwner(page: Page) {
  await loginWith(page, E2E_OWNER_LOGIN, process.env.EP_STAGING_OWNER_PASSWORD || E2E_PASSWORD);
}
