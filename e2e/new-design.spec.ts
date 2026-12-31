import { test, expect, type Page, type TestInfo } from '@playwright/test';

// The API runs with NEW_DESIGN off, as every install does by default. These
// specs turn it on for one page by answering GET /api/config themselves.
async function newDesign(page: Page) {
  await page.route('**/api/config', (route) => route.fulfill({ json: { newDesign: true } }));
}

/** Keep a picture in the report, so a person can look at the pixels. */
async function picture(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('the new design is off by default', async ({ page }) => {
  const res = await page.request.get('/api/config');
  // A dev server you already had running may have the setting on; CI always starts its own.
  test.skip(!process.env.CI && (await res.json()).newDesign, 'running API has NEW_DESIGN on');
  await page.goto('/app');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-design', 'new');
  await expect(page.getByRole('complementary')).toHaveCount(0);
});

for (const width of [1440, 1024, 1000, 800]) {
  test(`side bar holds every section and settings at ${width}px`, async ({ page }, info) => {
    await newDesign(page);
    await page.setViewportSize({ width, height: 860 });
    await page.goto('/app');
    const nav = page.getByRole('navigation', { name: 'Main', exact: true });
    for (const name of ['Today', 'Roadmap', 'Inbox', 'Results', 'Docs']) {
      await expect(nav.getByRole('link', { name })).toBeInViewport();
    }
    await expect(
      page.getByRole('complementary').getByRole('link', { name: 'Settings' }),
    ).toBeInViewport({ ratio: 1 });
    await expectNoSidewaysScroll(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    await picture(page, info, `today-${width}`);
  });
}

test("today's pages open inside the new frame", async ({ page }, info) => {
  await newDesign(page);
  await page.goto('/app');
  const nav = page.getByRole('navigation', { name: 'Main', exact: true });

  await nav.getByRole('link', { name: 'Roadmap' }).click();
  await expect(page.getByTestId('column-now')).toBeVisible();
  await picture(page, info, 'board');

  const views = page.getByRole('navigation', { name: 'Roadmap views' });
  await views.getByRole('link', { name: 'Dates' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Roadmap' })).toBeVisible();
  await expect(page.getByTestId('roadmap-skeleton')).toBeHidden();
  await picture(page, info, 'dates');
  await views.getByRole('link', { name: 'Releases' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Releases' })).toBeVisible();

  await nav.getByRole('link', { name: 'Results' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Outcomes' })).toBeVisible();
  await picture(page, info, 'results');
  await nav.getByRole('link', { name: 'Docs' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Docs' })).toBeVisible();
  await nav.getByRole('link', { name: 'Inbox' }).click();
  await expect(nav.getByRole('link', { name: 'Inbox' })).toHaveAttribute('aria-current', 'page');
  await picture(page, info, 'inbox');
});

test('the New menu opens the right form', async ({ page }, info) => {
  await newDesign(page);
  await page.goto('/app');
  const button = page.getByRole('complementary').getByRole('button', { name: 'New', exact: true });
  await button.click();
  await expect(page.getByRole('menuitem', { name: 'Goal' })).toBeVisible();
  await picture(page, info, 'new-menu');
  await page.getByRole('menuitem', { name: 'Goal' }).click();
  await expect(page.getByRole('dialog', { name: 'New objective' })).toBeVisible();
});

test('phone: bottom bar and More reach everything', async ({ page }, info) => {
  await newDesign(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  const bar = page.getByRole('navigation', { name: 'Main, phone' });
  await expect(bar.getByRole('link')).toHaveCount(4);
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await picture(page, info, 'phone-today');
  await bar.getByRole('button', { name: 'More' }).click();
  const more = page.getByRole('dialog', { name: 'More' });
  await expect(more.getByRole('button', { name: 'Sign out' })).toBeInViewport();
  await picture(page, info, 'phone-more');
  await more.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/app\/settings/);
  await expect(more).toBeHidden();
});

test('dark mode keeps the new colors', async ({ page }, info) => {
  await newDesign(page);
  await page.goto('/app/board');
  await page.getByRole('button', { name: 'Your menu' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(32, 34, 46)');
  await expect(page.getByTestId('column-now')).toBeVisible();
  await picture(page, info, 'board-dark');
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('sign-in paints one background from top to bottom', async ({ page }, info) => {
    await newDesign(page);
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('data-design', 'new');
    const [html, body] = await page.evaluate(() =>
      [document.documentElement, document.body].map((el) => getComputedStyle(el).backgroundColor),
    );
    expect(html).toBe(body);
    await picture(page, info, 'sign-in');
  });
});
