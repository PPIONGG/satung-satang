'use client';

import { useSyncExternalStore } from 'react';
import { MoonIcon } from '@/components/icons';
import { iconButtonClass, secondaryButtonClass } from '@/components/page-parts';
import { THEME_STORAGE_KEY, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const DARK_QUERY = '(prefers-color-scheme: dark)';
const THEME_CHANGED = 'theme-changed';

function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

function subscribe(onChange: () => void): () => void {
  const deviceTheme = window.matchMedia(DARK_QUERY);
  deviceTheme.addEventListener('change', onChange);
  window.addEventListener(THEME_CHANGED, onChange);
  return () => {
    deviceTheme.removeEventListener('change', onChange);
    window.removeEventListener(THEME_CHANGED, onChange);
  };
}

function chooseTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {}
  window.dispatchEvent(new Event(THEME_CHANGED));
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncExternalStore<Theme | null>(subscribe, currentTheme, () => null);
  const dark = theme === 'dark';

  return (
    <button
      type="button"
      aria-pressed={theme === null ? undefined : dark}
      aria-label={compact ? 'โหมดมืด' : undefined}
      onClick={() => chooseTheme(dark ? 'light' : 'dark')}
      className={cn(
        compact ? iconButtonClass : cn(secondaryButtonClass, 'shrink-0 whitespace-nowrap'),
        'aria-pressed:border-ink aria-pressed:bg-primary-soft',
      )}
    >
      <MoonIcon />
      {!compact && 'โหมดมืด'}
    </button>
  );
}
