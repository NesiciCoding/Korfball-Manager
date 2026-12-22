import type { VenuePartId } from '../../engine';

/** The support wing rooms, shared by the 2D and 3D views. Metres, relative to the hall. */
export interface Furniture {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
}

export interface Room {
  part: VenuePartId;
  /** Offset along the hall; rooms sit behind the north wall. */
  x: number;
  w: number;
  d: number;
  color: string;
  furniture: Furniture[];
}

const EMPTY = '#64748b';

export function supportRooms(hallHalfWidth: number, tier: (id: VenuePartId) => number): Room[] {
  const items = (count: number, color: string, w: number, d: number, h: number): Furniture[] =>
    Array.from({ length: count }, (_, i) => ({ x: 1 + (i % 3) * (w + 1), z: 1 + Math.floor(i / 3) * (d + 1), w, d, h, color }));
  const room = (part: VenuePartId, x: number, w: number, color: string, furniture: Furniture[]): Room => ({
    part,
    x,
    w,
    d: 9,
    color: tier(part) ? color : EMPTY,
    furniture: tier(part) ? furniture : [],
  });
  return [
    // Treatment beds, then a cold bath from tier 2.
    room('recovery', -hallHalfWidth + 2, 12, '#38bdf8', [
      ...items(tier('recovery') + 1, '#f8fafc', 2.5, 1.2, 0.8),
      ...(tier('recovery') > 1 ? [{ x: 7, z: 5, w: 4, d: 3, h: 0.6, color: '#1d4ed8' }] : []),
    ]),
    room('gym', -hallHalfWidth + 16, 12, '#fb923c', items(tier('gym') * 3, '#1f2937', 2.4, 1.4, 1.1)),
    room('changingRooms', 21, hallHalfWidth - 21.2, '#a78bfa', [
      ...items(tier('changingRooms'), '#f8fafc', 1, 0.8, 0.6),
    ]),
    room('hospitality', 4, 16, '#14b8a6', items(tier('hospitality') * 3, '#fde68a', 1.8, 1.8, 0.9)),
  ];
}
