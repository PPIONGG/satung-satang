export interface Axis {
  floor: number;
  ceiling: number;
  ticks: number[];
}

export interface AxisOptions {
  minimumStep?: number;
}

const TARGET_DIVISIONS = 4;
const READABLE_MULTIPLES = [1, 2, 2.5, 5, 10];
const HEADROOM_OVER_AVERAGE = 1.4;
const OUTLIER_TIMES_AVERAGE = 3;

function readableStep(roughStep: number, minimumStep: number): number {
  const wanted = Math.max(roughStep, minimumStep);
  const magnitude = 10 ** Math.floor(Math.log10(wanted));
  const multiple = READABLE_MULTIPLES.find((candidate) => candidate * magnitude >= wanted) ?? 10;
  return multiple * magnitude;
}

function axisAround(low: number, high: number, { minimumStep = 1 }: AxisOptions): Axis {
  const step = readableStep((high - low) / TARGET_DIVISIONS, minimumStep);
  const floor = Math.floor(low / step) * step;
  const ceiling = Math.ceil(high / step) * step;
  const ticks = Array.from({ length: Math.round((ceiling - floor) / step) + 1 }, (_, index) => floor + index * step);
  return { floor, ceiling, ticks };
}

function average(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

const FLAT_AXIS: Axis = { floor: 0, ceiling: 0, ticks: [0] };

function knownValues(values: readonly (number | null)[]): number[] {
  return values.filter((value): value is number => value !== null);
}

export function cappedAxis(values: readonly (number | null)[], options: AxisOptions = {}): Axis {
  const days = knownValues(values);
  const mean = days.length === 0 ? 0 : average(days);
  if (mean <= 0) return FLAT_AXIS;
  const ordinaryDays = days.filter((value) => value <= mean * OUTLIER_TIMES_AVERAGE);
  const ordinaryMean = average(ordinaryDays);
  if (ordinaryMean <= 0) return axisAround(0, Math.max(...days), options);
  return axisAround(0, Math.max(...ordinaryDays, ordinaryMean * HEADROOM_OVER_AVERAGE), options);
}

export function fullRangeAxis(values: readonly (number | null)[], options: AxisOptions = {}): Axis {
  const known = knownValues(values);
  const low = Math.min(0, ...known);
  const high = Math.max(0, ...known);
  if (low === high) return FLAT_AXIS;
  return axisAround(low, high, options);
}

export function axisPosition(value: number, axis: Axis): number {
  if (axis.ceiling === axis.floor) return 0;
  const clamped = Math.min(Math.max(value, axis.floor), axis.ceiling);
  return (clamped - axis.floor) / (axis.ceiling - axis.floor);
}

export interface BarExtent {
  start: number;
  end: number;
  clipped: boolean;
}

export function barExtent(value: number, axis: Axis): BarExtent {
  return {
    start: axisPosition(0, axis),
    end: axisPosition(value, axis),
    clipped: value > axis.ceiling,
  };
}

export function anyClipped(values: readonly (number | null)[], axis: Axis): boolean {
  return values.some((value) => value !== null && barExtent(value, axis).clipped);
}

export interface ClippedLabelRoom {
  fromEdge: 'left' | 'right';
  width: number;
}

export function clippedLabelRoom(index: number, count: number): ClippedLabelRoom {
  const centre = (index + 0.5) / count;
  return centre <= 0.5 ? { fromEdge: 'left', width: 2 * centre } : { fromEdge: 'right', width: 2 * (1 - centre) };
}

export interface LinePoint {
  x: number;
  y: number;
}

export function lineRuns(values: readonly (number | null)[], axis: Axis): LinePoint[][] {
  const runs: LinePoint[][] = [];
  let run: LinePoint[] = [];
  values.forEach((value, index) => {
    if (value === null) {
      if (run.length > 0) runs.push(run);
      run = [];
      return;
    }
    run.push({ x: (index + 0.5) / values.length, y: axisPosition(value, axis) });
  });
  if (run.length > 0) runs.push(run);
  return runs;
}

export interface ReferencePlacement {
  position: number;
  aboveCeiling: boolean;
}

export function referencePlacement(value: number, axis: Axis): ReferencePlacement {
  return { position: axisPosition(value, axis), aboveCeiling: value > axis.ceiling };
}
