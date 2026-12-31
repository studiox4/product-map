import { useEffect, useState } from 'react';
import {
  getStoredTheme,
  initSystemThemeListener,
  onThemeChange,
  setTheme,
  type Theme,
} from '@/lib/theme';

export const THEME_CHOICES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Match my device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** The stored color choice, kept in step with other places that change it (search). */
export function useThemeChoice(): [Theme, (theme: Theme) => void] {
  const [theme, setLocal] = useState<Theme>(getStoredTheme);

  useEffect(() => {
    const offChange = onThemeChange(setLocal);
    const offSystem = initSystemThemeListener();
    return () => {
      offChange();
      offSystem();
    };
  }, []);

  return [theme, setTheme];
}
