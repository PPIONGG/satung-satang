import { describe, expect, it } from 'vitest';
import { percentOfWhole, segmentLayout, shareOfBasisPoints } from './segments';

describe('segmentLayout', () => {
  it('sizes each part by its share of the total', () => {
    const layout = segmentLayout([300, 100]);

    expect(layout.map((part) => part.share)).toEqual([0.75, 0.25]);
  });

  it('keeps the percentage inside a part of exactly 14% and moves it to the legend below 14%', () => {
    const layout = segmentLayout([1400, 8600]);
    const narrower = segmentLayout([1399, 8601]);

    expect(layout[0].labelInside).toBe(true);
    expect(narrower[0].labelInside).toBe(false);
    expect(narrower[1].labelInside).toBe(true);
  });

  it('gives every part zero width when there is nothing to split', () => {
    const layout = segmentLayout([0, 0, 0]);

    expect(layout).toEqual([
      { share: 0, labelInside: false },
      { share: 0, labelInside: false },
      { share: 0, labelInside: false },
    ]);
  });
});

describe('shareOfBasisPoints', () => {
  it('turns basis points into a share of the whole', () => {
    expect(shareOfBasisPoints(2500)).toBe(0.25);
    expect(shareOfBasisPoints(10000)).toBe(1);
  });

  it('is nothing when there is no share to show', () => {
    expect(shareOfBasisPoints(null)).toBe(0);
  });
});

describe('percentOfWhole', () => {
  it('writes a part as a percent of the whole, to two decimals at most', () => {
    expect(percentOfWhole(1, 3)).toBe('33.33%');
    expect(percentOfWhole(50, 100)).toBe('50%');
  });

  it('writes nothing when the whole is nothing', () => {
    expect(percentOfWhole(0, 0)).toBe('');
  });
});
