const STEP_BY_KEY: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

export function tabAfterKey(current: number, key: string, tabCount: number): number | null {
  const step = STEP_BY_KEY[key];
  if (step === undefined) return null;
  return (current + step + tabCount) % tabCount;
}
