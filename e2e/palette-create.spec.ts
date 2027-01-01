import { test, expect } from '@playwright/test';
import { getFeatures, getProjectId } from './helpers';

// Enter in the title box has its own handler. Enter anywhere else in the
// palette, and a click, go through the palette library.
for (const [how, selector] of [
  ['Enter in the title box', '[cmdk-input]'],
  ['Enter elsewhere in the palette', '[cmdk-list]'],
  ['clicks on Create', '[cmdk-item]'],
]) {
  test(`one title makes one feature, with repeated ${how}`, async ({ page, request }) => {
    const title = `Only once ${Date.now()}`;
    await page.goto('/app');
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByPlaceholder(/type a command or search/i).fill('new feature in later');
    await page.getByText(/New feature in Later…/).click();
    await page.getByPlaceholder(/created in Later/i).fill(title);
    await expect(page.locator('[cmdk-item][aria-selected="true"]')).toContainText(title);

    // Ten presses, 30ms apart, like a held key. They span the request, and the
    // moment after it while the palette fades out.
    await page.evaluate(async (target) => {
      for (let i = 0; i < 10; i++) {
        const el = document.querySelector<HTMLElement>(target);
        if (target === '[cmdk-item]') el?.click();
        else {
          el?.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat: i > 0 }),
          );
        }
        await new Promise((r) => setTimeout(r, 30));
      }
    }, selector);
    await expect(page.getByRole('textbox', { name: 'Feature title' })).toHaveValue(title);
    await page.waitForLoadState('networkidle');

    const made = (await getFeatures(request)).filter((f) => f.title === title);
    const pid = await getProjectId(request);
    for (const f of made) await request.post(`/api/projects/${pid}/features/${f.id}/archive`);
    expect(made).toHaveLength(1);
  });
}
