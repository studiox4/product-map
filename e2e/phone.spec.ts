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

type Look = 'today' | 'new';

async function openOnPhone(page: Page, path: string, look: Look, width: number) {
  if (look === 'new') {
    await page.route('**/api/config', (route) => route.fulfill({ json: { newDesign: true } }));
  }
  await page.setViewportSize({ width, height: 844 });
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}

/** Rows of people whose name, email or role is cut off, or sits under a control. */
async function unreadablePeople(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const row of document.querySelectorAll('main li')) {
      const controls = [...row.querySelectorAll('button, select')].map((c) => c.getBoundingClientRect());
      for (const line of row.querySelectorAll('p')) {
        const range = document.createRange();
        range.selectNodeContents(line);
        const words = range.getBoundingClientRect();
        const box = line.getBoundingClientRect();
        if (words.width === 0 || words.right > box.right + 1) {
          out.push(`"${line.textContent}" needs ${Math.round(words.width)}px and has ${Math.round(box.width)}px`);
        } else if (
          controls.some(
            (c) =>
              c.left < words.right - 1 && c.right > words.left + 1 &&
              c.top < words.bottom - 1 && c.bottom > words.top + 1,
          )
        ) {
          out.push(`"${line.textContent}" is under a button`);
        }
      }
    }
    return out;
  });
}

for (const look of ['today', 'new'] as const) {
  for (const width of [375, 320]) {
    test(`you can tell who is who on a ${width}px phone in the ${look} look`, async ({ page }) => {
      await openOnPhone(page, '/app/settings/users', look, width);
      await expect(page.getByRole('button', { name: /^Reset password for/ }).first()).toBeVisible();
      expect(await unreadablePeople(page)).toEqual([]);

      await page.goto('/app/settings/project');
      await expect(page.getByRole('combobox', { name: /^Role for/ }).first()).toBeVisible();
      expect(await unreadablePeople(page)).toEqual([]);
    });
  }

  test(`a new temporary password fits a 320px phone in the ${look} look`, async ({ page }) => {
    await page.route('**/api/admin/users/*', (route) =>
      route.fulfill({ json: { tempPassword: 'WWWWWWWWWWWWWWWW' } }),
    );
    await openOnPhone(page, '/app/settings/users', look, 320);
    await page.getByRole('button', { name: /^Reset password for/ }).first().click();
    await expect(page.getByText('WWWWWWWWWWWWWWWW')).toBeVisible();
    expect(await stickingOut(page)).toEqual([]);
  });

  for (const width of [390, 360, 320]) {
    for (const [name, path] of Object.entries(PAGES)) {
      test(`${name} fits a ${width}px phone in the ${look} look`, async ({ page }) => {
        await openOnPhone(page, path, look, width);
        expect(await stickingOut(page)).toEqual([]);
      });
    }
  }
}

// AI adds one more button to today's top bar.
test('the top bar fits a small phone with AI on', async ({ page }) => {
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { enabled: true } }));
  for (const width of [390, 360, 320]) {
    await openOnPhone(page, '/app/inbox', 'today', width);
    await expect(page.getByRole('button', { name: 'Open copilot' })).toBeVisible();
    expect(await stickingOut(page)).toEqual([]);
  }
});
