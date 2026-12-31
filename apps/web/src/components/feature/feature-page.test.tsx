import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, screen, within, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PointerEventsCheckLevel } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { ActivityItem, DocumentListItem, FeatureWithDocs, User } from '@productmap/shared';
import FeaturePage from '@/routes/FeaturePage';
import { ProjectProvider } from '@/lib/project';

// jsdom polyfills for Radix
beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn();
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
  if (!('ResizeObserver' in window)) {
    // @ts-expect-error test polyfill
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

const now = '2026-06-09T00:00:00.000Z';

const corban: User = { id: 'u1', name: 'Corban', color: '#2b557e', role: 'member', createdAt: now };
const ada: User = { id: 'u2', name: 'Ada', color: '#3c6b46', role: 'member', createdAt: now };

const feature: FeatureWithDocs = {
  id: 'f1',
  projectId: 'p1',
  score: 0,
  boosts: 0,
  cools: 0,
  myVote: 0 as const,
  title: 'Rich markdown editor',
  horizon: 'now',
  status: 'in_progress',
  startDate: '2026-06-01',
  endDate: '2026-06-20',
  sortOrder: 0,
  descriptionMd: '## Goals\n\nShip a great editor.',
  size: null,
  riskMd: '',
  objectiveId: null,
  releaseId: null,
  createdBy: 'u1',
  updatedBy: 'u1',
  createdAt: now,
  updatedAt: now,
  documents: [
    {
      id: 'd1',
      featureId: 'f1',
      type: 'prd',
      title: 'Editor PRD',
      status: 'draft',
      createdBy: 'u1',
      updatedBy: 'u1',
      createdAt: now,
      updatedAt: now,
    },
  ],
};

const allDocs: DocumentListItem[] = [
  { ...feature.documents[0], featureTitle: feature.title, featureHorizon: 'now', wordCount: 42 },
];

const activity: ActivityItem[] = [
  {
    id: 'a2',
    featureId: 'f1',
    actorId: 'u2',
    actorName: 'Ada',
    actorColor: '#3c6b46',
    kind: 'status_changed',
    payload: { from: 'planned', to: 'in_progress' },
    createdAt: now,
  },
  {
    id: 'a1',
    featureId: 'f1',
    actorId: 'u1',
    actorName: 'Corban',
    actorColor: '#2b557e',
    kind: 'feature_created',
    payload: { to: 'Rich markdown editor' },
    createdAt: now,
  },
];

const TEST_PROJECT_ID = 'p1';

const server = setupServer(
  http.get('/api/projects', () =>
    HttpResponse.json([{ id: TEST_PROJECT_ID, name: 'Test Project', vision: '', aboutMd: '', role: 'owner' }]),
  ),
  http.get(`/api/projects/${TEST_PROJECT_ID}/objectives`, () => HttpResponse.json([])),
  http.get('/api/users', () => HttpResponse.json([corban, ada])),
  http.get(`/api/projects/${TEST_PROJECT_ID}/features/f1`, () => HttpResponse.json(feature)),
  http.get(`/api/projects/${TEST_PROJECT_ID}/features/f1/activity`, () => HttpResponse.json(activity)),
  http.get(`/api/projects/${TEST_PROJECT_ID}/features/f1/collaborators`, () => HttpResponse.json([corban, ada])),
  http.get(`/api/projects/${TEST_PROJECT_ID}/documents`, () => HttpResponse.json(allDocs)),
  http.get(`/api/projects/${TEST_PROJECT_ID}/comments`, () => HttpResponse.json([])),
  // Dream tier (D2/D3/D4) feature-page sections
  http.get(`/api/projects/${TEST_PROJECT_ID}/features/f1/evidence`, () => HttpResponse.json([])),
  http.get(`/api/projects/${TEST_PROJECT_ID}/decisions`, () => HttpResponse.json([])),
  http.get(`/api/projects/${TEST_PROJECT_ID}/features/f1/dependencies`, () =>
    HttpResponse.json({ blockers: [], blocked: [] }),
  ),
  http.get(`/api/projects/${TEST_PROJECT_ID}/features`, () => HttpResponse.json([feature])),
  http.get(`/api/projects/${TEST_PROJECT_ID}/releases`, () => HttpResponse.json([])),
  http.patch(`/api/projects/${TEST_PROJECT_ID}/features/f1`, async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({ ...feature, ...body, documents: undefined });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

const user = () => userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ProjectProvider>
        <MemoryRouter initialEntries={['/app/features/f1']}>
          <Routes>
            <Route path="/app/features/:id" element={<FeaturePage />} />
            <Route path="/app/board" element={<div>board page</div>} />
            <Route path="/app/docs/:id" element={<div>doc page</div>} />
          </Routes>
        </MemoryRouter>
      </ProjectProvider>
    </QueryClientProvider>,
  );
}

describe('FeaturePage', () => {
  it('renders breadcrumb, title and rendered markdown description', async () => {
    renderPage();
    expect(await screen.findByTestId('feature-skeleton')).toBeTruthy();
    expect(await screen.findByDisplayValue('Rich markdown editor')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Board' })).toBeTruthy();
    // markdown rendered to a real heading inside the description card
    const description = screen.getByRole('region', { name: 'Description' });
    expect(within(description).getByRole('heading', { name: 'Goals' })).toBeTruthy();
    expect(within(description).getByText('Ship a great editor.')).toBeTruthy();
  });

  it('docs grid shows type/status, word count and a dashed New doc card', async () => {
    renderPage();
    const docs = await screen.findByRole('region', { name: 'Docs' });
    expect(within(docs).getByText('Editor PRD')).toBeTruthy();
    expect(within(docs).getByText('PRD')).toBeTruthy();
    expect(within(docs).getByText('Draft')).toBeTruthy();
    expect(await within(docs).findByText('42 words')).toBeTruthy();
    // dashed + New doc card opens the dialog
    await user().click(within(docs).getByRole('button', { name: /new doc/i }));
    expect(await screen.findByRole('dialog', { name: /new doc/i })).toBeTruthy();
  });

  it('doc card click navigates to the editor route', async () => {
    renderPage();
    const docs = await screen.findByRole('region', { name: 'Docs' });
    await user().click(within(docs).getByRole('button', { name: /editor prd/i }));
    expect(await screen.findByText('doc page')).toBeTruthy();
  });

  it('activity feed lists actor + humanized verb, newest first', async () => {
    renderPage();
    const feed = await screen.findByRole('region', { name: 'Activity' });
    const items = await within(feed).findAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('Ada');
    expect(items[0].textContent).toContain('changed status to In progress');
    expect(items[1].textContent).toContain('Corban');
    expect(items[1].textContent).toContain('created this feature');
    // relative time present
    expect(items[0].textContent).toMatch(/ago/);
  });

  it('people rail shows creator and collaborators with remove control', async () => {
    renderPage();
    const people = await screen.findByRole('region', { name: 'People' });
    expect(await within(people).findByText('Corban')).toBeTruthy();
    expect(within(people).getByText('Creator')).toBeTruthy();
    expect(await within(people).findByText('Ada')).toBeTruthy();
    expect(within(people).getByRole('button', { name: 'Remove Ada' })).toBeTruthy();
  });

  it('removing a collaborator PUTs the reduced set', async () => {
    let putBody: unknown = null;
    server.use(
      http.put(`/api/projects/${TEST_PROJECT_ID}/features/f1/collaborators`, async ({ request }) => {
        putBody = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();
    const people = await screen.findByRole('region', { name: 'People' });
    await within(people).findByText('Ada');
    await user().click(within(people).getByRole('button', { name: 'Remove Ada' }));
    await waitFor(() => expect(putBody).not.toBeNull());
    expect(putBody).toEqual({ userIds: ['u1'] });
  });

  it('editing the description PATCHes descriptionMd', async () => {
    let patched: Record<string, unknown> | null = null;
    server.use(
      http.patch(`/api/projects/${TEST_PROJECT_ID}/features/f1`, async ({ request }) => {
        patched = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...feature, ...patched });
      }),
    );
    renderPage();
    const description = await screen.findByRole('region', { name: 'Description' });
    await user().click(within(description).getByRole('button', { name: 'Edit' }));
    const textarea = screen.getByLabelText('Feature description');
    await user().clear(textarea);
    await user().type(textarea, 'New plan');
    await user().tab(); // blur saves
    await waitFor(() => expect(patched).not.toBeNull());
    expect(patched).toMatchObject({ descriptionMd: 'New plan' });
  });

  it('archive requires confirmation, then navigates to the board', async () => {
    let archived = false;
    server.use(
      http.post(`/api/projects/${TEST_PROJECT_ID}/features/f1/archive`, () => {
        archived = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();
    await screen.findByDisplayValue('Rich markdown editor');
    await user().click(screen.getByRole('button', { name: 'Archive feature' }));
    const dialog = await screen.findByRole('dialog', { name: /archive feature/i });
    await user().click(within(dialog).getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(archived).toBe(true));
    expect(await screen.findByText('board page')).toBeTruthy();
  });

  it('role-aware: viewer cannot mutate — delete hidden, title/status read-only', async () => {
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json([
          { id: TEST_PROJECT_ID, name: 'Test Project', vision: '', aboutMd: '', role: 'viewer' },
        ]),
      ),
    );
    renderPage();
    const title = (await screen.findByLabelText('Feature title')) as HTMLInputElement;
    // Content stays visible but read-only / disabled.
    expect(title.readOnly).toBe(true);
    expect((screen.getByRole('combobox', { name: 'Status' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('combobox', { name: 'Horizon' }) as HTMLButtonElement).disabled).toBe(true);
    // Pure actions are hidden.
    expect(screen.queryByRole('button', { name: 'Archive feature' })).toBeNull();
    expect(screen.queryByRole('button', { name: /add evidence/i })).toBeNull();
    // Dependencies rail's edit trigger is gated too.
    const depRail = screen.getByRole('region', { name: 'Dependencies' });
    expect(within(depRail).queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('role-aware: every other section on the page is read-only for a viewer', async () => {
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json([
          { id: TEST_PROJECT_ID, name: 'Test Project', vision: '', aboutMd: '', role: 'viewer' },
        ]),
      ),
      http.get(`/api/projects/${TEST_PROJECT_ID}/features/f1/evidence`, () =>
        HttpResponse.json([
          {
            id: 'e1',
            featureId: 'f1',
            kind: 'quote',
            title: 'They asked twice',
            bodyMd: '',
            sourceUrl: null,
            weight: 1,
            createdBy: null,
            createdAt: now,
          },
        ]),
      ),
    );
    renderPage();

    const description = await screen.findByRole('region', { name: 'Description' });
    expect(within(description).getByText('Ship a great editor.')).toBeTruthy();
    expect(within(description).queryByRole('button')).toBeNull();

    const evidence = screen.getByRole('region', { name: 'Evidence' });
    expect(await within(evidence).findByText('They asked twice')).toBeTruthy();
    expect(within(evidence).queryByRole('button')).toBeNull();

    const docs = screen.getByRole('region', { name: 'Docs' });
    expect(within(docs).getByRole('button', { name: /editor prd/i })).toBeTruthy();
    expect(within(docs).queryByRole('button', { name: /new doc/i })).toBeNull();

    const people = screen.getByRole('region', { name: 'People' });
    expect(await within(people).findByText('Ada')).toBeTruthy();
    expect(within(people).queryByRole('button')).toBeNull();

    const size = screen.getByRole('region', { name: 'Size and risk' });
    expect(within(size).queryByRole('button')).toBeNull();
    expect(within(size).queryByRole('textbox')).toBeNull();

    const planning = screen.getByRole('region', { name: 'Planning' });
    for (const select of within(planning).getAllByRole('combobox')) {
      expect((select as HTMLButtonElement).disabled).toBe(true);
    }

    const comments = screen.getByRole('region', { name: 'Comments' });
    expect(await within(comments).findByText('No comments yet.')).toBeTruthy();
    expect(within(comments).queryByRole('textbox')).toBeNull();

    const votes = screen.getByRole('group', { name: 'Votes' });
    expect(within(votes).queryByRole('button')).toBeNull();
  });

  it('role-aware: editor keeps mutate affordances — delete present, title editable', async () => {
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json([
          { id: TEST_PROJECT_ID, name: 'Test Project', vision: '', aboutMd: '', role: 'editor' },
        ]),
      ),
    );
    renderPage();
    const title = (await screen.findByLabelText('Feature title')) as HTMLInputElement;
    expect(title.readOnly).toBe(false);
    expect(screen.getByRole('button', { name: 'Archive feature' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /add evidence/i })).toBeTruthy();
  });
});
