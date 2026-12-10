/**
 * MBO P0 잠금 규칙 (docs/specs/mbo.md 규칙 8·12·14, D3·D8·D11, G4·G6·G18).
 * - "목표 잠금"을 누르면 날짜와 관계없이 즉시 잠긴다 (G6).
 * - 잠금 중에는 owner/admin 도 목표를 직접 고칠 수 없고 "목표 변경 승인 요청"만 보인다 (D8).
 * - 잠금 중 owner/admin 은 새 목표를 등록할 수 있지만, 조직장이 아닌 일반 멤버는 등록 버튼이 비활성화된다 (D11).
 * 끝나면 잠금 상태를 원래대로 되돌린다.
 * suite: npx playwright test tests/e2e/mbo-lock-pilot.spec.ts
 */
import { test, expect, type Page } from '@playwright/test';
import { E2E_PASSWORD, loginAsOwner } from './helpers';

const MEMBER_LOGIN = process.env.EP_E2E_MBO_MEMBER || 'rnd01';

async function loginAs(page: Page, loginId: string) {
  await page.goto('/login');
  await expect(page.getByTestId('login-container')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('input-email').fill(loginId);
  await page.getByTestId('input-password').fill(E2E_PASSWORD);
  await page.getByTestId('btn-email-submit').click();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 45000 });
}

async function readLockState(page: Page): Promise<'locked' | 'unlocked'> {
  const toggle = page.getByTestId('mbo-goal-lock-toggle');
  await expect(toggle).toBeVisible({ timeout: 45000 });
  const text = (await toggle.innerText()).trim();
  return text.includes('잠금 해제') ? 'locked' : 'unlocked';
}

async function setLockState(page: Page, want: 'locked' | 'unlocked') {
  await page.goto('/workspace/mbo/projects');
  if ((await readLockState(page)) === want) return;
  await page.getByTestId('mbo-goal-lock-toggle').click();
  await expect(page.getByTestId('mbo-goal-lock-toggle')).toContainText(
    want === 'locked' ? '잠금 해제' : '목표 잠금',
    { timeout: 20000 },
  );
}

test.describe.serial('mbo-lock-pilot', () => {
  let initialState: 'locked' | 'unlocked' = 'locked';

  test('owner: 즉시 잠금 → 등록은 가능, 직접 수정은 불가(변경 승인 요청만)', async ({ page }) => {
    await loginAsOwner(page);
    await page.goto('/workspace/mbo/projects');
    initialState = await readLockState(page);
    // G6: 해제 후 "목표 잠금"을 누르면 오늘 날짜와 관계없이 즉시 잠긴다 (새로고침 후에도 서버 판정이 잠금)
    await setLockState(page, 'unlocked');
    await setLockState(page, 'locked');
    await page.reload();
    await expect(page.getByTestId('mbo-goal-lock-toggle')).toContainText('잠금 해제', { timeout: 20000 });
    await expect(page.getByTestId('mbo-cycle-status-bar')).toContainText('지금은 목표 문구를 수정할 수 없습니다');

    const title = `e2e-mbo-lock-${Date.now()}`;
    const createOpen = page.getByTestId('mbo-create-objective-open').first();
    await expect(createOpen).toBeEnabled({ timeout: 20000 });
    await createOpen.click();
    await expect(page.getByTestId('mbo-create-objective-form')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('mbo-create-objective-title').fill(title);
    await page.getByTestId('mbo-create-objective-criteria').fill('e2e 잠금 KPI');
    const createDialog = page.getByRole('dialog', { name: '새 목표 등록' });
    for (let i = 0; i < 2; i += 1) {
      const nextBtn = createDialog.getByRole('button', { name: /^다음$/ });
      if (!(await nextBtn.isVisible().catch(() => false))) break;
      await nextBtn.click();
    }
    await page.getByTestId('mbo-create-objective-submit').click();
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 20000 });

    await page.goto('/workspace/mbo/projects');
    const strip = page.getByTestId('mbo-alignment-strip');
    if (!(await strip.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: /전사·팀 목표 현황/ }).first().click();
    }
    await expect(strip).toBeVisible({ timeout: 15000 });
    let opened = false;
    for (const slot of ['mine', 'department', 'company']) {
      const btn = page.getByTestId(`mbo-align-slot-${slot}`);
      if (!(await btn.isEnabled().catch(() => false))) continue;
      await btn.click();
      const row = page
        .getByTestId('mbo-alignment-slot-modal')
        .locator('[data-testid^="mbo-alignment-row-"]')
        .filter({ hasText: title })
        .first();
      if (await row.isVisible({ timeout: 5000 }).catch(() => false)) {
        await row.click();
        opened = true;
        break;
      }
      await page.keyboard.press('Escape');
    }
    expect(opened, 'objective detail reachable').toBe(true);
    const detail = page.getByRole('dialog').filter({ has: page.getByTestId('mbo-objective-detail-modal') });
    await expect(detail).toBeVisible({ timeout: 15000 });
    // D8: owner/admin 도 잠금 중 직접 수정 경로가 없다
    await expect(detail.getByTestId('mbo-detail-request-change')).toBeVisible();
    await expect(detail.getByTestId('mbo-detail-revise')).toHaveCount(0);
    await expect(detail.getByTestId('mbo-detail-objective-weight')).toHaveCount(0);
    await expect(detail.getByTestId('mbo-detail-weight-save')).toHaveCount(0);
  });

  test('일반 멤버: 잠금 중 새 목표 등록 비활성화 (D11)', async ({ page }) => {
    await loginAs(page, MEMBER_LOGIN);
    await page.goto('/workspace/mbo/projects');
    const createOpen = page.getByTestId('mbo-create-objective-open').first();
    await expect(createOpen).toBeVisible({ timeout: 45000 });
    await expect(createOpen).toBeDisabled({ timeout: 20000 });
    await expect(page.getByText('목표 잠금 중에는 관리자와 조직장만 새 목표를 등록할 수 있습니다.').first()).toBeVisible();
    // 잠금 토글은 관리자·조직장만
    await expect(page.getByTestId('mbo-goal-lock-toggle')).toHaveCount(0);
  });

  test('잠금 상태 복원', async ({ page }) => {
    await loginAsOwner(page);
    await setLockState(page, initialState);
  });
});
