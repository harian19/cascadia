import { describe, expect, it } from 'vitest';
import { HABITAT_TILES, isKeystone } from '@cascadia/core';
import type { Habitat, PlayerBoard, Rotation, Wildlife } from '@cascadia/core';
import { boardInsight } from './boardInsight.ts';

/** A board from [q, r, habitat, second habitat | null, rotation, token]. */
function board(entries: Array<[number, number, Habitat, Habitat | null, Rotation, Wildlife | null]>): PlayerBoard {
  const tiles: PlayerBoard['tiles'] = {};
  for (const [q, r, a, b, rotation, token] of entries) {
    const def = HABITAT_TILES.find((t) => (b ? t.habitats[0] === a && t.habitats[1] === b : isKeystone(t) && t.habitats[0] === a));
    if (!def) throw new Error(`no tile ${a}/${b}`);
    tiles[`${q},${r}`] = { tileId: def.id, rotation, token };
  }
  return { tiles, natureTokens: 0 };
}

describe('boardInsight', () => {
  const b = board([
    [0, 0, 'forest', null, 0, 'bear'],
    [1, 0, 'mountain', 'forest', 0, 'bear'],
    [2, 0, 'mountain', null, 0, 'hawk'],
    [5, 5, 'forest', null, 0, 'fox'],
    [6, 5, 'forest', null, 0, 'elk'],
    [7, 5, 'forest', null, 0, 'elk'],
  ]);
  const insight = boardInsight(b);

  it('gives each habitat of a tile its corridor and the largest on the board', () => {
    const dual = insight('1,0')!;
    expect(dual.habitats.map((h) => [h.habitat, [...h.tiles].sort(), h.largest])).toEqual([
      ['mountain', ['1,0', '2,0'], 2],
      ['forest', ['0,0', '1,0'], 3],
    ]);
  });

  it('describes each animal the way its card counts it', () => {
    expect(insight('0,0')!.wildlife).toMatchObject({ title: 'Bear pair', cardTotal: 4 });
    expect([...insight('0,0')!.wildlife!.hexes].sort()).toEqual(['0,0', '1,0']);
    expect(insight('2,0')!.wildlife).toMatchObject({ title: 'Lone hawk', hexes: ['2,0'], cardTotal: 2 });
    expect(insight('6,5')!.wildlife).toMatchObject({ title: 'Elk line of 2', cardTotal: 5 });
    expect(insight('5,5')!.wildlife).toMatchObject({ title: 'Fox next to 1 kind of animal' });
    expect(insight('5,5')!.wildlife!.detail).toMatch(/^elk: 1 pt\./);
  });

  it('has nothing for an empty space, and no wildlife for a tile without a token', () => {
    expect(insight('9,9')).toBeNull();
    const bare = boardInsight(board([[0, 0, 'river', null, 0, null]]));
    expect(bare('0,0')).toMatchObject({ wildlife: null, habitats: [{ habitat: 'river', tiles: ['0,0'], largest: 1 }] });
  });
});
