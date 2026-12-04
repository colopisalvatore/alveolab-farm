import type { PlateLayout } from '../api';

export type Spot = [number, number];

/** Indexes of the pieces that cannot be printed where they are: off the bed, on an exclusion zone or on another
 * piece. The backend refuses the same cases (builder._checked_positions). */
export function blockedPieces(layout: PlateLayout, spots: Spot[]): Set<number> {
  const [ax0, ay0, ax1, ay1] = layout.area;
  const eps = 1e-6;
  const boxes = spots.map(([x, y], i) => [x, y, x + layout.pieces[i].width, y + layout.pieces[i].depth]);
  const out = new Set<number>();
  boxes.forEach((b, i) => {
    if (b[0] < ax0 - eps || b[1] < ay0 - eps || b[2] > ax1 + eps || b[3] > ay1 + eps) out.add(i);
    if (layout.excluded.some((ex) => b[0] < ex[2] && b[2] > ex[0] && b[1] < ex[3] && b[3] > ex[1])) out.add(i);
    for (let j = i + 1; j < boxes.length; j++) {
      const o = boxes[j];
      if (b[0] < o[2] - eps && o[0] < b[2] - eps && b[1] < o[3] - eps && o[1] < b[3] - eps) {
        out.add(i);
        out.add(j);
      }
    }
  });
  return out;
}

/** ``spot`` moved so the piece stays on the bed. */
export function clampToBed(layout: PlateLayout, index: number, [x, y]: Spot): Spot {
  const [ax0, ay0, ax1, ay1] = layout.area;
  const { width, depth } = layout.pieces[index];
  return [Math.min(Math.max(x, ax0), ax1 - width), Math.min(Math.max(y, ay0), ay1 - depth)];
}
