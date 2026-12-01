export type ChartColour =
  | 'day-bar'
  | 'day-over'
  | 'future'
  | 'income'
  | 'expense'
  | 'over'
  | 'ok'
  | 'ink'
  | 'ink-2'
  | 'line'
  | 'track'
  | 'member-1'
  | 'member-2'
  | 'member-2-bar'
  | 'member-2-edge'
  | 'category-bar'
  | 'seg-a'
  | 'seg-b'
  | 'seg-c';

export type OnChartColour = 'on-seg-a' | 'on-seg-b' | 'on-seg-c' | 'on-member-1' | 'on-member-2' | 'on-category-bar';

export function colourVar(colour: ChartColour | OnChartColour): string {
  return `var(--${colour})`;
}
