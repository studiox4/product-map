import { CalendarDays, FileText, Inbox, LineChart, Route, type LucideIcon } from 'lucide-react';
import { APP_BASE, appRoutes } from '@/lib/routes';

export type SectionKey = 'today' | 'roadmap' | 'inbox' | 'results' | 'docs';

export interface Section {
  key: SectionKey;
  label: string;
  to: string;
  icon: LucideIcon;
}

export const SECTIONS: Section[] = [
  { key: 'today', label: 'Today', to: appRoutes.dashboard, icon: CalendarDays },
  { key: 'roadmap', label: 'Roadmap', to: appRoutes.board, icon: Route },
  { key: 'inbox', label: 'Inbox', to: appRoutes.inbox, icon: Inbox },
  { key: 'results', label: 'Results', to: appRoutes.outcomes, icon: LineChart },
  { key: 'docs', label: 'Docs', to: appRoutes.docs, icon: FileText },
];

const under = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

/** The section a page belongs to, or null for pages outside all five (settings). */
export function sectionFor(pathname: string): SectionKey | null {
  if (pathname === APP_BASE || pathname === `${APP_BASE}/`) return 'today';
  if (
    [appRoutes.board, appRoutes.roadmap, appRoutes.releases, `${APP_BASE}/features`].some((base) =>
      under(pathname, base),
    )
  ) {
    return 'roadmap';
  }
  if (under(pathname, appRoutes.inbox)) return 'inbox';
  if (under(pathname, appRoutes.outcomes) || under(pathname, `${APP_BASE}/p`)) return 'results';
  if (under(pathname, appRoutes.docs)) return 'docs';
  return null;
}

export interface SectionView {
  label: string;
  to: string;
}

/**
 * Today's separate pages that share one section in the new design. They sit
 * behind tabs until each section is rebuilt. Empty when a page has no siblings.
 */
export function viewsFor(pathname: string, projectSlug?: string): SectionView[] {
  if (
    [appRoutes.board, appRoutes.roadmap, appRoutes.releases].some((base) => under(pathname, base))
  ) {
    return [
      { label: 'Board', to: appRoutes.board },
      { label: 'Dates', to: appRoutes.roadmap },
      { label: 'Releases', to: appRoutes.releases },
    ];
  }
  if (sectionFor(pathname) === 'results' && projectSlug) {
    return [
      { label: 'Goals', to: appRoutes.outcomes },
      { label: 'Overview', to: appRoutes.projectOverview(projectSlug) },
    ];
  }
  return [];
}
