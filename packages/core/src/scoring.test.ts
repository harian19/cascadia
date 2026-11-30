import { describe, expect, it } from 'vitest';
import {
  bearA,
  elkA,
  foxA,
  habitatCorridors,
  hawkA,
  largestCorridors,
  salmonA,
  majorityBonuses,
  score,
  scoreBearA,
  scoreElkA,
  scoreFoxA,
  scoreHawkA,
  scoreSalmonA,
} from './scoring.ts';
import type { TokenMap } from './scoring.ts';
import { createGame } from './setup.ts';
import { HABITAT_TILES, isKeystone } from './tiles.ts';
import type { GameState, Habitat, PlayerBoard, Rotation, Wildlife } from './types.ts';

/** Tokens from [q, r] pairs. */
function tokens(w: Wildlife, cells: Array<[number, number]>, into: TokenMap = {}): TokenMap {
  for (const [q, r] of cells) into[`${q},${r}`] = w;
  return into;
}

// Straight lines along the E axis are (0,0),(1,0),(2,0)...; along SE they're (0,0),(0,1),(0,2)...
describe('R10 bear A: pairs of exactly two', () => {
  it('scores pairs and ignores bigger groups and singles', () => {
    expect(scoreBearA({})).toBe(0);
    expect(scoreBearA(tokens('bear', [[0, 0], [1, 0]]))).toBe(4);
    expect(scoreBearA(tokens('bear', [[0, 0], [1, 0], [5, 0], [6, 0]]))).toBe(11);
    expect(scoreBearA(tokens('bear', [[0, 0], [1, 0], [2, 0]]))).toBe(0);
    expect(scoreBearA(tokens('bear', [[0, 0]]))).toBe(0);
  });
  it('caps at 4 pairs (open question 3)', () => {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < 5; i++) pairs.push([i * 4, 0], [i * 4 + 1, 0]);
    expect(scoreBearA(tokens('bear', pairs))).toBe(27);
  });
});

describe('R11 elk A: straight lines', () => {
  it('scores lines of 1–4', () => {
    expect(scoreElkA(tokens('elk', [[0, 0]]))).toBe(2);
    expect(scoreElkA(tokens('elk', [[0, 0], [1, 0]]))).toBe(5);
    expect(scoreElkA(tokens('elk', [[0, 0], [0, 1], [0, 2]]))).toBe(9);
    expect(scoreElkA(tokens('elk', [[0, 0], [-1, 1], [-2, 2], [-3, 3]]))).toBe(13);
  });
  it('splits long lines for the best total (open question 4)', () => {
    expect(scoreElkA(tokens('elk', [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]))).toBe(15); // 4 + 1
    expect(scoreElkA(tokens('elk', [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]))).toBe(18); // 3 + 3
  });
  it('counts each elk in one line and picks the best assignment', () => {
    // A triangle: three elk, every pair adjacent but no straight line of 3 -> 2 + 1 = 5 + 2
    expect(scoreElkA(tokens('elk', [[0, 0], [1, 0], [0, 1]]))).toBe(7);
    // Two lines of 3 crossing at the centre (E axis and SE axis): the centre counts once,
    // so the best is one line of 3 plus two singles.
    expect(scoreElkA(tokens('elk', [[-1, 0], [0, 0], [1, 0], [0, -1], [0, 1]]))).toBe(13); // 9 + 2 + 2
  });
});

describe('R12 salmon A: runs', () => {
  it('scores runs by length up to 7+', () => {
    expect(scoreSalmonA(tokens('salmon', [[0, 0]]))).toBe(2);
    expect(scoreSalmonA(tokens('salmon', [[0, 0], [1, 0], [2, 0]]))).toBe(7);
    const eight: Array<[number, number]> = [...Array(8).keys()].map((i) => [i, 0]);
    expect(scoreSalmonA(tokens('salmon', eight))).toBe(26);
  });
  it('allows a triangle and a bent run', () => {
    expect(scoreSalmonA(tokens('salmon', [[0, 0], [1, 0], [0, 1]]))).toBe(7);
    expect(scoreSalmonA(tokens('salmon', [[0, 0], [1, 0], [1, 1], [1, 2]]))).toBe(11);
  });
  it('scores a group with a salmon touching 3+ others as 0 (open question 5)', () => {
    expect(scoreSalmonA(tokens('salmon', [[0, 0], [1, 0], [-1, 0], [0, 1]]))).toBe(0);
    // ...but separate runs elsewhere still score
    expect(scoreSalmonA(tokens('salmon', [[0, 0], [1, 0], [-1, 0], [0, 1], [10, 0]]))).toBe(2);
  });
});

