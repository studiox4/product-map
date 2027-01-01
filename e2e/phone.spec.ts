import { test, expect, type Page } from '@playwright/test';

// Nothing on these pages may push past the right edge of a phone. Each runs in
// today's look and in the new one, which is turned on for the page the same way
// as in new-design.spec.ts.

const PAGES = {
  'the idea inbox': '/app/inbox',
  'template settings': '/app/settings/templates',
  'workspace settings': '/app/settings/workspace',
  'project settings': '/app/settings/project',
  'profile settings': '/app/settings/profile',
  'notification settings': '/app/settings/notifications',
  'user settings': '/app/settings/users',
};

/** What sticks out on the right, so a failure names the culprit. */
async function stickingOut(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const edge = document.documentElement.clientWidth;
    const clipped = (el: Element | null): boolean =>
      el !== null &&
      el !== document.documentElement &&
      el !== document.body &&
      (getComputedStyle(el).overflowX !== 'visible' || clipped(el.parentElement));
    const out = [...document.body.querySelectorAll('*')]
      .filter((el) => el.getBoundingClientRect().right > edge + 0.5 && !clipped(el.parentElement))
      .map((el) => {
        const text = (el.textContent ?? '').trim().slice(0, 40);
        return `${el.tagName.toLowerCase()} "${text}" ends at ${Math.round(el.getBoundingClientRect().right)} of ${edge}`;
      });
    const extra = document.documentElement.scrollWidth - edge;
    return extra > 0 ? [`page is ${extra}px too wide`, ...out] : [];
  });
}

for (const look of ['today', 'new'] as const) {
  for (const width of [390, 360]) {
    for (const [name, path] of Object.entries(PAGES)) {
      test(`${name} fits a ${width}px phone in the ${look} look`, async ({ page }) => {
        if (look === 'new') {
          await page.route('**/api/config', (route) => route.fulfill({ json: { newDesign: true } }));
        }
        await page.setViewportSize({ width, height: 844 });
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        expect(await stickingOut(page)).toEqual([]);
      });
    }
  }
}
