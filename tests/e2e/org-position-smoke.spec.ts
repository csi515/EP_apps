/** 임직원 직책 지정 스모크. 로컬 스택 healthy + 배치된 멤버가 있을 때만 저장까지 수행. */
import { test, expect } from '@playwright/test';
import { loginAsOwner } from './helpers';

async function isLocalStackHealthy(): Promise<boolean> {
  try {
    const [auth, pgrst] = await Promise.all([
      fetch('http://127.0.0.1:3000/api/local-auth/health').catch(() =>
        fetch('http://127.0.0.1:8787/api/local-auth/health'),
      ),
      fetch('http://127.0.0.1:3001/'),
    ]);
    if (!auth.ok || !pgrst.ok) return false;
    const body = (await auth.json().catch(() => null)) as { ok?: boolean; driver?: string } | null;
    return Boolean(body?.ok && body.driver === 'postgres');
  } catch {
    return false;
  }
}

test.describe('org-position-smoke', () => {
  test('owner opens members and can assign a placement position', async ({ page }) => {
    const stackOk = await isLocalStackHealthy();

    await loginAsOwner(page);
    await page.goto('/workspace/org-admin/members');
    await expect(page).toHaveURL(/\/workspace\/org-admin\/members/);
    await expect(page.getByTestId('member-list-page')).toBeVisible({ timeout: 45000 });

    const setPosition = page.getByTestId('member-set-position');
    const count = await setPosition.count();
    if (!count) {
      test.skip(true, stackOk ? 'No placed members with position action' : 'Position action unavailable');
      return;
    }

    try {
      await setPosition.first().click({ timeout: 10000 });
      await expect(page.getByTestId('member-position-modal')).toBeVisible({ timeout: 10000 });
      const select = page.getByTestId('member-position-select');
      await expect(select).toBeVisible({ timeout: 10000 });
      const values = await select.locator('option').evaluateAll((els) =>
        els.map((el) => (el as HTMLOptionElement).value),
      );
      expect(values.length).toBeGreaterThan(0);
      const pick = values.includes('팀장') ? '팀장' : values[0]!;
      await select.selectOption(pick);
      await page.getByTestId('member-position-save').click();
      await expect(page.getByTestId('member-position-modal')).toBeHidden({ timeout: 20000 });
    } catch (err) {
      if (stackOk) throw err;
      test.skip(true, 'Member position flow unavailable (UI or PostgREST)');
    }
  });
});
