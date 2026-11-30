export const mainPagePaths = ['/', '/entries', '/food-budget', '/year', '/settings'] as const;

export type MainPagePath = (typeof mainPagePaths)[number];

export function asMainPagePath(candidate: unknown): MainPagePath {
  return mainPagePaths.find((path) => path === candidate) ?? '/';
}

export function recordEntryPath(from: string): string {
  const back = asMainPagePath(from);
  return back === '/' ? '/entries/new' : `/entries/new?back=${encodeURIComponent(back)}`;
}