describe('R13 hawk A: hawks with no adjacent hawk', () => {
  it('counts lonely hawks only, capped at 8', () => {
    expect(scoreHawkA(tokens('hawk', [[0, 0], [2, 0], [4, 0]]))).toBe(8);
    expect(scoreHawkA(tokens('hawk', [[0, 0], [1, 0], [4, 0]]))).toBe(2);
    const nine: Array<[number, number]> = [...Array(9).keys()].map((i) => [i * 2, 0]);
    expect(scoreHawkA(tokens('hawk', nine))).toBe(26);
  });
});

describe('R14 fox A: distinct neighbouring species', () => {
  it('counts each species once, foxes included', () => {
    const t = tokens('fox', [[0, 0], [1, 0]]);
    tokens('bear', [[0, 1]], t);
    tokens('elk', [[-1, 1]], t);
    tokens('elk', [[-1, 0]], t);
    // fox at 0,0: neighbours fox(1,0), bear(0,1), elk(-1,1), elk(-1,0) -> 3
    // fox at 1,0: neighbours fox(0,0), bear(0,1) -> 2
    expect(scoreFoxA(t)).toBe(5);
  });
});

function board(entries: Array<[number, number, Habitat, Habitat | null, Rotation]>): PlayerBoard {
  const tiles: PlayerBoard['tiles'] = {};
  for (const [q, r, a, b, rotation] of entries) {
    const def = HABITAT_TILES.find((t) => (b ? t.habitats[0] === a && t.habitats[1] === b : isKeystone(t) && t.habitats[0] === a));
    if (!def) throw new Error(`no tile ${a}/${b}`);
    tiles[`${q},${r}`] = { tileId: def.id, rotation, token: null };
  }
  return { tiles, natureTokens: 0 };
}

describe('R9 habitat corridors', () => {
  it('joins tiles only through matching edges', () => {
    // forest keystone at 0,0; mountain/forest dual at 1,0 (east). With rotation 0, habitats[0]=mountain
    // covers NE,E,SE and forest covers SW,W,NW, so its west edge (forest) meets the keystone.
    const joined = board([[0, 0, 'forest', null, 0], [1, 0, 'mountain', 'forest', 0]]);
    expect(largestCorridors(joined).forest).toBe(2);
    expect(largestCorridors(joined).mountain).toBe(1);
    // Rotated by 3, mountain faces west: the forest corridor is split.
    const split = board([[0, 0, 'forest', null, 0], [1, 0, 'mountain', 'forest', 3]]);
    expect(largestCorridors(split).forest).toBe(1);
  });

  it('lets a dual tile belong to two corridors', () => {
    const b = board([
      [0, 0, 'forest', null, 0],
      [1, 0, 'mountain', 'forest', 0],
      [2, 0, 'mountain', null, 0],
    ]);
    expect(largestCorridors(b)).toMatchObject({ forest: 2, mountain: 2 });
  });
});

