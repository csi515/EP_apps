import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './helpers';

async function isLocalStackHealthy(): Promise<boolean> {
  try {
    const [auth, pgrst] = await Promise.all([
      fetch('http://127.0.0.1:3000/api/local-auth/health'),
      fetch('http://127.0.0.1:3001/'),
    ]);
    if (!auth.ok || !pgrst.ok) return false;
    const body = (await auth.json().catch(() => null)) as { ok?: boolean; driver?: string } | null;
    return Boolean(body?.ok && body.driver === 'postgres');
  } catch {
    return false;
  }
}

test.describe('mbo-monthly-smoke', () => {
  test('admin creates objective then sees it on projects hub', async ({ page }) => {
    const stackOk = await isLocalStackHealthy();

    await loginAsAdmin(page);
    await page.goto('/workspace/mbo');
    await expect(page).toHaveURL(/\/workspace\/mbo\/projects/);
    await expect(page.locator('body')).toContainText(/목표|MBO|월별|체크|진척|과제/i, {
      timeout: 45000,
    });

    const createOpen = page.getByTestId('mbo-create-objective-open');
    try {
      await expect(createOpen.first()).toBeVisible({ timeout: 45000 });
    } catch (err) {
      if (stackOk) {
        throw new Error(
          `Postgres+PostgREST stack healthy but MBO create control missing: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
      test.skip(true, 'MBO create control not available in this stack');
      return;
    }

    const title = `e2e-mbo-${Date.now()}`;
    try {
      await createOpen.first().click({ timeout: 10000 });
      await expect(page.getByTestId('mbo-create-objective-form')).toBeVisible({ timeout: 10000 });
      await page.getByTestId('mbo-create-objective-title').fill(title);
      await page.getByTestId('mbo-create-objective-criteria').fill('e2e KPI');

      // 3단계 마법사: 기본 → 계층 → 공개범위 → 등록
      // '다음' 버튼은 모달 안으로 한정 — 배경 과제 표 페이지네이션에도 '다음'이 있어 strict 위반이 난다
      const createDialog = page.getByRole('dialog', { name: '새 목표 등록' });
      for (let i = 0; i < 2; i += 1) {
        const nextBtn = createDialog.getByRole('button', { name: /^다음$/ });
        if (!(await nextBtn.isVisible().catch(() => false))) break;
        await nextBtn.click();
      }
      await expect(page.getByTestId('mbo-create-objective-submit')).toBeVisible({ timeout: 10000 });
      await page.getByTestId('mbo-create-objective-submit').click();
      await expect(page.getByText(title).first()).toBeVisible({ timeout: 20000 });
    } catch (err) {
      if (stackOk) throw err;
      test.skip(true, 'MBO create flow unavailable (UI or PostgREST)');
      return;
    }

    await page.goto('/workspace/mbo/projects');
    await expect(page).toHaveURL(/\/workspace\/mbo\/projects/);
    await expect(page.locator('body')).toContainText(/과제|목표|간트|일정|MBO/i, {
      timeout: 30000,
    });
  });
});
