import { formatPercent } from './format';

const NARROWEST_LABELLED_PERCENT = 14;

export interface SegmentPart {
  share: number;
  labelInside: boolean;
}

export function segmentLayout(values: readonly number[]): SegmentPart[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map((value) => ({
    share: total > 0 ? value / total : 0,
    labelInside: total > 0 && value * 100 >= NARROWEST_LABELLED_PERCENT * total,
  }));
}

const BASIS_POINTS_OF_WHOLE = 10_000;

export function shareOfBasisPoints(basisPoints: number | null): number {
  return basisPoints === null ? 0 : basisPoints / BASIS_POINTS_OF_WHOLE;
}

export function percentOfWhole(part: number, whole: number): string {
  return whole === 0 ? '' : formatPercent(Math.round((part * BASIS_POINTS_OF_WHOLE) / whole));
}
