import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { appRoutes } from '@/lib/routes';

const state = vi.hoisted(() => ({ role: 'owner', ai: false }));

vi.mock('@/lib/project', () => ({
  useActiveProject: () => ({
    projects: [{ id: 'p1', slug: 'alpha', name: 'Alpha' }],
    projectId: 'p1',
    role: state.role,
  }),
  useCanEdit: () => state.role !== 'viewer',
}));
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ me: { id: 'u1', name: 'Priya Shah', color: '#2b557e', role: 'member' } }),
}));
vi.mock('@/lib/api', () => ({
  useAiStatus: () => ({ data: { enabled: state.ai } }),
  useLogout: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/lib/theme', () => ({
  getStoredTheme: () => 'system',
  setTheme: vi.fn(),
  onThemeChange: () => () => {},
  initSystemThemeListener: () => () => {},
}));
// Each of these has its own tests and fetches its own data.
vi.mock('@/components/ui/sonner', () => ({ Toaster: () => null }));
vi.mock('@/components/ProjectSwitcher', () => ({ default: () => null }));
vi.mock('@/components/notifications/NotificationBell', () => ({ NotificationBell: () => null }));
vi.mock('@/components/copilot/CopilotPanel', () => ({ default: () => null }));
vi.mock('@/components/command/ShortcutsOverlay', () => ({ default: () => null }));
vi.mock('@/components/command/useGlobalShortcuts', () => ({ useGlobalShortcuts: () => {} }));
vi.mock('@/components/command/recents', () => ({ useTrackRecents: () => {} }));
vi.mock('@/components/command/CommandPalette', () => ({
  default: ({ open, startPage }: { open: boolean; startPage: { kind: string } | null }) =>
    open ? <p>palette: {startPage?.kind ?? 'search'}</p> : null,
}));
vi.mock('@/components/outcomes/ObjectiveDialog', () => ({
  ObjectiveDialog: () => <p>goal dialog</p>,
}));
vi.mock('@/components/releases/NewReleaseDialog', () => ({
  NewReleaseDialog: () => <p>release dialog</p>,
}));

import { Frame } from './Frame';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Frame />}>
          <Route path="*" element={<p>page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const sideBar = () => screen.getByRole('complementary');
const mainNav = () => screen.getByRole('navigation', { name: 'Main' });

beforeEach(() => {
  state.role = 'owner';
  state.ai = false;
});
afterEach(cleanup);

describe('Frame', () => {
  it('links the five sections and marks the open one', () => {
    renderAt(appRoutes.release('r1'));
    const links = within(mainNav()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Today',
      'Roadmap',
      'Inbox',
      'Results',
      'Docs',
    ]);
    const current = links.filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual(['Roadmap']);
  });

  it('always offers settings, search and the page itself', async () => {
    renderAt(appRoutes.dashboard);
    expect(
      within(sideBar()).getByRole('link', { name: 'Settings' }).getAttribute('href'),
    ).toBe(appRoutes.settings);
    expect(screen.getByText('page')).toBeTruthy();
    await userEvent.click(within(sideBar()).getByRole('button', { name: 'Search' }));
    expect(screen.getByText('palette: search')).toBeTruthy();
  });

  it('keeps every roadmap page reachable from the tabs', () => {
    renderAt(appRoutes.board);
    const tabs = within(screen.getByRole('navigation', { name: 'Roadmap views' }));
    expect(tabs.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      appRoutes.board,
      appRoutes.roadmap,
      appRoutes.releases,
    ]);
  });

  it('creates from the New menu', async () => {
    renderAt(appRoutes.dashboard);
    await userEvent.click(within(sideBar()).getByRole('button', { name: 'New' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Feature in Next' }));
    expect(await screen.findByText('palette: create-feature')).toBeTruthy();
  });

  it('opens the goal form from the New menu', async () => {
    renderAt(appRoutes.dashboard);
    await userEvent.click(within(sideBar()).getByRole('button', { name: 'New' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Goal' }));
    expect(await screen.findByText('goal dialog')).toBeTruthy();
  });

  it('tells a viewer they can only read, and offers nothing to create', () => {
    state.role = 'viewer';
    renderAt(appRoutes.dashboard);
    expect(within(sideBar()).queryByRole('button', { name: 'New' })).toBeNull();
    expect(screen.getByText('Can read only')).toBeTruthy();
  });

  it('shows Copilot only when AI is set up', () => {
    renderAt(appRoutes.dashboard);
    expect(screen.queryByRole('button', { name: 'Copilot' })).toBeNull();
    cleanup();
    state.ai = true;
    renderAt(appRoutes.dashboard);
    expect(screen.getByRole('button', { name: 'Copilot' })).toBeTruthy();
  });

  it('puts what the phone bar has no room for under More', async () => {
    renderAt(appRoutes.dashboard);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'More' }));
    expect(sheet.getByRole('link', { name: 'Docs' })).toBeTruthy();
    expect(sheet.getByRole('link', { name: 'Settings' })).toBeTruthy();
    for (const name of ['Search', 'Idea', 'Release', 'Dark', 'Sign out']) {
      expect(sheet.getByRole('button', { name })).toBeTruthy();
    }
  });
});
