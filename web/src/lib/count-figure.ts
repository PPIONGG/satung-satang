import { SATANG_PER_BAHT } from './format';

export interface CountedFigure {
  kind: string;
  amount: number;
}

export interface CountRequest extends CountedFigure {
  previous: CountedFigure | null;
  firstFrom: number | null;
  reducedMotion: boolean;
}

export function countStart({ previous, kind, amount, firstFrom, reducedMotion }: CountRequest): number | null {
  if (reducedMotion) return null;
  const from = previous === null ? firstFrom : previous.kind === kind ? previous.amount : 0;
  return from === amount ? null : from;
}

const EASE_OUT_POWER = 4;

export function countedAmount(from: number, to: number, progress: number): number {
  if (progress >= 1) return to;
  const eased = 1 - (1 - progress) ** EASE_OUT_POWER;
  return Math.round((from + (to - from) * eased) / SATANG_PER_BAHT) * SATANG_PER_BAHT;
}
