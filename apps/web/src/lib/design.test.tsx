import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DesignScope, useNewDesign } from './design';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

function Probe() {
  const { isNew, isLoading } = useNewDesign();
  return <p>{isLoading ? 'loading' : isNew ? 'new' : 'current'}</p>;
}

function renderScope() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <DesignScope>
        <Probe />
      </DesignScope>
    </QueryClientProvider>,
  );
}

const design = () => document.documentElement.dataset.design;

describe('DesignScope', () => {
  it('marks the page while the new design is on, and cleans up when it leaves', async () => {
    server.use(http.get('/api/config', () => HttpResponse.json({ newDesign: true })));
    const { unmount } = renderScope();
    expect(await screen.findByText('new')).toBeTruthy();
    await waitFor(() => expect(design()).toBe('new'));
    unmount();
    expect(design()).toBeUndefined();
  });

  it('leaves the page alone when the setting is off', async () => {
    server.use(http.get('/api/config', () => HttpResponse.json({ newDesign: false })));
    renderScope();
    expect(await screen.findByText('current')).toBeTruthy();
    expect(design()).toBeUndefined();
  });

  it('falls back to the current design when the answer fails', async () => {
    server.use(http.get('/api/config', () => new HttpResponse(null, { status: 500 })));
    renderScope();
    expect(await screen.findByText('current')).toBeTruthy();
    expect(design()).toBeUndefined();
  });
});
