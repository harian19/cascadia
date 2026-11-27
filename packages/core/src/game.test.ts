import { describe, expect, it } from 'vitest';
import { applyMove, validateMove } from './moves.ts';
import { bagTotal, resolveFourOfAKind } from './market.ts';
import { createGame, TURNS_PER_PLAYER } from './setup.ts';
import { legalTileHexes } from './placement.ts';
import { toPublic } from './view.ts';
import { score } from './scoring.ts';
import { createRandomBot } from './testing/bot.ts';
import { hexKey } from './hex.ts';
import { getTileDef, HABITAT_TILES, isKeystone } from './tiles.ts';
import type { GameEvent, GameState, Move, MoveErrorCode, PlayerCount, Wildlife } from './types.ts';

const COUNTS: PlayerCount[] = [2, 3, 4];

function expectError(state: GameState, move: Move, code: MoveErrorCode) {
  const r = applyMove(state, move);
  expect(r.ok ? 'ok' : r.error.code).toBe(code);
}

function ok(state: GameState, move: Move): { state: GameState; events: GameEvent[] } {
  const r = applyMove(state, move);
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
}

function setTokens(state: GameState, tokens: [Wildlife, Wildlife, Wildlife, Wildlife]) {
  tokens.forEach((t, i) => (state.market[i as 0].token = t));
}

function emptyBag(): Record<Wildlife, number> {
  return { bear: 0, elk: 0, salmon: 0, hawk: 0, fox: 0 };
}

/** The first legal pair move for the current player, token returned to the bag. */
function simpleTurn(state: GameState, slot: 0 | 1 | 2 | 3 = 0): Move {
  const by = state.currentPlayer;
  return {
    type: 'takeTurn',
    by,
    pick: { kind: 'pair', slot },
    tile: { at: legalTileHexes(state.players[by]!)[0]!, rotation: 0 },
    token: null,
  };
}

describe('R2 setup', () => {
  it.each(COUNTS)('%i players: stack 20n+3 minus 4 shown, full market, bag 96, distinct starters', (n) => {
    const s = createGame('setup', n);
    expect(s.tileStack.length + 4).toBe(20 * n + 3);
    expect(s.market.every((m) => m.tileId && m.token)).toBe(true);
    expect(bagTotal(s.bag)).toBe(96);
    expect(s.players).toHaveLength(n);
    expect(new Set(s.players.map((p) => Object.values(p.tiles)[0]!.tileId)).size).toBe(n);
    for (const p of s.players) expect(Object.keys(p.tiles)).toHaveLength(3);
    expect(s.currentPlayer).toBeGreaterThanOrEqual(0);
    expect(s.currentPlayer).toBeLessThan(n);
    expect(s.turnsTaken).toEqual(Array(n).fill(0));
  });

  it('is deterministic for a seed and plain JSON', () => {
    const a = createGame('same', 3);
    expect(createGame('same', 3)).toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(createGame('other', 3)).not.toEqual(a);
  });

  it('honours firstPlayer and rejects bad options', () => {
    expect(createGame('fp', 4, { firstPlayer: 2 }).currentPlayer).toBe(2);
    expect(() => createGame('fp', 4, { firstPlayer: 4 })).toThrow();
    expect(() => createGame('fp', 5 as PlayerCount)).toThrow();
  });

  it('toPublic hides the PRNG state and tile order', () => {
    const pub = toPublic(createGame('pub', 2));
    expect(pub).not.toHaveProperty('rng');
    expect(pub).not.toHaveProperty('tileStack');
    expect(pub.tilesRemaining).toBe(39);
  });
});

