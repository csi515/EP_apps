import { test, expect } from '@playwright/test';
import { loginAsAdmin, loginAsOwner } from './helpers';

test.describe('auth-login', () => {
  test('admin can sign in and leave login page', async ({ page }) => {
    await loginAsAdmin(page);
    await expect(page.getByTestId('login-container')).toHaveCount(0);
  });

  test('owner can sign in and leave login page', async ({ page }) => {
    await loginAsOwner(page);
    await expect(page.getByTestId('login-container')).toHaveCount(0);
  });
});
