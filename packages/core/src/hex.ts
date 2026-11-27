import type { Direction, Hex, HexKey, Rotation, TileDef, Habitat } from './types.ts';

/** Neighbour offsets, indexed by Direction (NE, E, SE, SW, W, NW). */
export const DIRECTIONS: readonly Hex[] = [
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
];
export const ALL_DIRECTIONS: readonly Direction[] = [0, 1, 2, 3, 4, 5];

export function hexKey(h: Hex): HexKey {
  return `${h.q},${h.r}`;
}

export function parseHexKey(key: HexKey): Hex {
  const [q, r] = key.split(',').map(Number);
  return { q: q ?? NaN, r: r ?? NaN };
}

export function neighbor(h: Hex, d: Direction): Hex {
  const o = DIRECTIONS[d]!;
  return { q: h.q + o.q, r: h.r + o.r };
}

export function neighbors(h: Hex): Hex[] {
  return ALL_DIRECTIONS.map((d) => neighbor(h, d));
}

export function opposite(d: Direction): Direction {
  return ((d + 3) % 6) as Direction;
}

/** Which habitat a placed tile shows on the edge facing direction `d`. */
export function edgeHabitat(def: TileDef, rotation: Rotation, d: Direction): Habitat {
  if (def.habitats.length === 1) return def.habitats[0];
  const offset = (d - rotation + 6) % 6;
  return offset < 3 ? def.habitats[0] : def.habitats[1];
}
