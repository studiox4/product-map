import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Plus, Search, Settings, Sparkles, type LucideIcon } from 'lucide-react';
import { HORIZONS } from '@productmap/shared';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  cn,
} from '@productmap/ui';
import { Toaster } from '@/components/ui/sonner';
import CommandPalette, { type PalettePage } from '@/components/command/CommandPalette';
import ShortcutsOverlay from '@/components/command/ShortcutsOverlay';
import { useGlobalShortcuts } from '@/components/command/useGlobalShortcuts';
import { useTrackRecents } from '@/components/command/recents';
import CopilotPanel from '@/components/copilot/CopilotPanel';
import { HORIZON_LABELS } from '@/components/HorizonBadge';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { ObjectiveDialog } from '@/components/outcomes/ObjectiveDialog';
import ProjectSwitcher from '@/components/ProjectSwitcher';
import { NewReleaseDialog } from '@/components/releases/NewReleaseDialog';
import { UserAvatar } from '@/components/UserAvatar';
import DemoBanner from '@/demo/DemoBanner';
import { useAiStatus, useLogout } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useActiveProject, useCanEdit } from '@/lib/project';
import { appRoutes } from '@/lib/routes';
import { Slot } from '@/lib/slots';
import type { Theme } from '@/lib/theme';
import { LoopMark } from './LoopMark';
import { SECTIONS, sectionFor, viewsFor } from './sections';
import { THEME_CHOICES, useThemeChoice } from './useThemeChoice';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** A row in the side bar: icon and label, icon alone when the bar is narrow. */
const rowClass = (current = false) =>
  cn(
    'relative flex h-10 w-full items-center justify-center gap-2.5 rounded-lg px-2.5 text-[15px] font-medium text-ink xl:justify-start',
    FOCUS,
    current ? 'bg-surface font-semibold' : 'hover:bg-surface/55',
  );

/** A row in the phone's More sheet. */
const sheetRowClass = cn(
  'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-medium text-ink hover:bg-wash',
  FOCUS,
);

interface CreateChoice {
  label: string;
  onSelect: () => void;
}

/**
 * The redesigned app shell (NEW_DESIGN): side bar on wide screens, icons only
 * on medium ones, a bar at the bottom of a phone. Pages that have not been
 * rebuilt yet render in the Outlet unchanged.
 */
