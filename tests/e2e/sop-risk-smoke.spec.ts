/** R3 제품 성숙도: SOP·위험성평가 초안 UI 스모크. 로컬 스택 healthy 시만 초안 생성까지 수행. */
// npm run test:e2e:maturity-smoke
//
// 시범 운영(MBO·조직 관리·노경 건의함만)에서는 SOP 앱이 범위 밖이라 /workspace/sop-risk가 렌더되지 않는다
// (그 동작은 pilot-scope-smoke.spec.ts가 검증). 이 스펙은 SOP를 재활성화한 범위에서만 의미가 있으므로,
// 재활성화 회귀를 잡기 위해 CI가 `VITE_ENABLED_COMPANY_APPS=all`로 별도 스텝에서 실행한다:
//   VITE_ENABLED_COMPANY_APPS=all npm run test:e2e:maturity-smoke
import { test, expect } from '@playwright/test';
import { loginAsOwner } from './helpers';

const scopeEnv = (process.env.VITE_ENABLED_COMPANY_APPS || '').trim().toLowerCase();
const sopInScope =
  scopeEnv === 'all' || scopeEnv === '*' || scopeEnv.split(/[\s,]+/).includes('sop_risk');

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

test.describe('sop-risk-smoke', () => {
  test.skip(
    !sopInScope,
    'SOP 앱은 시범 운영 범위 밖 — VITE_ENABLED_COMPANY_APPS=all(또는 sop_risk 포함)로 띄운 환경에서만 실행',
  );

  test('owner opens matrix and creates a draft SOP document', async ({ page }) => {
    const stackOk = await isLocalStackHealthy();

    await loginAsOwner(page);
    await page.goto('/workspace/sop-risk');
    await expect(page).toHaveURL(/\/workspace\/sop-risk/);
    await expect(page.getByTestId('desktop-sop-risk-matrix')).toBeVisible({ timeout: 45000 });
    await expect(page.locator('body')).toContainText(/작업표준|위험성평가|검토|SOP/i, {
      timeout: 45000,
    });

    const createOpen = page.getByTestId('sop-risk-create-open');
    const createCount = await createOpen.count();
    if (!createCount) {
      if (stackOk) {
        throw new Error('Postgres+PostgREST healthy but SOP create control missing (safety:manage?)');
      }
      test.skip(true, 'SOP create control not available in this stack');
      return;
    }

    const processName = `e2e-sop-${Date.now()}`;
    try {
      await createOpen.first().click({ timeout: 10000 });
      await expect(page.getByTestId('sop-risk-create-dialog')).toBeVisible({ timeout: 10000 });
      await page.getByTestId('sop-risk-create-process-name').fill(processName);
      await page.getByTestId('sop-risk-create-submit').click();
      // 문서 셀렉트 option 또는 목록 버튼에 공정명이 붙는다
      await expect(
        page
          .locator(`option:has-text("${processName}"), button:has-text("${processName}")`)
          .first(),
      ).toBeAttached({ timeout: 20000 });
    } catch (err) {
      if (stackOk) throw err;
      test.skip(true, 'SOP create flow unavailable (UI or PostgREST)');
    }
  });
});
