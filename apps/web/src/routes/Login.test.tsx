import { afterAll, afterEach, beforeAll, describe, it, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { QuickLoginUser } from '@productmap/shared';
import Login, { safeNext } from './Login';

describe('safeNext (open-redirect guard)', () => {
  it('passes through a same-origin path', () => {
    expect(safeNext('/invite/tok1')).toBe('/invite/tok1');
    expect(safeNext('/board')).toBe('/board');
  });

  it('falls back to / for null/empty', () => {
    expect(safeNext(null)).toBe('/app');
    expect(safeNext('')).toBe('/app');
  });

  it('rejects protocol-relative and absolute URLs (no open redirect)', () => {
    expect(safeNext('//evil.com')).toBe('/app');
    expect(safeNext('https://evil.com')).toBe('/app');
    expect(safeNext('http://evil.com/path')).toBe('/app');
    expect(safeNext('evil.com')).toBe('/app');
  });

  it('rejects a backslash second char (browser may normalize \\ to /)', () => {
    expect(safeNext('/\\evil.com')).toBe('/app');
  });

  it('passes through the bare root path', () => {
    expect(safeNext('/')).toBe('/');
  });
});

describe('quick login', () => {
  const people: QuickLoginUser[] = [
    { id: 'u1', name: 'Ada', color: '#2b557e', role: 'admin', projects: [{ name: 'Apollo', role: 'owner' }] },
    { id: 'u2', name: 'Vik', color: '#3c6b46', role: 'member', projects: [] },
  ];
  let picked: unknown = null;
  const server = setupServer(
    http.get('/api/auth/quick-login', () => HttpResponse.json(people)),
    http.post('/api/auth/quick-login', async ({ request }) => {
      picked = await request.json();
      return HttpResponse.json(people[1]);
    }),
  );
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => { server.resetHandlers(); cleanup(); picked = null; });
  afterAll(() => server.close());

  function renderLogin() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/login?next=/app/board']}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/app/board" element={<div>Board route</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    return qc;
  }

  it('lists each user with what they can access', async () => {
    renderLogin();
    expect(await screen.findByRole('heading', { name: 'Quick login' })).toBeDefined();
    expect(screen.getByText('Admin · Apollo (owner)')).toBeDefined();
    expect(screen.getByText('Member · no projects')).toBeDefined();
  });

  it('signs in as the picked user and goes to the next page', async () => {
    renderLogin();
    await userEvent.click(await screen.findByRole('button', { name: /Vik/ }));
    expect(await screen.findByText('Board route')).toBeDefined();
    expect(picked).toEqual({ userId: 'u2' });
  });

  it('shows only the normal form when the API has it off', async () => {
    server.use(http.get('/api/auth/quick-login', () => HttpResponse.json({ error: 'not_found' }, { status: 404 })));
    const qc = renderLogin();
    await expect.poll(() => qc.getQueryState(['quick-login'])?.status).toBe('error');
    expect(screen.queryByRole('heading', { name: 'Quick login' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDefined();
  });

  it('says so when the pick fails', async () => {
    server.use(http.post('/api/auth/quick-login', () => HttpResponse.json({ error: 'invalid_credentials' }, { status: 401 })));
    renderLogin();
    await userEvent.click(await screen.findByRole('button', { name: /Vik/ }));
    expect(await screen.findByText(/Couldn't sign in as that user/)).toBeDefined();
  });
});
