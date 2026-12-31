import { useLayoutEffect, type ReactNode } from 'react';
import { usePublicConfig } from './api';

const FONTS_ID = 'pm-new-design-fonts';
const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&display=swap';

/** Load the new typeface only when the new design shows, so the current one pays nothing for it. */
function loadFonts() {
  if (document.getElementById(FONTS_ID)) return;
  const link = document.createElement('link');
  link.id = FONTS_ID;
  link.rel = 'stylesheet';
  link.href = FONTS_HREF;
  document.head.appendChild(link);
}

/** Whether this install shows the redesign (NEW_DESIGN on the server). Any failure means no. */
export function useNewDesign(): { isNew: boolean; isLoading: boolean } {
  const { data, isLoading } = usePublicConfig();
  return { isNew: data?.newDesign === true, isLoading };
}

/**
 * Applies the new colors and type (design.css) to the page while its children
 * are mounted. Routes outside a DesignScope keep the current look.
 */
export function DesignScope({ children }: { children: ReactNode }) {
  const { isNew } = useNewDesign();

  useLayoutEffect(() => {
    if (!isNew) return;
    const root = document.documentElement;
    root.dataset.design = 'new';
    loadFonts();
    return () => {
      delete root.dataset.design;
    };
  }, [isNew]);

  return <>{children}</>;
}
