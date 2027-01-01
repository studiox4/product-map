import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import WorkspaceTab from './WorkspaceTab';
import { AuthProvider } from '@/lib/auth';
import { ProjectProvider } from '@/lib/project';

const TEST_PROJECT_ID = 'p1';

// Node's experimental webstorage shadows jsdom's localStorage in this env
// (methods are undefined) — install a working in-memory Storage.
class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}
Object.defineProperty(globalThis, 'localStorage', {
  value: new MemoryStorage(),
  configurable: true,
});

const product = {
  id: 'p1',
  name: 'ProductMap',
  vision: 'See the whole map.',
  aboutMd: '',
};

let productPatch: unknown = null;
let resetCalls = 0;

let meRole: 'admin' | 'member' = 'admin';

const server = setupServer(
  http.get('/api/auth/me', () =>
    HttpResponse.json({ id: 'u1', name: 'Ada', color: '#2b557e', role: meRole }),
  ),
  http.get('/api/projects', () =>
    HttpResponse.json([{ id: TEST_PROJECT_ID, name: 'Test Project', vision: '', aboutMd: '', role: 'owner' }]),
  ),
  http.get(`/api/projects/${TEST_PROJECT_ID}/overview`, () =>
    HttpResponse.json({ project: product, features: [], recentActivity: [] }),
  ),
  http.patch('/api/projects/:id', async ({ request, params }) => {
    productPatch = { id: params.id, body: await request.json() };
    const body = (productPatch as { body: Record<string, unknown> }).body;
    return HttpResponse.json({ ...product, ...body });
  }),
  http.post('/api/admin/reset-demo', () => {
    resetCalls += 1;
    return HttpResponse.json({ ok: true });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
  productPatch = null;
  resetCalls = 0;
  meRole = 'admin';
  localStorage.clear();
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
});
afterAll(() => server.close());

function renderTab() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ProjectProvider>
          <WorkspaceTab />
        </ProjectProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('WorkspaceTab', () => {
  it('shows the product name and vision and PATCHes changed fields on save', async () => {
    renderTab();
    const name = await screen.findByRole('textbox', { name: 'Product name' });
    const vision = screen.getByRole('textbox', { name: 'Vision' });
    expect((name as HTMLInputElement).value).toBe('ProductMap');
    expect((vision as HTMLInputElement).value).toBe('See the whole map.');

    // Save is disabled until something changes.
    expect(
      (screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    await userEvent.clear(vision);
    await userEvent.type(vision, 'Map everything.');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(productPatch).toEqual({ id: 'p1', body: { vision: 'Map everything.' } }),
    );
  });

  it('exposes the workspace export as a download link', async () => {
    renderTab();
    const link = await screen.findByRole('link', { name: /export workspace/i });
    expect(link.getAttribute('href')).toBe(`/api/projects/${TEST_PROJECT_ID}/export.zip`);
  });

  it('reset demo is confirm-gated and POSTs /api/admin/reset-demo', async () => {
    renderTab();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Reset demo data' }),
    );
    expect(resetCalls).toBe(0); // not yet — dialog first
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toMatch(/reset/i);
    await userEvent.click(screen.getByRole('button', { name: 'Yes, reset everything' }));
    await waitFor(() => expect(resetCalls).toBe(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cancelling the confirm dialog does not reset', async () => {
    renderTab();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Reset demo data' }),
    );
    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(resetCalls).toBe(0);
  });
});

describe('WorkspaceTab by role', () => {
  function asMember(role: 'owner' | 'editor' | 'viewer') {
    meRole = 'member';
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json([
          { id: TEST_PROJECT_ID, name: 'Test Project', vision: '', aboutMd: '', role },
        ]),
      ),
    );
  }

  it('an owner can change the name and vision, but not reset the install', async () => {
    asMember('owner');
    renderTab();
    expect(await screen.findByRole('textbox', { name: 'Product name' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Vision' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reset demo data' })).toBeNull();
  });

  it('an editor reads the name and vision as text, and can still make links', async () => {
    asMember('editor');
    renderTab();
    expect((await screen.findByText('Product name')).nextElementSibling?.textContent).toBe(
      'ProductMap',
    );
    expect(screen.getByText('Vision').nextElementSibling?.textContent).toBe('See the whole map.');
    expect(screen.queryByRole('textbox', { name: 'Product name' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Vision' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Create share link' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create intake link' })).toBeTruthy();
  });

  it('a viewer can export, and nothing else', async () => {
    asMember('viewer');
    renderTab();
    expect(await screen.findByRole('link', { name: /export workspace/i })).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
