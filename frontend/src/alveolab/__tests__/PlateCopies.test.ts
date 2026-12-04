import { describe, expect, it } from 'vitest';
import type { PlateLayout } from '../api';
import { blockedPieces, clampToBed } from '../plate-copies/layoutChecks';

const layout: PlateLayout = {
  area: [0, 0, 256, 256],
  excluded: [[0, 0, 18, 28]],
  edge_mm: 10,
  sets: 2,
  max_sets: 40,
  pieces: [
    { name: 'Eye.stl', x: 100, y: 100, width: 20, depth: 10 },
    { name: 'Eye.stl', x: 130, y: 100, width: 20, depth: 10 },
  ],
};

describe('blockedPieces', () => {
  it('accepts pieces that only touch', () => {
    expect(blockedPieces(layout, [[100, 100], [120, 100]]).size).toBe(0);
  });

  it('flags both pieces of an overlap', () => {
    expect([...blockedPieces(layout, [[100, 100], [110, 105]])]).toEqual([0, 1]);
  });

  it('flags a piece off the bed or on the exclusion zone', () => {
    expect([...blockedPieces(layout, [[250, 100], [130, 100]])]).toEqual([0]);
    expect([...blockedPieces(layout, [[100, 100], [5, 5]])]).toEqual([1]);
  });
});

describe('clampToBed', () => {
  it('keeps the whole piece on the bed', () => {
    expect(clampToBed(layout, 0, [-5, 300])).toEqual([0, 246]);
    expect(clampToBed(layout, 0, [240, 50])).toEqual([236, 50]);
  });
});