describe('R5 market', () => {
  it('R5.3 three-of-a-kind wipe: optional, once per turn, never redraws the wiped tokens', () => {
    const s = createGame('three', 2);
    setTokens(s, ['bear', 'fox', 'bear', 'bear']);
    s.bag = { ...emptyBag(), elk: 3 };
    const by = s.currentPlayer;
    const { state, events } = ok(s, { type: 'overpopulationWipe', by });
    expect(state.market.map((m) => m.token)).toEqual(['elk', 'fox', 'elk', 'elk']);
    expect(state.bag).toEqual({ ...emptyBag(), bear: 3 });
    expect(events).toContainEqual({ type: 'tokensWiped', slots: [0, 2, 3], reason: 'three' });

    setTokens(state, ['hawk', 'hawk', 'hawk', 'fox']);
    expectError(state, { type: 'overpopulationWipe', by }, 'WIPE_ALREADY_USED');
  });

  it('R5.3 needs exactly three and comes before any nature spend', () => {
    const s = createGame('three-b', 2);
    const by = s.currentPlayer;
    setTokens(s, ['bear', 'bear', 'fox', 'fox']);
    expectError(s, { type: 'overpopulationWipe', by }, 'NO_OVERPOPULATION');
    setTokens(s, ['bear', 'bear', 'bear', 'fox']);
    s.turn.natureSpentThisTurn = 1;
    expectError(s, { type: 'overpopulationWipe', by }, 'OVERPOPULATION_AFTER_NATURE');
  });

  it('R5.2 four-of-a-kind is wiped automatically, repeatedly, until it breaks', () => {
    const s = createGame('four', 2);
    setTokens(s, ['hawk', 'hawk', 'hawk', 'hawk']);
    s.bag = { ...emptyBag(), hawk: 12, elk: 1 };
    const events: GameEvent[] = [];
    resolveFourOfAKind(s, events);
    expect(s.market.map((m) => m.token)).toContain('elk');
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events.every((e) => e.type === 'tokensWiped' && e.reason === 'four')).toBe(true);
    expect(bagTotal(s.bag) + 4).toBe(17);
  });

  it('R5.2 stops when the bag holds only the same species', () => {
    const s = createGame('four-b', 2);
    setTokens(s, ['hawk', 'hawk', 'hawk', 'hawk']);
    s.bag = { ...emptyBag(), hawk: 10 };
    const events: GameEvent[] = [];
    resolveFourOfAKind(s, events);
    expect(events).toEqual([]);
  });

  it('R6b nature wipe replaces chosen tokens and costs one nature token', () => {
    const s = createGame('nature-wipe', 2);
    const by = s.currentPlayer;
    expectError(s, { type: 'natureWipe', by, slots: [1] }, 'NO_NATURE_TOKENS');
    s.players[by]!.natureTokens = 2;
    setTokens(s, ['bear', 'elk', 'salmon', 'hawk']);
    s.bag = { ...emptyBag(), fox: 10 };
    const { state } = ok(s, { type: 'natureWipe', by, slots: [1, 3] });
    expect(state.market.map((m) => m.token)).toEqual(['bear', 'fox', 'salmon', 'fox']);
    expect(state.players[by]!.natureTokens).toBe(1);
    expect(state.turn.natureSpentThisTurn).toBe(1);
    expect(state.bag).toEqual({ ...emptyBag(), fox: 8, elk: 1, hawk: 1 });
    expectError(s, { type: 'natureWipe', by, slots: [1, 1] }, 'BAD_MOVE');
    expectError(s, { type: 'natureWipe', by, slots: [] }, 'BAD_MOVE');
  });
});

describe('takeTurn', () => {
  it('R7/R8 places tile and token, refills the market and passes the turn', () => {
    const s = createGame('turn', 2, { firstPlayer: 0 });
    const tileId = s.market[2].tileId!;
    const wildlife = s.market[2].token!;
    const at = legalTileHexes(s.players[0]!)[0]!;
    const fits = getTileDef(tileId).wildlife.includes(wildlife);
    const { state, events } = ok(s, {
      type: 'takeTurn',
      by: 0,
      pick: { kind: 'pair', slot: 2 },
      tile: { at, rotation: 3 },
      token: fits ? { at } : null,
    });
    const placed = state.players[0]!.tiles[hexKey(at)]!;
    expect(placed.tileId).toBe(tileId);
    expect(placed.rotation).toBe(isKeystone(getTileDef(tileId)) ? 0 : 3);
    expect(placed.token).toBe(fits ? wildlife : null);
    expect(state.market[2].tileId).toBe(s.tileStack[0]);
    expect(state.market[2].token).not.toBeNull();
    expect(state.currentPlayer).toBe(1);
    expect(state.turnsTaken).toEqual([1, 0]);
    expect(events).toContainEqual({ type: 'turnEnded', next: 1 });
  });

  it('R6 a token on a keystone earns a nature token', () => {
    const s = createGame('keystone', 2, { firstPlayer: 0 });
    const keystone = HABITAT_TILES.find((t) => isKeystone(t) && t.wildlife[0] === 'elk')!;
    s.market[0] = { tileId: keystone.id, token: 'elk' };
    const at = legalTileHexes(s.players[0]!)[0]!;
    const { state, events } = ok(s, {
      type: 'takeTurn',
      by: 0,
      pick: { kind: 'pair', slot: 0 },
      tile: { at, rotation: 0 },
      token: { at },
    });
    expect(state.players[0]!.natureTokens).toBe(1);
    expect(events).toContainEqual({ type: 'natureTokenGained', player: 0 });
  });

  it('R8 a declined token goes back to the bag', () => {
    const s = createGame('decline', 2);
    const w = s.market[0].token!;
    const { state } = ok(s, simpleTurn(s));
    // one token returned, one drawn for the refill
    expect(bagTotal(state.bag)).toBe(bagTotal(s.bag));
    expect(state.bag[w]).toBeGreaterThanOrEqual(s.bag[w]);
  });

  it('R6a nature pick takes a tile and a token from different slots', () => {
    const s = createGame('nature-pick', 2, { firstPlayer: 0 });
    s.players[0]!.natureTokens = 1;
    const at = legalTileHexes(s.players[0]!)[0]!;
    const move: Move = { type: 'takeTurn', by: 0, pick: { kind: 'nature', tileSlot: 1, tokenSlot: 3 }, tile: { at, rotation: 0 }, token: null };
    const { state } = ok(s, move);
    expect(state.players[0]!.tiles[hexKey(at)]!.tileId).toBe(s.market[1].tileId);
    expect(state.players[0]!.natureTokens).toBe(0);
    expect(state.market[0]).toEqual(s.market[0]);
    expect(state.market[1].token).toBe(s.market[1].token);
    expect(state.market[3].tileId).toBe(s.market[3].tileId);
  });

  it('rejects every kind of illegal move with its own code', () => {
    const s = createGame('errors', 2, { firstPlayer: 0 });
    const board = s.players[0]!;
    const free = legalTileHexes(board)[0]!;
    const base = { type: 'takeTurn' as const, by: 0, pick: { kind: 'pair' as const, slot: 0 as const }, tile: { at: free, rotation: 0 as const }, token: null };

    expectError(s, { ...base, by: 1 }, 'NOT_YOUR_TURN');
    expectError(s, { ...base, by: 7 }, 'BAD_MOVE');
    expectError(s, { ...base, tile: { at: { q: 0.5, r: 0 }, rotation: 0 } }, 'BAD_MOVE');
    expectError(s, { type: 'explode', by: 0 } as unknown as Move, 'BAD_MOVE');
    expectError(s, { ...base, tile: { at: { q: 0, r: 0 }, rotation: 0 } }, 'HEX_OCCUPIED');
    expectError(s, { ...base, tile: { at: { q: 9, r: 9 }, rotation: 0 } }, 'NOT_ADJACENT');
    expectError(s, { ...base, pick: { kind: 'nature', tileSlot: 0, tokenSlot: 1 } }, 'NO_NATURE_TOKENS');
    expectError({ ...s, players: [{ ...board, natureTokens: 1 }, s.players[1]!] }, { ...base, pick: { kind: 'nature', tileSlot: 2, tokenSlot: 2 } }, 'SAME_SLOT_NOT_ALLOWED');
    expectError(s, { ...base, token: { at: { q: 5, r: 5 } } }, 'TOKEN_NO_TILE');

    const fullTile = JSON.parse(JSON.stringify(s)) as GameState;
    fullTile.players[0]!.tiles['0,0']!.token = 'bear';
    expectError(fullTile, { ...base, token: { at: { q: 0, r: 0 } } }, 'TOKEN_TILE_FULL');

    const mismatch = JSON.parse(JSON.stringify(s)) as GameState;
    const keystone = HABITAT_TILES.find((t) => isKeystone(t) && t.wildlife[0] === 'elk')!;
    mismatch.market[0] = { tileId: keystone.id, token: 'bear' };
    expectError(mismatch, { ...base, token: { at: free } }, 'TOKEN_WILDLIFE_MISMATCH');

    const empty = JSON.parse(JSON.stringify(s)) as GameState;
    empty.market[0].tileId = null;
    expectError(empty, base, 'BAD_SLOT');

    const over = { ...s, status: 'finished' as const };
    expectError(over, base, 'GAME_OVER');
  });

  it('validateMove works on the public view', () => {
    const s = createGame('view', 2);
    expect(validateMove(toPublic(s), simpleTurn(s)).ok).toBe(true);
  });
});

