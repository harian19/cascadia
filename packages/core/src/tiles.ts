import type { Habitat, Hex, Rotation, TileDef, Wildlife } from './types.ts';

// Tile catalog (R1). Written in our own format from the per-combination counts of the base game:
// 25 keystone tiles and 60 dual-habitat tiles (6 for each of the 10 habitat pairs).

const KEYSTONE_COUNTS: ReadonlyArray<[Habitat, Wildlife, number]> = [
  ['mountain', 'bear', 1],
  ['mountain', 'elk', 2],
  ['mountain', 'hawk', 2],
  ['forest', 'bear', 2],
  ['forest', 'elk', 1],
  ['forest', 'fox', 2],
  ['prairie', 'elk', 2],
  ['prairie', 'salmon', 2],
  ['prairie', 'fox', 1],
  ['wetland', 'salmon', 2],
  ['wetland', 'hawk', 1],
  ['wetland', 'fox', 2],
  ['river', 'bear', 2],
  ['river', 'salmon', 1],
  ['river', 'hawk', 2],
];

// [habitatA, habitatB, wildlife options for each of the 6 tiles of that pair]
const DUAL_TILES: ReadonlyArray<[Habitat, Habitat, ReadonlyArray<ReadonlyArray<Wildlife>>]> = [
  ['mountain', 'forest', [['bear', 'fox'], ['elk', 'fox'], ['bear', 'elk', 'fox'], ['bear', 'hawk'], ['bear', 'elk', 'hawk'], ['elk', 'hawk']]],
  ['mountain', 'prairie', [['bear', 'salmon'], ['elk', 'salmon'], ['bear', 'elk', 'fox'], ['elk', 'hawk'], ['hawk', 'fox'], ['bear', 'salmon', 'fox']]],
  ['mountain', 'wetland', [['bear', 'salmon'], ['elk', 'fox'], ['elk', 'hawk'], ['bear', 'hawk', 'fox'], ['salmon', 'hawk'], ['bear', 'elk', 'salmon']]],
  ['mountain', 'river', [['bear', 'elk'], ['bear', 'hawk'], ['elk', 'hawk'], ['bear', 'salmon'], ['salmon', 'hawk'], ['bear', 'salmon', 'hawk']]],
  ['forest', 'prairie', [['bear', 'elk'], ['bear', 'fox'], ['elk', 'fox'], ['elk', 'salmon'], ['salmon', 'fox'], ['elk', 'salmon', 'fox']]],
  ['forest', 'wetland', [['bear', 'fox'], ['bear', 'salmon'], ['elk', 'hawk'], ['elk', 'salmon'], ['hawk', 'fox'], ['elk', 'salmon', 'hawk']]],
  ['forest', 'river', [['bear', 'salmon'], ['bear', 'elk'], ['elk', 'hawk'], ['bear', 'fox'], ['salmon', 'fox'], ['elk', 'hawk', 'fox']]],
  ['prairie', 'wetland', [['elk', 'fox'], ['elk', 'salmon'], ['hawk', 'fox'], ['elk', 'salmon', 'fox'], ['salmon', 'hawk', 'fox'], ['salmon', 'hawk']]],
  ['prairie', 'river', [['elk', 'hawk'], ['elk', 'salmon'], ['bear', 'fox'], ['hawk', 'fox'], ['bear', 'hawk', 'fox'], ['bear', 'salmon', 'fox']]],
  ['wetland', 'river', [['hawk', 'fox'], ['salmon', 'fox'], ['bear', 'hawk'], ['bear', 'salmon'], ['salmon', 'hawk'], ['bear', 'salmon', 'hawk']]],
];

function buildHabitatTiles(): TileDef[] {
  const out: TileDef[] = [];
  for (const [habitat, wildlife, count] of KEYSTONE_COUNTS) {
    for (let i = 1; i <= count; i++) {
      out.push({ id: `k-${habitat}-${wildlife}-${i}`, habitats: [habitat], wildlife: [wildlife] });
    }
  }
  for (const [a, b, options] of DUAL_TILES) {
    for (const wildlife of options) {
      out.push({ id: `d-${a}-${b}-${wildlife.join('-')}`, habitats: [a, b], wildlife: [...wildlife] });
    }
  }
  return out;
}

/** The 85 habitat tiles that can be drawn. */
export const HABITAT_TILES: readonly TileDef[] = buildHabitatTiles();

export interface StarterPart {
  tile: TileDef;
  at: Hex;
  rotation: Rotation;
}
export interface StarterDef {
  id: string;
  parts: [StarterPart, StarterPart, StarterPart];
}

// Each starter is a keystone with two dual tiles below it (south-west and south-east).
function starter(
  n: number,
  key: [Habitat, Wildlife],
  sw: [Habitat, Habitat, Wildlife[], Rotation],
  se: [Habitat, Habitat, Wildlife[], Rotation],
): StarterDef {
  return {
    id: `s${n}`,
    parts: [
      { tile: { id: `s${n}-k`, habitats: [key[0]], wildlife: [key[1]] }, at: { q: 0, r: 0 }, rotation: 0 },
      { tile: { id: `s${n}-sw`, habitats: [sw[0], sw[1]], wildlife: sw[2] }, at: { q: -1, r: 1 }, rotation: sw[3] },
      { tile: { id: `s${n}-se`, habitats: [se[0], se[1]], wildlife: se[2] }, at: { q: 0, r: 1 }, rotation: se[3] },
    ],
  };
}

export const STARTERS: readonly StarterDef[] = [
  starter(1, ['mountain', 'bear'], ['wetland', 'forest', ['elk', 'hawk', 'fox'], 1], ['river', 'prairie', ['bear', 'salmon'], 5]),
  starter(2, ['wetland', 'hawk'], ['river', 'forest', ['elk', 'salmon', 'hawk'], 4], ['prairie', 'mountain', ['bear', 'fox'], 5]),
  starter(3, ['prairie', 'fox'], ['river', 'wetland', ['salmon', 'hawk', 'fox'], 1], ['forest', 'mountain', ['bear', 'elk'], 5]),
  starter(4, ['forest', 'elk'], ['mountain', 'river', ['bear', 'elk', 'hawk'], 4], ['wetland', 'prairie', ['salmon', 'fox'], 5]),
  starter(5, ['river', 'salmon'], ['prairie', 'forest', ['bear', 'elk', 'salmon'], 4], ['wetland', 'mountain', ['hawk', 'fox'], 2]),
];

const BY_ID: Readonly<Record<string, TileDef>> = Object.fromEntries(
  [...HABITAT_TILES, ...STARTERS.flatMap((s) => s.parts.map((p) => p.tile))].map((t) => [t.id, t]),
);

export function getTileDef(id: string): TileDef {
  const def = BY_ID[id];
  if (!def) throw new Error(`Unknown tile id: ${id}`);
  return def;
}

export function isKnownTile(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(BY_ID, id);
}

export function isKeystone(def: TileDef): boolean {
  return def.habitats.length === 1;
}
