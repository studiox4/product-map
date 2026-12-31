import { describe, expect, it } from 'vitest';
import { appRoutes } from '@/lib/routes';
import { sectionFor, viewsFor } from './sections';

describe('sectionFor', () => {
  it.each([
    [appRoutes.dashboard, 'today'],
    [appRoutes.board, 'roadmap'],
    [appRoutes.roadmap, 'roadmap'],
    [appRoutes.release('r1'), 'roadmap'],
    [appRoutes.feature('f1'), 'roadmap'],
    [appRoutes.inbox, 'inbox'],
    [appRoutes.outcomes, 'results'],
    [appRoutes.projectOverview('alpha'), 'results'],
    [appRoutes.doc('d1'), 'docs'],
    [appRoutes.settings, null],
  ])('%s belongs to %s', (path, section) => {
    expect(sectionFor(path)).toBe(section);
  });
});

describe('viewsFor', () => {
  it('keeps the board, dates and releases one press apart', () => {
    expect(viewsFor(appRoutes.board).map((v) => v.label)).toEqual(['Board', 'Dates', 'Releases']);
  });

  it('pairs goals with the project overview once the project is known', () => {
    expect(viewsFor(appRoutes.outcomes, 'alpha').map((v) => v.to)).toEqual([
      appRoutes.outcomes,
      appRoutes.projectOverview('alpha'),
    ]);
    expect(viewsFor(appRoutes.outcomes)).toEqual([]);
  });

  it('shows no tabs on a page with no siblings', () => {
    expect(viewsFor(appRoutes.inbox)).toEqual([]);
    expect(viewsFor(appRoutes.feature('f1'))).toEqual([]);
  });
});