describe('R3 full games with a random bot', () => {
  it.each(COUNTS)('%i players: 100 games, all legal, 20 turns each, JSON-safe, no mutation', (n) => {
    const seen = new Set<string>();
    for (let g = 0; g < 100; g++) {
      let state = createGame(`bot-${n}-${g}`, n);
      const bot = createRandomBot(`bot-${n}-${g}`);
      let steps = 0;
      while (state.status === 'playing') {
        const move = bot.nextMove(state);
        const before = JSON.stringify(state);
        const r = applyMove(state, move);
        if (!r.ok) throw new Error(`game ${g} step ${steps}: ${r.error.code} ${r.error.message}`);
        expect(JSON.stringify(state)).toBe(before);
        seen.add(move.type === 'takeTurn' ? `takeTurn:${move.pick.kind}` : move.type);
        for (const e of r.value.events) seen.add(e.type === 'tokensWiped' ? `wiped:${e.reason}` : e.type);
        state = JSON.parse(JSON.stringify(r.value.state)) as GameState;
        if (++steps > 2000) throw new Error('game did not finish');
      }
      expect(state.turnsTaken).toEqual(Array(n).fill(TURNS_PER_PLAYER));
      for (const p of state.players) expect(Object.keys(p.tiles)).toHaveLength(3 + TURNS_PER_PLAYER);
      const tokensOnBoards = state.players.reduce((c, p) => c + Object.values(p.tiles).filter((t) => t.token).length, 0);
      const inMarket = state.market.filter((m) => m.token).length;
      expect(bagTotal(state.bag) + tokensOnBoards + inMarket).toBe(100);
      const result = score(state);
      expect(result.players).toHaveLength(n);
      expect(result.ranking.flat().sort()).toEqual([...Array(n).keys()]);
    }
    // The bot must actually exercise every rule path, or this test proves little.
    for (const kind of ['overpopulationWipe', 'natureWipe', 'takeTurn:pair', 'takeTurn:nature', 'wiped:three', 'wiped:nature', 'wiped:four', 'natureTokenGained', 'gameFinished']) {
      expect(seen, kind).toContain(kind);
    }
  });
});
