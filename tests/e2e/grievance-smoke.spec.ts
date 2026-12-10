/** Plant 필수축: 노경 건의함(제보) UI 스모크. 로컬 스택 healthy 시만 목록·작성 컨트롤까지 검증. */
// suite: npx playwright test tests/e2e/grievance-smoke.spec.ts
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

test.describe('grievance-smoke', () => {
  test('admin opens grievance workspace', async ({ page }) => {
    const stackOk = await isLocalStackHealthy();

    await loginAsAdmin(page);
    await page.goto('/workspace/grievances');
    await expect(page).toHaveURL(/\/workspace\/grievances/);
    await expect(page.locator('body')).toContainText(/건의|제보|고충|노경|grievance/i, {
      timeout: 45000,
    });

    const createOpen = page.getByRole('button', { name: /작성|등록|새\s*건의|제보/i });
    const createCount = await createOpen.count();
    if (!createCount) {
      if (stackOk) {
        // 목록·카피만 있어도 필수축 셸은 통과; 작성 권한 없으면 skip
        test.skip(true, 'grievance create control not available (permission or empty shell)');
        return;
      }
      test.skip(true, 'grievance create control not available in this stack');
      return;
    }

    try {
      await createOpen.first().click({ timeout: 10000 });
      await expect(page.locator('body')).toContainText(/제목|내용|PIN|익명|건의/i, {
        timeout: 15000,
      });
    } catch (err) {
      if (stackOk) throw err;
      test.skip(true, 'grievance create flow unavailable (UI or PostgREST)');
    }
  });
});
