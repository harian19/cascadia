import { describe, expect, it } from 'vitest';
import { HABITAT_TILES, isKeystone } from '@cascadia/core';
import type { Habitat, PlayerBoard, Rotation } from '@cascadia/core';
import { boardInsight } from './boardInsight.ts';

/** A board from [q, r, habitat, second habitat | null, rotation]. */
function board(entries: Array<[number, number, Habitat, Habitat | null, Rotation]>): PlayerBoard {
  const tiles: PlayerBoard['tiles'] = {};
  for (const [q, r, a, b, rotation] of entries) {
    const def = HABITAT_TILES.find((t) => (b ? t.habitats[0] === a && t.habitats[1] === b : isKeystone(t) && t.habitats[0] === a));
    if (!def) throw new Error(`no tile ${a}/${b}`);
    tiles[`${q},${r}`] = { tileId: def.id, rotation, token: null };
  }
  return { tiles, natureTokens: 0 };
}

describe('boardInsight', () => {
  it("gives each habitat of a tile the corridor it's in", () => {
    const insight = boardInsight(
      board([
        [0, 0, 'forest', null, 0],
        [1, 0, 'mountain', 'forest', 0],
        [2, 0, 'mountain', null, 0],
        [5, 5, 'forest', null, 0],
      ]),
    );
    expect(insight('1,0')!.habitats.map((h) => [h.habitat, [...h.tiles].sort()])).toEqual([
      ['mountain', ['1,0', '2,0']],
      ['forest', ['0,0', '1,0']],
    ]);
    expect(insight('5,5')).toEqual({ habitats: [{ habitat: 'forest', tiles: ['5,5'] }] });
  });

  it('has nothing for an empty space', () => {
    expect(boardInsight(board([[0, 0, 'river', null, 0]]))('9,9')).toBeNull();
  });
});