describe('breakdowns: which tokens and tiles each card counts', () => {
  const sorted = (groups: string[][]) => groups.map((g) => [...g].sort()).sort((a, b) => a[0]!.localeCompare(b[0]!));

  it('lists every corridor, with a dual tile in one of each habitat', () => {
    const b = board([
      [0, 0, 'forest', null, 0],
      [1, 0, 'mountain', 'forest', 0],
      [2, 0, 'mountain', null, 0],
      [5, 5, 'forest', null, 0],
    ]);
    const c = habitatCorridors(b);
    expect(sorted(c.forest)).toEqual([['0,0', '1,0'], ['5,5']]);
    expect(sorted(c.mountain)).toEqual([['1,0', '2,0']]);
    expect(c.river).toEqual([]);
  });

  it('bear: groups, and which of them are pairs', () => {
    const r = bearA(tokens('bear', [[0, 0], [1, 0], [5, 0], [6, 0], [7, 0]]));
    expect(sorted(r.groups)).toEqual([['0,0', '1,0'], ['5,0', '6,0', '7,0']]);
    expect(r).toMatchObject({ pairs: 1, points: 4 });
  });

  it('elk: the lines of the best split, each elk in one line', () => {
    // A line of 5 scores best as 4 + 1.
    const r = elkA(tokens('elk', [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]));
    expect(r.points).toBe(15);
    expect(r.lines.map((l) => l.length).sort()).toEqual([1, 4]);
    expect(r.lines.flat().sort()).toEqual(['0,0', '1,0', '2,0', '3,0', '4,0']);
    // Crossing lines: one line of 3 through the centre plus two singles.
    const x = elkA(tokens('elk', [[-1, 0], [0, 0], [1, 0], [0, -1], [0, 1]]));
    expect(x.lines.map((l) => l.length).sort()).toEqual([1, 1, 3]);
    expect(x.lines.reduce((n, l) => n + [0, 2, 5, 9, 13][l.length]!, 0)).toBe(x.points);
  });

  it('salmon: each run, and whether it counts', () => {
    const t = tokens('salmon', [[0, 0], [1, 0], [2, 0]]);
    tokens('salmon', [[10, 0], [11, 0], [10, 1], [9, 1], [11, -1]], t); // centre touches 4 others
    const r = salmonA(t);
    const run = r.runs.find((x) => x.hexes.includes('0,0'))!;
    const broken = r.runs.find((x) => x.hexes.includes('10,0'))!;
    expect(run).toMatchObject({ counts: true, points: 7 });
    expect(broken).toMatchObject({ counts: false, points: 0 });
    expect(r.points).toBe(7);
  });

  it('hawk: which hawks are alone', () => {
    const r = hawkA(tokens('hawk', [[0, 0], [1, 0], [5, 5]]));
    expect(r.hawks.filter((h) => h.alone).map((h) => h.hex)).toEqual(['5,5']);
    expect(r).toMatchObject({ alone: 1, points: 2 });
  });

  it('fox: the animals next to each fox', () => {
    const t = tokens('fox', [[0, 0]]);
    tokens('bear', [[1, 0], [-1, 0]], t);
    tokens('elk', [[0, 1]], t);
    const r = foxA(t);
    expect(r.foxes).toEqual([{ hex: '0,0', species: ['bear', 'elk'], points: 2 }]);
    expect(r.points).toBe(2);
  });
});

describe('R9.1/R9.2 majority bonuses', () => {
  it('2 players: +2 to the larger, +1 each on a tie', () => {
    expect(majorityBonuses([5, 3])).toEqual([2, 0]);
    expect(majorityBonuses([4, 4])).toEqual([1, 1]);
    expect(majorityBonuses([0, 0])).toEqual([0, 0]);
  });
  it('3–4 players: 3/1, two tied 2/2/0, three or more tied 1 each', () => {
    expect(majorityBonuses([5, 3, 1])).toEqual([3, 1, 0]);
    expect(majorityBonuses([5, 5, 1])).toEqual([2, 2, 0]);
    expect(majorityBonuses([5, 5, 5])).toEqual([1, 1, 1]);
    expect(majorityBonuses([4, 4, 4, 2])).toEqual([1, 1, 1, 0]);
    expect(majorityBonuses([5, 3, 3, 1])).toEqual([3, 1, 1, 0]); // open question 17
  });
});

describe('R15/R16 totals and winner', () => {
  function twoPlayerGame(): GameState {
    const s = createGame('score', 2);
    s.players = [board([[0, 0, 'forest', null, 0]]), board([[0, 0, 'forest', null, 0]])];
    return s;
  }

  it('adds wildlife, habitat, bonus and nature points', () => {
    const s = twoPlayerGame();
    s.players[0]!.natureTokens = 2;
    const r = score(s);
    // each: forest corridor 1, tied -> +1 bonus. Player 0 also has 2 nature tokens.
    expect(r.players[0]!.total).toBe(4);
    expect(r.players[1]!.total).toBe(2);
    expect(r.ranking).toEqual([[0], [1]]);
  });

  it('breaks total ties by nature tokens, then shares the win', () => {
    const s = twoPlayerGame();
    s.players[0]!.natureTokens = 2; // forest 1 + bonus 1 + nature 2 = 4
    s.players[1]!.tiles['0,0']!.token = 'hawk'; // forest 1 + bonus 1 + lonely hawk 2 = 4
    expect(score(s).players.map((p) => p.total)).toEqual([4, 4]);
    expect(score(s).ranking).toEqual([[0], [1]]);
    const t = twoPlayerGame();
    expect(score(t).ranking).toEqual([[0, 1]]);
  });
});
