import { test, expect } from '@playwright/test';

// The API webServer in playwright.config.ts runs with QUICK_LOGIN=1.
test.use({ storageState: { cookies: [], origins: [] } });

test('quick login signs in as the picked user without a password', async ({ page }) => {
  const list = await page.request.get('/api/auth/quick-login');
  // A dev server you already had running may not have the flag; CI always starts its own.
  test.skip(!process.env.CI && list.status() === 404, 'running API has QUICK_LOGIN off');

  await page.goto('/login');
  await page.getByRole('button', { name: /Priya Shah/ }).click();

  await expect(page).toHaveURL('/app', { timeout: 10_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  const me = await page.request.get('/api/auth/me');
  expect((await me.json()).name).toBe('Priya Shah');
});
