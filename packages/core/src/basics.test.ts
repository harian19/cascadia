import { describe, expect, it } from 'vitest';
import { DIRECTIONS, edgeHabitat, hexKey, neighbor, opposite, parseHexKey } from './hex.ts';
import { nextUint32, randInt, seedRng, shuffled } from './rng.ts';
import { HABITAT_TILES, STARTERS, getTileDef, isKeystone } from './tiles.ts';
import { HABITATS } from './types.ts';
import type { Direction, Rotation, TileDef } from './types.ts';

describe('hex math', () => {
  it('has 6 distinct neighbour offsets whose opposites cancel out', () => {
    expect(new Set(DIRECTIONS.map(hexKey)).size).toBe(6);
    for (let d = 0 as Direction; d < 6; d++) {
      const back = neighbor(neighbor({ q: 2, r: -3 }, d as Direction), opposite(d as Direction));
      expect(back).toEqual({ q: 2, r: -3 });
    }
  });

  it('round-trips hex keys', () => {
    expect(parseHexKey(hexKey({ q: -4, r: 7 }))).toEqual({ q: -4, r: 7 });
  });

  it('maps rotation to edge habitats: habitats[0] covers edges rot..rot+2', () => {
    const dual: TileDef = { id: 't', habitats: ['forest', 'river'], wildlife: ['bear'] };
    const edges = (rot: Rotation) => [0, 1, 2, 3, 4, 5].map((d) => edgeHabitat(dual, rot, d as Direction));
    expect(edges(0)).toEqual(['forest', 'forest', 'forest', 'river', 'river', 'river']);
    expect(edges(1)).toEqual(['river', 'forest', 'forest', 'forest', 'river', 'river']);
    expect(edges(5)).toEqual(['forest', 'forest', 'river', 'river', 'river', 'forest']);
    const key: TileDef = { id: 'k', habitats: ['mountain'], wildlife: ['elk'] };
    expect(edgeHabitat(key, 3, 4)).toBe('mountain');
  });
});

describe('seeded RNG', () => {
  it('gives the same sequence for the same seed and differs between seeds', () => {
    const a = seedRng('abc');
    const b = seedRng('abc');
    const c = seedRng('abd');
    const seqA = [1, 2, 3, 4, 5].map(() => nextUint32(a));
    expect([1, 2, 3, 4, 5].map(() => nextUint32(b))).toEqual(seqA);
    expect([1, 2, 3, 4, 5].map(() => nextUint32(c))).not.toEqual(seqA);
  });

  it('keeps randInt in range and shuffles into a permutation', () => {
    const s = seedRng('x');
    for (let i = 0; i < 1000; i++) {
      const n = randInt(s, 7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
    }
    const items = [...Array(20).keys()];
    const out = shuffled(s, items);
    expect([...out].sort((x, y) => x - y)).toEqual(items);
    expect(out).not.toEqual(items);
  });

  it('state is plain JSON', () => {
    const s = seedRng('json');
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('R1 tile catalog', () => {
  it('has 85 habitat tiles: 25 keystones, 45 with two wildlife, 15 with three', () => {
    expect(HABITAT_TILES).toHaveLength(85);
    expect(HABITAT_TILES.filter(isKeystone)).toHaveLength(25);
    const duals = HABITAT_TILES.filter((t) => !isKeystone(t));
    expect(duals.filter((t) => t.wildlife.length === 2)).toHaveLength(45);
    expect(duals.filter((t) => t.wildlife.length === 3)).toHaveLength(15);
    expect(HABITAT_TILES.filter((t) => isKeystone(t) && t.wildlife.length !== 1)).toHaveLength(0);
  });

  it('has unique ids and 29 tiles showing each habitat', () => {
    expect(new Set(HABITAT_TILES.map((t) => t.id)).size).toBe(85);
    for (const h of HABITATS) {
      expect(HABITAT_TILES.filter((t) => t.habitats.includes(h))).toHaveLength(29);
    }
  });

  it('has 5 starters of 3 touching tiles, keystone first', () => {
    expect(STARTERS).toHaveLength(5);
    for (const s of STARTERS) {
      expect(isKeystone(s.parts[0].tile)).toBe(true);
      expect(isKeystone(s.parts[1].tile)).toBe(false);
      expect(isKeystone(s.parts[2].tile)).toBe(false);
      expect(getTileDef(s.parts[1].tile.id)).toBe(s.parts[1].tile);
    }
  });
});
