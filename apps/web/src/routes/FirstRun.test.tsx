import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import FirstRun from './FirstRun';
import { AuthProvider } from '@/lib/auth';
import { ActiveProjectProvider } from '@/lib/project';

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

let lastPostBody: unknown = null;
let meRole: 'admin' | 'member' = 'admin';
let archived: unknown[] = [];

const server = setupServer(
  http.get('/api/auth/me', () =>
    HttpResponse.json({ id: 'u1', name: 'Priya', email: 'p@example.com', color: '#b4552d', role: meRole }),
  ),
  http.get('/api/projects', ({ request }) =>
    HttpResponse.json(new URL(request.url).searchParams.has('archived') ? archived : []),
  ),
  http.post('/api/projects', async ({ request }) => {
    lastPostBody = await request.json();
    return HttpResponse.json({ id: 'p9', name: 'My App', role: 'owner' });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  localStorage.clear();
  lastPostBody = null;
  meRole = 'admin';
  archived = [];
});
afterAll(() => server.close());

function renderRoute(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <MemoryRouter>
          <ActiveProjectProvider>{ui}</ActiveProjectProvider>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('FirstRun', () => {
  it('creates a project with the typed name', async () => {
    renderRoute(<FirstRun />);
    await userEvent.type(await screen.findByLabelText(/project name/i), 'My App');
    await userEvent.click(screen.getByRole('button', { name: /create project/i }));
    await waitFor(() => expect(lastPostBody).toEqual({ name: 'My App' }));
  });

  it('tells someone who cannot start a project who can add them', async () => {
    meRole = 'member';
    renderRoute(<FirstRun />);
    expect(await screen.findByText(/ask an admin or a project owner to add you/i)).toBeTruthy();
    expect(screen.queryByLabelText(/project name/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('still offers the form to someone whose only project is archived', async () => {
    meRole = 'member';
    archived = [{ id: 'p0', name: 'Old', vision: '', aboutMd: '', role: 'owner' }];
    renderRoute(<FirstRun />);
    expect(await screen.findByLabelText(/project name/i)).toBeTruthy();
  });
});
