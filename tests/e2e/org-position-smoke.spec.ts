/** 임직원 직책 지정 스모크. 로컬 스택 healthy + 배치된 멤버가 있을 때만 저장까지 수행. */
import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './helpers';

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
  test('admin opens members and can assign a placement position', async ({ page }) => {
    const stackOk = await isLocalStackHealthy();

    await loginAsAdmin(page);
    await page.goto('/workspace/org-admin/members');
    await expect(page).toHaveURL(/\/workspace\/org-admin\/members/);
    await expect(page.getByTestId('member-list-page')).toBeVisible({ timeout: 45000 });

    // 직책 지정은 행의 ⋯(추가 작업) 메뉴 안에서만 렌더된다 → 메뉴를 열어야 항목이 DOM에 생긴다.
    // 부서에 배치되지 않은 멤버는 모달에 저장 버튼/직책 select가 없으므로, 배치된 멤버를 찾을 때까지 순회한다.
    const moreButtons = page.getByRole('button', { name: /^(추가 작업|More actions)$/ });
    await expect(moreButtons.first()).toBeVisible({ timeout: 45000 });
    const moreCount = await moreButtons.count();
    const modal = page.getByTestId('member-position-modal');
    const select = page.getByTestId('member-position-select');
    let placedFound = false;
    try {
      for (let i = 0; i < moreCount; i += 1) {
        await moreButtons.nth(i).click({ timeout: 10000 });
        await page.getByTestId('member-set-position').click({ timeout: 10000 });
        await expect(modal).toBeVisible({ timeout: 10000 });
        if (await select.isVisible().catch(() => false)) {
          placedFound = true;
          break;
        }
        await page.keyboard.press('Escape');
        await expect(modal).toBeHidden({ timeout: 10000 });
      }
    } catch (err) {
      if (stackOk) throw err;
      test.skip(true, 'Member position flow unavailable (UI or PostgREST)');
      return;
    }
    if (!placedFound) {
      // dev 시드에는 부서에 배치된 멤버(박그룹장 등)가 있으므로 healthy 스택에서는 실패가 맞다.
      if (!stackOk) {
        test.skip(true, 'Position action unavailable');
        return;
      }
      throw new Error('Healthy stack but no placed member with position action (seed regression?)');
    }

    try {
      await expect(select).toBeVisible({ timeout: 10000 });
      const values = await select.locator('option').evaluateAll((els) =>
        els.map((el) => (el as HTMLOptionElement).value),
      );
      expect(values.length).toBeGreaterThan(0);
      const pick = values.includes('팀장') ? '팀장' : values[0]!;
      await select.selectOption(pick);
      await page.getByTestId('member-position-save').click();
      await expect(modal).toBeHidden({ timeout: 20000 });
    } catch (err) {
      if (stackOk) throw err;
      test.skip(true, 'Member position flow unavailable (UI or PostgREST)');
    }
  });
});