export function Frame() {
  const location = useLocation();
  const navigate = useNavigate();
  const { projects, projectId } = useActiveProject();
  const canEdit = useCanEdit();
  const aiEnabled = useAiStatus().data?.enabled === true;
  const [palette, setPalette] = useState<{ open: boolean; page: PalettePage | null }>({
    open: false,
    page: null,
  });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [creating, setCreating] = useState<'goal' | 'release' | null>(null);

  const openPalette = (page: PalettePage | null = null) => setPalette({ open: true, page });

  useGlobalShortcuts({
    onTogglePalette: () => setPalette((p) => ({ open: !p.open, page: null })),
    onToggleShortcuts: () => setShortcutsOpen((o) => !o),
    onToggleCopilot: aiEnabled ? () => setCopilotOpen((o) => !o) : undefined,
  });
  useTrackRecents();

  const section = sectionFor(location.pathname);
  const views = viewsFor(location.pathname, projects.find((p) => p.id === projectId)?.slug);
  const createChoices: CreateChoice[] = canEdit
    ? [
        ...HORIZONS.map((horizon) => ({
          label: `Feature in ${HORIZON_LABELS[horizon]}`,
          onSelect: () => openPalette({ kind: 'create-feature', horizon }),
        })),
        { label: 'Idea', onSelect: () => navigate(`${appRoutes.inbox}?new=1`) },
        { label: 'Doc', onSelect: () => openPalette({ kind: 'new-doc' }) },
        { label: 'Goal', onSelect: () => setCreating('goal') },
        { label: 'Release', onSelect: () => setCreating('release') },
      ]
    : [];

  return (
    <div className="min-h-screen text-foreground">
      <DemoBanner />
      <div className="md:grid md:grid-cols-[72px_minmax(0,1fr)] xl:grid-cols-[224px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-screen flex-col gap-1 overflow-y-auto bg-desk px-3 py-3.5 md:flex">
          <div className="flex flex-col items-center gap-1 xl:flex-row xl:justify-between">
            <Brand />
            <NotificationBell />
          </div>
          <div className="hidden xl:block">
            <ProjectSwitcher />
          </div>
          {createChoices.length > 0 ? <NewMenu choices={createChoices} /> : null}
          <nav aria-label="Main" className="pm-rail ml-3.5 mt-3 flex flex-col gap-0.5">
            {SECTIONS.map(({ key, label, to, icon: Icon }) => (
              <Link
                key={key}
                to={to}
                title={label}
                aria-current={section === key ? 'page' : undefined}
                className={rowClass(section === key)}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                <Label>{label}</Label>
              </Link>
            ))}
          </nav>
          <div className="ml-3.5 flex flex-col gap-0.5">
            <RowButton icon={Search} label="Search" onClick={() => openPalette()} />
            {aiEnabled ? (
              <RowButton icon={Sparkles} label="Copilot" onClick={() => setCopilotOpen((o) => !o)} />
            ) : null}
            <Slot id="nav.analytics" />
          </div>
          <div className="mt-auto flex flex-col items-center gap-1 pt-4 xl:flex-row">
            <PersonMenu onShortcuts={() => setShortcutsOpen(true)} />
            <NavLink
              to={appRoutes.settings}
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) =>
                cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink',
                  FOCUS,
                  isActive ? 'bg-surface' : 'hover:bg-surface/55',
                )
              }
            >
              <Settings className="h-[18px] w-[18px]" aria-hidden />
            </NavLink>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="flex items-center gap-1 px-3 pt-3 md:hidden">
            <Brand />
            <ProjectSwitcher />
            <div className="ml-auto">
              <NotificationBell announce={false} />
            </div>
          </header>
          {/* The icon-only side bar has no room for the project's name. */}
          <div className="hidden px-5 pt-3 md:block xl:hidden">
            <ProjectSwitcher />
          </div>
          <main className="mx-auto max-w-screen-xl px-4 pb-28 pt-5 md:px-8 md:pb-16 md:pt-7">
            {views.length > 0 ? (
              <nav
                aria-label={section === 'results' ? 'Results views' : 'Roadmap views'}
                className="mb-6 inline-flex rounded-lg bg-wash p-1"
              >
                {views.map((view) => (
                  <NavLink
                    key={view.to}
                    to={view.to}
                    className={({ isActive }) =>
                      cn(
                        'rounded-md px-3.5 py-1.5 text-sm font-semibold',
                        FOCUS,
                        isActive ? 'bg-surface text-ink shadow-sm-card' : 'text-muted-ink hover:text-ink',
                      )
                    }
                  >
                    {view.label}
                  </NavLink>
                ))}
              </nav>
            ) : null}
            <Outlet />
          </main>
        </div>
      </div>

      <nav
        aria-label="Main, phone"
        className="pm-tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 bg-desk px-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))] pt-1.5 md:hidden"
      >
        {SECTIONS.filter((s) => s.key !== 'docs').map(({ key, label, to, icon: Icon }) => (
          <Link
            key={key}
            to={to}
            aria-current={section === key ? 'page' : undefined}
            className={cn(
              'relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold',
              FOCUS,
              section === key ? 'bg-surface text-ink' : 'text-muted-ink',
            )}
          >
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </Link>
        ))}
        <MoreSheet
          choices={createChoices}
          onSearch={() => openPalette()}
          onCopilot={aiEnabled ? () => setCopilotOpen(true) : undefined}
        />
      </nav>

      <Toaster position="bottom-right" />
      <CommandPalette
        open={palette.open}
        onOpenChange={(open) => setPalette({ open, page: null })}
        startPage={palette.page}
      />
      <ShortcutsOverlay open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      {aiEnabled ? <CopilotPanel open={copilotOpen} onOpenChange={setCopilotOpen} /> : null}
      {creating === 'goal' ? (
        <ObjectiveDialog open onOpenChange={(open) => !open && setCreating(null)} />
      ) : null}
      {creating === 'release' ? (
        <NewReleaseDialog open onOpenChange={(open) => !open && setCreating(null)} />
      ) : null}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <span className="sr-only xl:not-sr-only xl:truncate">{children}</span>;
}

function Brand() {
  return (
    <Link
      to={appRoutes.dashboard}
      aria-label="Product Map, go to Today"
      className={cn(
        'flex h-10 items-center gap-2 rounded-lg px-1.5 text-[17px] font-bold tracking-tight text-ink',
        FOCUS,
      )}
    >
      <LoopMark className="h-6 w-6 shrink-0" />
      <span className="hidden xl:inline">Product Map</span>
    </Link>
  );
}

function RowButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} title={label} className={rowClass()}>
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
      <Label>{label}</Label>
    </button>
  );
}

function NewMenu({ choices }: { choices: CreateChoice[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'mt-1 flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-primary text-[15px] font-semibold text-primary-foreground hover:bg-primary/90',
          FOCUS,
        )}
      >
        <Plus className="h-4 w-4" aria-hidden />
        <Label>New</Label>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        {choices.map((choice) => (
          <DropdownMenuItem
            key={choice.label}
            onSelect={choice.onSelect}
            className="cursor-pointer"
          >
            {choice.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useSignOut() {
  const logout = useLogout();
  return () =>
    logout.mutate(undefined, {
      onSettled: () => {
        window.location.assign('/login');
      },
    });
}

function PersonMenu({ onShortcuts }: { onShortcuts: () => void }) {
  const { me } = useAuth();
  const { role } = useActiveProject();
  const [theme, setTheme] = useThemeChoice();
  const signOut = useSignOut();
  if (!me) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Your menu"
        className={cn(
          'flex min-w-0 items-center gap-2 rounded-lg p-1.5 text-left hover:bg-surface/55 xl:flex-1',
          FOCUS,
        )}
      >
        <UserAvatar user={me} />
        <span className="hidden min-w-0 flex-col leading-tight xl:flex">
          <span className="truncate text-sm font-medium text-ink">{me.name}</span>
          {role === 'viewer' ? <span className="text-xs text-muted-ink">Can read only</span> : null}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-52">
        <DropdownMenuLabel>Colors</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
          {THEME_CHOICES.map((choice) => (
            <DropdownMenuRadioItem
              key={choice.value}
              value={choice.value}
              className="cursor-pointer"
            >
              {choice.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onShortcuts} className="cursor-pointer">
          Keyboard shortcuts
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={signOut} className="cursor-pointer">
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Everything the phone bar has no room for. */
function MoreSheet({
  choices,
  onSearch,
  onCopilot,
}: {
  choices: CreateChoice[];
  onSearch: () => void;
  onCopilot?: () => void;
}) {
  const [theme, setTheme] = useThemeChoice();
  const signOut = useSignOut();

  return (
    <Sheet>
      <SheetTrigger
        className={cn(
          'flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold text-muted-ink',
          FOCUS,
        )}
      >
        <Menu className="h-5 w-5" aria-hidden />
        More
      </SheetTrigger>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="max-h-[85vh] overflow-y-auto rounded-t-2xl px-3 pb-8 pt-4"
      >
        <SheetTitle className="px-3 pb-2 text-base">More</SheetTitle>
        {choices.length > 0 ? (
          <div className="mb-2 border-b border-line pb-2">
            <p className="px-3 py-1 text-sm text-muted-ink">New</p>
            <div className="grid grid-cols-2">
              {choices.map((choice) => (
                <SheetClose key={choice.label} className={sheetRowClass} onClick={choice.onSelect}>
                  {choice.label}
                </SheetClose>
              ))}
            </div>
          </div>
        ) : null}
        <SheetClose asChild>
          <Link to={appRoutes.docs} className={sheetRowClass}>
            Docs
          </Link>
        </SheetClose>
        <SheetClose className={sheetRowClass} onClick={onSearch}>
          Search
        </SheetClose>
        {onCopilot ? (
          <SheetClose className={sheetRowClass} onClick={onCopilot}>
            Copilot
          </SheetClose>
        ) : null}
        <SheetClose asChild>
          <Link to={appRoutes.settings} className={sheetRowClass}>
            Settings
          </Link>
        </SheetClose>
        <div role="group" aria-label="Colors" className="flex flex-wrap gap-1 px-3 py-2">
          {THEME_CHOICES.map((choice) => (
            <button
              key={choice.value}
              type="button"
              aria-pressed={theme === choice.value}
              onClick={() => setTheme(choice.value)}
              className={cn(
                'min-h-10 rounded-lg px-3 text-sm font-semibold',
                FOCUS,
                theme === choice.value ? 'bg-primary text-primary-foreground' : 'bg-wash text-ink',
              )}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={signOut} className={sheetRowClass}>
          Sign out
        </button>
      </SheetContent>
    </Sheet>
  );
}

export default Frame;
