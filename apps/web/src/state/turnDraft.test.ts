import { describe, expect, it } from 'vitest';
import { applyMove, createGame, getTileDef, toPublic } from '@cascadia/core';
import type { Hex } from '@cascadia/core';
import { EMPTY_DRAFT, describeDraft, draftReducer, draftToMove } from './turnDraft.ts';
import type { Draft, DraftAction } from './turnDraft.ts';

const run = (...actions: DraftAction[]): Draft => actions.reduce(draftReducer, EMPTY_DRAFT);

describe('draftReducer', () => {
  it('pickPair selects one slot for both and clears everything else', () => {
    const d = run({ type: 'setMode', mode: 'natureWipe' }, { type: 'toggleWipe', slot: 1 }, { type: 'pickPair', slot: 2 });
    expect(d).toEqual({ ...EMPTY_DRAFT, tileSlot: 2, tokenSlot: 2 });
  });

  it('nature pick: tile and token from different slots only', () => {
    let d = run({ type: 'setMode', mode: 'naturePick' }, { type: 'pickTile', slot: 1 });
    expect(draftReducer(d, { type: 'pickToken', slot: 1 })).toBe(d); // same slot refused
    d = draftReducer(d, { type: 'pickToken', slot: 3 });
    expect([d.tileSlot, d.tokenSlot]).toEqual([1, 3]);
    d = draftReducer(d, { type: 'pickTile', slot: 3 }); // tile moves onto the token's slot -> token cleared
    expect([d.tileSlot, d.tokenSlot]).toEqual([3, null]);
  });

  it('pickTile/pickToken/toggleWipe are ignored outside their mode', () => {
    expect(run({ type: 'pickTile', slot: 1 })).toEqual(EMPTY_DRAFT);
    expect(run({ type: 'pickToken', slot: 1 })).toEqual(EMPTY_DRAFT);
    expect(run({ type: 'toggleWipe', slot: 1 })).toEqual(EMPTY_DRAFT);
  });

  it('toggleWipe adds and removes slots, kept sorted', () => {
    const d = run(
      { type: 'setMode', mode: 'natureWipe' },
      { type: 'toggleWipe', slot: 3 },
      { type: 'toggleWipe', slot: 0 },
      { type: 'toggleWipe', slot: 2 },
      { type: 'toggleWipe', slot: 3 },
    );
    expect(d.wipeSelection).toEqual([0, 2]);
  });

  it('placement needs a pick first, and re-placing the tile clears the token', () => {
    const at: Hex = { q: 1, r: 0 };
    expect(run({ type: 'placeTile', at })).toEqual(EMPTY_DRAFT);
    expect(run({ type: 'pickPair', slot: 0 }, { type: 'placeToken', at })).toEqual({ ...EMPTY_DRAFT, tileSlot: 0, tokenSlot: 0 });
    const d = run({ type: 'pickPair', slot: 0 }, { type: 'placeTile', at }, { type: 'placeToken', at }, { type: 'placeTile', at: { q: 2, r: 0 } });
    expect(d.tokenAt).toBeNull();
    expect(d.tileAt).toEqual({ q: 2, r: 0 });
  });

  it('declineToken and placeToken replace each other', () => {
    const at: Hex = { q: 1, r: 0 };
    const declined = run({ type: 'pickPair', slot: 0 }, { type: 'placeTile', at }, { type: 'declineToken' });
    expect(declined.declineToken).toBe(true);
    const placed = draftReducer(declined, { type: 'placeToken', at });
    expect(placed.declineToken).toBe(false);
    expect(placed.tokenAt).toEqual(at);
  });

  it('rotate wraps in both directions', () => {
    expect(run({ type: 'rotate', by: -1 }).rotation).toBe(5);
    expect(run({ type: 'rotate', by: 1 }, { type: 'rotate', by: 1 }).rotation).toBe(2);
    expect(run(...Array<DraftAction>(6).fill({ type: 'rotate', by: 1 })).rotation).toBe(0);
  });
});

describe('describeDraft / draftToMove against a real game', () => {
  it('walks pick -> tile -> token -> confirm and produces a legal move', () => {
    const state = createGame('draft', 2);
    const view = toPublic(state);
    let d = EMPTY_DRAFT;
    expect(describeDraft(d, view).stage).toBe('pick');
    expect(draftToMove(d, view)).toBeNull();

    d = draftReducer(d, { type: 'pickPair', slot: 0 });
    const v1 = describeDraft(d, view);
    expect(v1.stage).toBe('tile');
    expect(v1.tileTargets.length).toBeGreaterThan(0);

    d = draftReducer(d, { type: 'placeTile', at: v1.tileTargets[0]! });
    const v2 = describeDraft(d, view);
    expect(v2.stage).toBe('token');
    for (const t of v2.tokenTargets) {
      // every offered target really can take this wildlife
      const tileId = t.q === d.tileAt!.q && t.r === d.tileAt!.r ? v2.tileId! : view.players[view.currentPlayer]!.tiles[`${t.q},${t.r}`]!.tileId;
      expect(getTileDef(tileId).wildlife).toContain(v2.wildlife);
    }

    d = draftReducer(d, v2.tokenTargets.length ? { type: 'placeToken', at: v2.tokenTargets[0]! } : { type: 'declineToken' });
    expect(describeDraft(d, view).stage).toBe('confirm');
    const move = draftToMove(d, view)!;
    expect(applyMove(state, move).ok).toBe(true);
  });

  it('builds a nature pick move', () => {
    const state = createGame('draft-nature', 2);
    state.players[state.currentPlayer]!.natureTokens = 1;
    const view = toPublic(state);
    let d = run({ type: 'setMode', mode: 'naturePick' }, { type: 'pickTile', slot: 0 }, { type: 'pickToken', slot: 2 });
    d = draftReducer(d, { type: 'placeTile', at: describeDraft(d, view).tileTargets[0]! });
    d = draftReducer(d, { type: 'declineToken' });
    const move = draftToMove(d, view)!;
    expect(move).toMatchObject({ type: 'takeTurn', pick: { kind: 'nature', tileSlot: 0, tokenSlot: 2 }, token: null });
    expect(applyMove(state, move).ok).toBe(true);
  });
});
