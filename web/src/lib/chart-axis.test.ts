import { describe, expect, it } from 'vitest';
import {
  anyClipped,
  axisPosition,
  barExtent,
  cappedAxis,
  clippedLabelRoom,
  fullRangeAxis,
  lineRuns,
  referencePlacement,
} from './chart-axis';

const BAHT = 100;
const PERCENT = 100;

describe('cappedAxis for daily spending', () => {
  it('leaves headroom above days that all spend the same', () => {
    const axis = cappedAxis([100 * BAHT, 100 * BAHT, 100 * BAHT, 100 * BAHT], { minimumStep: BAHT });

    expect(axis.ceiling).toBe(150 * BAHT);
    expect(axis.ticks).toEqual([0, 50 * BAHT, 100 * BAHT, 150 * BAHT]);
  });

  it('sets the ceiling from ordinary days alone when one day spends far more than three times the average', () => {
    const ordinaryDays = Array.from({ length: 29 }, () => 100 * BAHT);
    const rentDay = 10_000 * BAHT;

    const axis = cappedAxis([...ordinaryDays, rentDay], { minimumStep: BAHT });

    expect(axis.ceiling).toBe(150 * BAHT);
    expect(axis.ticks).toEqual([0, 50 * BAHT, 100 * BAHT, 150 * BAHT]);
  });

  it('counts days without spending in the average and skips days that have not come yet', () => {
    const quietDays = Array.from({ length: 10 }, () => 0);
    const spendingDays = Array.from({ length: 20 }, () => 200 * BAHT);
    const daysToCome = [null, null];

    const axis = cappedAxis([...quietDays, ...spendingDays, ...daysToCome], { minimumStep: BAHT });

    expect(axis.ceiling).toBe(200 * BAHT);
    expect(axis.ticks).toEqual([0, 50 * BAHT, 100 * BAHT, 150 * BAHT, 200 * BAHT]);
  });

  it('shows the only spending day in full when every other day so far spent nothing', () => {
    const axis = cappedAxis([0, 0, 0, 0, 0, 300 * BAHT], { minimumStep: BAHT });

    expect(axis.ceiling).toBe(300 * BAHT);
    expect(barExtent(300 * BAHT, axis).clipped).toBe(false);
  });

  it('gives a flat axis to a cycle with no entries yet', () => {
    const axis = cappedAxis([0, 0, null, null], { minimumStep: BAHT });

    expect(axis).toEqual({ floor: 0, ceiling: 0, ticks: [0] });
    expect(barExtent(0, axis)).toEqual({ start: 0, end: 0, clipped: false });
  });
});

describe('barExtent', () => {
  const axis = { floor: 0, ceiling: 800 * BAHT, ticks: [0, 200 * BAHT, 400 * BAHT, 600 * BAHT, 800 * BAHT] };

  it('draws a bar below the ceiling to scale', () => {
    expect(barExtent(100 * BAHT, axis)).toEqual({ start: 0, end: 0.125, clipped: false });
  });

  it('cuts a bar above the ceiling at the ceiling', () => {
    expect(barExtent(10_000 * BAHT, axis)).toEqual({ start: 0, end: 1, clipped: true });
  });

  it('does not cut a bar that reaches the ceiling exactly', () => {
    expect(barExtent(800 * BAHT, axis)).toEqual({ start: 0, end: 1, clipped: false });
  });
});

describe('fullRangeAxis for savings rates', () => {
  it('goes below zero when a cycle saved less than nothing, and skips cycles without income', () => {
    const rates = [25 * PERCENT, -12 * PERCENT, 40 * PERCENT, null];

    const axis = fullRangeAxis(rates, { minimumStep: PERCENT });

    expect(axis).toEqual({ floor: -20 * PERCENT, ceiling: 40 * PERCENT, ticks: [-20 * PERCENT, 0, 20 * PERCENT, 40 * PERCENT] });
    expect(axisPosition(0, axis)).toBeCloseTo(1 / 3);
  });

  it('draws a negative bar down from zero', () => {
    const axis = { floor: -20 * PERCENT, ceiling: 40 * PERCENT, ticks: [-20 * PERCENT, 0, 20 * PERCENT, 40 * PERCENT] };

    const bar = barExtent(-12 * PERCENT, axis);

    expect(bar.start).toBeCloseTo(1 / 3);
    expect(bar.end).toBeCloseTo(8 / 60);
    expect(bar.clipped).toBe(false);
  });
});

describe('fullRangeAxis without a range', () => {
  it('gives a flat axis when every cycle saved exactly nothing or had no income', () => {
    expect(fullRangeAxis([0, null, 0], { minimumStep: PERCENT })).toEqual({ floor: 0, ceiling: 0, ticks: [0] });
  });
});

describe('lineRuns', () => {
  const axis = { floor: 0, ceiling: 40, ticks: [0, 20, 40] };

  it('places each point at the centre of its column and its height on the axis', () => {
    expect(lineRuns([10, 20, 30, 40], axis)).toEqual([
      [
        { x: 0.125, y: 0.25 },
        { x: 0.375, y: 0.5 },
        { x: 0.625, y: 0.75 },
        { x: 0.875, y: 1 },
      ],
    ]);
  });

  it('breaks the line where a column has no value', () => {
    expect(lineRuns([10, null, 20, 30], axis)).toEqual([
      [{ x: 0.125, y: 0.25 }],
      [
        { x: 0.625, y: 0.5 },
        { x: 0.875, y: 0.75 },
      ],
    ]);
  });
});

describe('referencePlacement', () => {
  const axis = { floor: 0, ceiling: 200 * BAHT, ticks: [0, 100 * BAHT, 200 * BAHT] };

  it('places a reference line inside the axis where its value is', () => {
    expect(referencePlacement(150 * BAHT, axis)).toEqual({ position: 0.75, aboveCeiling: false });
  });

  it('keeps a reference line exactly at the ceiling inside the axis', () => {
    expect(referencePlacement(200 * BAHT, axis)).toEqual({ position: 1, aboveCeiling: false });
  });

  it('pins a reference line above the ceiling to the top and says it is above', () => {
    expect(referencePlacement(2522.5 * BAHT, axis)).toEqual({ position: 1, aboveCeiling: true });
  });
});

describe('anyClipped', () => {
  const axis = { floor: 0, ceiling: 100 * BAHT, ticks: [0, 50 * BAHT, 100 * BAHT] };

  it('is true once one value goes past the ceiling', () => {
    expect(anyClipped([20 * BAHT, 101 * BAHT], axis)).toBe(true);
  });

  it('is false for values up to the ceiling and for days with no value', () => {
    expect(anyClipped([100 * BAHT, null], axis)).toBe(false);
  });
});

describe('clippedLabelRoom', () => {
  it('gives the first of thirty columns room only as wide as twice its distance from the left edge', () => {
    expect(clippedLabelRoom(0, 30)).toEqual({ fromEdge: 'left', width: 1 / 30 });
  });

  it('gives the last of thirty columns room measured from the right edge', () => {
    const room = clippedLabelRoom(29, 30);

    expect(room.fromEdge).toBe('right');
    expect(room.width).toBeCloseTo(1 / 30);
  });

  it('gives the second of four columns three quarters of the chart, measured from the left edge', () => {
    const room = clippedLabelRoom(1, 4);

    expect(room.fromEdge).toBe('left');
    expect(room.width).toBeCloseTo(0.75);
  });

  it('gives the middle column of an odd count the whole chart', () => {
    expect(clippedLabelRoom(2, 5)).toEqual({ fromEdge: 'left', width: 1 });
  });
});
