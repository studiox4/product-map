import { test, expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { getFeatureByTitle, getProjectId, resetDb } from './helpers';

// A viewer can read a project and change nothing in it. These specs sign in as
// a real one, so what the pages offer is checked against the real server.
// Signing in needs QUICK_LOGIN=1, which playwright.config.ts sets.

const PERSON = 'Priya Shah';
const baseURL = 'http://localhost:5173';

let page: Page;
/** Requests the server refused while the viewer looked around. */
let refused: string[] = [];

async function signInAs(browser: Browser, role: 'editor' | 'viewer') {
  const admin = await browser.newContext({ baseURL, storageState: 'e2e/.auth/admin.json' });
  const people = (await (await admin.request.get('/api/users')).json()) as {
    id: string;
    name: string;
  }[];
  const userId = people.find((p) => p.name === PERSON)!.id;
  const pid = await getProjectId(admin.request);
  const change = await admin.request.patch(`/api/projects/${pid}/members/${userId}`, {
    data: { role },
  });
  expect(change.ok()).toBe(true);
  await admin.close();

  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const signIn = await context.request.post('/api/auth/quick-login', { data: { userId } });
  expect(signIn.ok()).toBe(true);
  return context.newPage();
}

/** Keep a picture in the report, so a person can look at the page. */
async function picture(info: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

test.describe('as a viewer', () => {
  test.beforeAll(async ({ browser }) => {
    resetDb();
    page = await signInAs(browser, 'viewer');
    page.on('response', (res) => {
      if (res.status() === 403) refused.push(`${res.request().method()} ${res.url()}`);
    });
  });
  test.beforeEach(() => {
    refused = [];
  });
  test.afterEach(() => {
    expect(refused).toEqual([]);
  });
  test.afterAll(async ({ browser }) => {
    await page.context().close();
    // Later specs expect the seeded roles.
    await (await signInAs(browser, 'editor')).context().close();
  });

  test('the board and a feature read as plain pages', async ({}, info) => {
    const feature = await getFeatureByTitle(page.request, 'Rich markdown editor');

    await page.goto('/app/board');
    await expect(page.getByTestId('column-now')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Votes' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Boost' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /add feature/i })).toHaveCount(0);
    await picture(info, 'board');

    await page.goto(`/app/features/${feature.id}`);
    await expect(page.getByLabel('Feature title')).toHaveValue(feature.title);
    for (const name of ['Edit', 'Boost', 'Reply', 'Resolve', 'New doc', 'Add evidence']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await picture(info, 'feature');
  });

  test('the roadmap opens details, and nothing moves', async ({}, info) => {
    const feature = await getFeatureByTitle(page.request, 'Rich markdown editor');
    await page.goto('/app/roadmap');
    const bar = page.getByTestId(`gantt-bar-${feature.id}`);
    await expect(bar).toBeVisible();
    await expect(page.getByTestId(`gantt-resize-${feature.id}`)).toHaveCount(0);
    await expect(page.getByTestId('plan-new')).toHaveCount(0);
    await picture(info, 'roadmap');

    const box = (await bar.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, y, { steps: 8 });
    await page.mouse.up();
    const after = await getFeatureByTitle(page.request, 'Rich markdown editor');
    expect(after.startDate).toBe(feature.startDate);

    await page.goto('/app/roadmap');
    await bar.click();
    const panel = page.getByRole('dialog');
    await expect(panel.getByLabel('Title', { exact: true })).toHaveValue(feature.title);
    await expect(panel.getByRole('combobox', { name: 'Status' })).toBeDisabled();
  });

  test('a doc can be read, not typed in', async ({}, info) => {
    const feature = await getFeatureByTitle(page.request, 'Rich markdown editor');
    await page.goto(`/app/docs/${feature.documents[0].id}`);
    const body = page.getByLabel('Document body');
    await expect(body).toBeVisible();
    await expect(body).toHaveAttribute('contenteditable', 'false');
    const before = await body.innerText();
    await body.click();
    await page.keyboard.type('a viewer was here');
    expect(await body.innerText()).toBe(before);
    await expect(page.getByRole('combobox', { name: 'Document status' })).toBeDisabled();
    await picture(info, 'doc');
  });

  test('ideas, releases and outcomes offer nothing to change', async ({}, info) => {
    await page.goto('/app/inbox');
    await expect(page.getByRole('region', { name: 'Idea detail' })).toBeVisible();
    for (const name of [/new idea/i, 'Boost', /write the pitch/i, /promote to feature/i]) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    await picture(info, 'inbox');

    await page.goto('/app/releases');
    await expect(page.getByRole('heading', { level: 1, name: 'Releases' })).toBeVisible();
    await page.locator('main a[href^="/app/releases/"]').first().click();
    await expect(page.getByRole('heading', { level: 2, name: 'Features' })).toBeVisible();
    await expect(page.locator('main').getByRole('button')).toHaveCount(0);
    await picture(info, 'release');

    await page.goto('/app/outcomes');
    await expect(page.locator('article').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /objective/i })).toHaveCount(0);
  });

  test('settings show what others set, and templates open to read', async ({}, info) => {
    await page.goto('/app/settings/workspace');
    await expect(page.getByText('Product name', { exact: true })).toBeVisible();
    await expect(page.locator('main').getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Export workspace' })).toBeVisible();
    for (const name of [/save/i, /create share link/i, /create intake link/i, /reset demo data/i]) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    await picture(info, 'workspace');

    await page.goto('/app/settings/templates');
    const prd = page.locator('section[aria-label="prd templates"]');
    await expect(prd).toBeVisible();
    await expect(page.getByRole('button', { name: /^Actions for/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'New template' })).toHaveCount(0);
    await picture(info, 'templates');
    await prd.getByTestId('template-row').getByRole('button').first().click();
    await expect(page.getByLabel('Name', { exact: true })).toHaveAttribute('readonly', '');
    await expect(page.getByLabel('Document body')).toHaveAttribute('contenteditable', 'false');
  });

  test('a new project is not on offer', async () => {
    await page.goto('/app?new=1');
    await page.getByRole('button', { name: /switch project/i }).first().click();
    await expect(page.getByRole('menuitem').first()).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'New project…' })).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('the command palette finds things and changes none', async () => {
    await page.goto('/app/board');
    await expect(page.getByTestId('column-now')).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByPlaceholder(/type a command or search/i).fill('new');
    await expect(page.getByText(/^New feature in/)).toHaveCount(0);
    await expect(page.getByText(/^New idea/)).toHaveCount(0);
    await page.keyboard.press('Escape');
  });
});

test('the server refuses a viewer who tries to change a template or start a project', async ({ browser }) => {
  const viewer = await signInAs(browser, 'viewer');
  const list = await viewer.request.get('/api/templates');
  expect(list.ok()).toBe(true);
  const [template] = (await list.json()) as { id: string; name: string }[];
  const rename = await viewer.request.patch(`/api/templates/${template.id}`, {
    data: { name: 'Changed by a viewer' },
  });
  expect(rename.status()).toBe(403);
  // Owning a project would let them change the templates after all.
  const start = await viewer.request.post('/api/projects', { data: { name: 'A viewer was here' } });
  expect(start.status()).toBe(403);
  await viewer.context().close();

  const editor = await signInAs(browser, 'editor');
  const same = await editor.request.patch(`/api/templates/${template.id}`, {
    data: { name: template.name },
  });
  expect(same.ok()).toBe(true);
  await editor.context().close();
});
