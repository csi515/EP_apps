/**
 * 시범 운영: 전자결재가 범위 밖일 때 MBO "승인 요청"이 막히지 않고 목표를 submitted로 바꾸며,
 * 승인·반려는 MBO 목표 상세에서 처리되는지 검증한다.
 * suite: npx playwright test tests/e2e/mbo-approval-pilot.spec.ts
 */
import { test, expect, type Page } from '@playwright/test';
import { loginAsAdmin } from './helpers';

const platformScopeEnv = (process.env.VITE_ENABLED_PLATFORM_FEATURES || '').trim().toLowerCase();
const eApprovalInScope =
  platformScopeEnv === 'all' ||
  platformScopeEnv === '*' ||
  platformScopeEnv.split(/[\s,]+/).includes('e_approval');

async function createObjective(page: Page, title: string) {
  await page.goto('/workspace/mbo/projects');
  const createOpen = page.getByTestId('mbo-create-objective-open');
  await expect(createOpen.first()).toBeVisible({ timeout: 45000 });
  await createOpen.first().click();
  await expect(page.getByTestId('mbo-create-objective-form')).toBeVisible({ timeout: 10000 });
  await page.getByTestId('mbo-create-objective-title').fill(title);
  await page.getByTestId('mbo-create-objective-criteria').fill('e2e KPI');
  const createDialog = page.getByRole('dialog', { name: '새 목표 등록' });
  for (let i = 0; i < 2; i += 1) {
    const nextBtn = createDialog.getByRole('button', { name: /^다음$/ });
    if (!(await nextBtn.isVisible().catch(() => false))) break;
    await nextBtn.click();
  }
  await page.getByTestId('mbo-create-objective-submit').click();
  await expect(page.getByText(title).first()).toBeVisible({ timeout: 20000 });
}

async function openObjectiveDetail(page: Page, title: string) {
  await page.goto('/workspace/mbo/projects');
  const strip = page.getByTestId('mbo-alignment-strip');
  if (!(await strip.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: /전사·팀 목표 현황/ }).first().click();
  }
  await expect(strip).toBeVisible({ timeout: 15000 });
  for (const slot of ['mine', 'department', 'company']) {
    const btn = page.getByTestId(`mbo-align-slot-${slot}`);
    if (await btn.isEnabled().catch(() => false)) {
      await btn.click();
      const row = page
        .getByTestId('mbo-alignment-slot-modal')
        .locator('[data-testid^="mbo-alignment-row-"]')
        .filter({ hasText: title })
        .first();
      if (await row.isVisible({ timeout: 5000 }).catch(() => false)) {
        await row.click();
        await expect(page.getByTestId('mbo-objective-detail-modal')).toBeVisible({ timeout: 15000 });
        return;
      }
      await page.keyboard.press('Escape');
    }
  }
  throw new Error(`objective detail not reachable for ${title}`);
}

test.describe('mbo-approval-pilot', () => {
  test.skip(eApprovalInScope, 'VITE_ENABLED_PLATFORM_FEATURES에 e_approval 포함 — 전자결재 경로 환경');

  test('승인 요청 → submitted in MBO, then approve / reject in goal detail', async ({ page }) => {
    await loginAsAdmin(page);
    const stamp = Date.now();

    // 1) 승인 흐름
    const approveTitle = `e2e-mbo-approve-${stamp}`;
    await createObjective(page, approveTitle);
    await openObjectiveDetail(page, approveTitle);
    const detail = page.getByRole('dialog').filter({ has: page.getByTestId('mbo-objective-detail-modal') });
    // '목표 변경 승인 요청'(잠금 중 변경 경로)과 구분 — 작성 중 목표의 승인 요청 버튼
    await detail.getByTestId('mbo-detail-request-approval').click();
    // 전자결재 모달로 가지 않는다
    await expect(page.getByRole('dialog', { name: '계획 결재 상신' })).toHaveCount(0);
    await expect(detail.getByTestId('mbo-detail-approve')).toBeVisible({ timeout: 20000 });
    await expect(detail.getByTestId('mbo-detail-reject')).toBeVisible();
    await detail.getByTestId('mbo-detail-approve').click();
    await expect(detail.getByText('승인', { exact: true }).first()).toBeVisible({ timeout: 20000 });
    await expect(detail.getByTestId('mbo-detail-approve')).toHaveCount(0);

    // 2) 반려 흐름
    const rejectTitle = `e2e-mbo-reject-${stamp}`;
    await createObjective(page, rejectTitle);
    await openObjectiveDetail(page, rejectTitle);
    // '목표 변경 승인 요청'(잠금 중 변경 경로)과 구분 — 작성 중 목표의 승인 요청 버튼
    await detail.getByTestId('mbo-detail-request-approval').click();
    await expect(detail.getByTestId('mbo-detail-reject')).toBeVisible({ timeout: 20000 });
    await detail.getByTestId('mbo-detail-reject').click();
    const reason = page.getByRole('dialog').filter({ hasText: /반려/ }).last();
    await reason.locator('textarea').first().fill('e2e 반려 사유');
    await reason.getByRole('button', { name: /반려/ }).last().click();
    await expect(page.getByText(/반려/).first()).toBeVisible({ timeout: 20000 });
  });
});
