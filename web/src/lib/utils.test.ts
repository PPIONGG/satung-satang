import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themeTokenNames } from './theme-tokens';
import { cn } from './utils';

const globalsCss = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

function tokensInTheme(prefix: string): string[] {
  const theme = globalsCss.slice(globalsCss.indexOf('@theme inline'), globalsCss.indexOf(':root {'));
  const names = [...theme.matchAll(new RegExp(`^\\s*--${prefix}-([a-z0-9-]+?)(?:--[a-z-]+)?:`, 'gm'))].map((match) => match[1]);
  return [...new Set(names)].sort();
}

describe('cn with the app theme', () => {
  it('keeps a theme text size beside a text colour', () => {
    expect(cn('text-label text-ink', 'text-over')).toBe('text-label text-over');
  });

  it('lets a later theme text size replace an earlier one', () => {
    expect(cn('text-body text-ink', 'text-figure-md')).toBe('text-ink text-figure-md');
  });

  it('lets a later spacing token replace an earlier height', () => {
    expect(cn('min-h-11 px-4', 'min-h-action px-1')).toBe('min-h-action px-1');
  });

  it.each(['text', 'shadow', 'spacing', 'container', 'font'] as const)(
    'knows every --%s-* token declared in globals.css',
    (prefix) => {
      expect([...themeTokenNames[prefix]].sort()).toEqual(tokensInTheme(prefix));
    },
  );

  it('knows every --radius-* token declared in globals.css that Tailwind does not already name', () => {
    const tailwindRadii = ['sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl'];
    expect([...themeTokenNames.radius].sort()).toEqual(tokensInTheme('radius').filter((name) => !tailwindRadii.includes(name)));
  });
});
