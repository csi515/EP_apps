import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './helpers';

// 시범 운영: 전자결재·재고는 플랫폼 기능 범위(VITE_ENABLED_PLATFORM_FEATURES) 밖이면 렌더되지 않는다
// (그 동작은 pilot-scope-smoke.spec.ts가 검증). 재활성화 회귀를 잡기 위해 CI가
// `VITE_ENABLED_PLATFORM_FEATURES=all`로 별도 스텝에서 실행한다.
const platformScopeEnv = (process.env.VITE_ENABLED_PLATFORM_FEATURES || '').trim().toLowerCase();
const featureInScope =
  platformScopeEnv === 'all' ||
  platformScopeEnv === '*' ||
  platformScopeEnv.split(/[\s,]+/).includes('e_approval');

test.describe('approval-smoke', () => {
  test.skip(
    !featureInScope,
    '시범 운영 범위 밖 — VITE_ENABLED_PLATFORM_FEATURES=all(또는 해당 기능 포함)로 띄운 환경에서만 실행',
  );

  test('admin reaches approvals workspace', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/workspace/approvals');
    await expect(page).toHaveURL(/\/workspace\/approvals/);
    // 결재 셸 또는 런처/본문이 렌더되면 통과 (빈 stub 금지)
    await expect(page.locator('body')).toContainText(/결재|승인|상신|Approval|draft|전자/i, {
      timeout: 45000,
    });
  });
});
