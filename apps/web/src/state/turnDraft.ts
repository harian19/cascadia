import { legalTileHexes, legalTokenHexes } from '@cascadia/core';
import type { GameView, Hex, Move, Rotation, SlotIndex, Wildlife } from '@cascadia/core';

// The turn a player is building locally before submitting it as one `takeTurn` move.
// Pure: the reducer never looks at game state; `describeDraft` derives what the UI needs.

export type DraftMode = 'pair' | 'naturePick' | 'natureWipe';
export type Stage = 'pick' | 'tile' | 'token' | 'confirm';

export interface Draft {
  mode: DraftMode;
  tileSlot: SlotIndex | null;
  tokenSlot: SlotIndex | null;
  tileAt: Hex | null;
  rotation: Rotation;
  tokenAt: Hex | null;
  declineToken: boolean;
  wipeSelection: SlotIndex[];
}

export const EMPTY_DRAFT: Draft = {
  mode: 'pair',
  tileSlot: null,
  tokenSlot: null,
  tileAt: null,
  rotation: 0,
  tokenAt: null,
  declineToken: false,
  wipeSelection: [],
};

export type DraftAction =
  | { type: 'pickPair'; slot: SlotIndex }
  | { type: 'setMode'; mode: DraftMode }
  | { type: 'pickTile'; slot: SlotIndex }
  | { type: 'pickToken'; slot: SlotIndex }
  | { type: 'toggleWipe'; slot: SlotIndex }
  | { type: 'placeTile'; at: Hex }
  | { type: 'rotate'; by: 1 | -1 }
  | { type: 'placeToken'; at: Hex }
  | { type: 'declineToken' }
  | { type: 'reset' };

const clearPlacement = { tileAt: null, tokenAt: null, declineToken: false } as const;

export function draftReducer(d: Draft, a: DraftAction): Draft {
  switch (a.type) {
    case 'reset':
      return EMPTY_DRAFT;
    case 'setMode':
      return { ...EMPTY_DRAFT, mode: a.mode };
    case 'pickPair':
      return { ...EMPTY_DRAFT, tileSlot: a.slot, tokenSlot: a.slot };
    case 'pickTile':
      if (d.mode !== 'naturePick') return d;
      return { ...d, ...clearPlacement, tileSlot: a.slot, tokenSlot: d.tokenSlot === a.slot ? null : d.tokenSlot };
    case 'pickToken':
      if (d.mode !== 'naturePick' || d.tileSlot === a.slot) return d;
      return { ...d, tokenSlot: a.slot, tokenAt: null, declineToken: false };
    case 'toggleWipe':
      if (d.mode !== 'natureWipe') return d;
      return {
        ...d,
        wipeSelection: d.wipeSelection.includes(a.slot)
          ? d.wipeSelection.filter((s) => s !== a.slot)
          : [...d.wipeSelection, a.slot].sort((x, y) => x - y),
      };
    case 'placeTile':
      if (d.tileSlot === null || d.tokenSlot === null) return d;
      return { ...d, ...clearPlacement, tileAt: a.at };
    case 'rotate':
      return { ...d, rotation: ((((d.rotation + a.by) % 6) + 6) % 6) as Rotation };
    case 'placeToken':
      if (!d.tileAt) return d;
      return { ...d, tokenAt: a.at, declineToken: false };
    case 'declineToken':
      if (!d.tileAt) return d;
      return { ...d, tokenAt: null, declineToken: true };
  }
}

export interface DraftView {
  stage: Stage;
  tileId: string | null;
  wildlife: Wildlife | null;
  tileTargets: Hex[];
  tokenTargets: Hex[];
}

/** What the UI needs to render the draft against the current (public) game state. */
export function describeDraft(d: Draft, view: GameView): DraftView {
  const board = view.players[view.currentPlayer]!;
  const tileId = d.tileSlot !== null ? view.market[d.tileSlot].tileId : null;
  const wildlife = d.tokenSlot !== null ? view.market[d.tokenSlot].token : null;
  if (tileId === null || wildlife === null) {
    return { stage: 'pick', tileId, wildlife, tileTargets: [], tokenTargets: [] };
  }
  const tileTargets = legalTileHexes(board);
  if (!d.tileAt) return { stage: 'tile', tileId, wildlife, tileTargets, tokenTargets: [] };
  const tokenTargets = legalTokenHexes(board, wildlife, { at: d.tileAt, tileId });
  const stage: Stage = d.tokenAt || d.declineToken ? 'confirm' : 'token';
  return { stage, tileId, wildlife, tileTargets, tokenTargets };
}

/** The `takeTurn` move for a finished draft, or null if it isn't ready. */
export function draftToMove(d: Draft, view: GameView): Move | null {
  if (describeDraft(d, view).stage !== 'confirm' || !d.tileAt || d.tileSlot === null || d.tokenSlot === null) {
    return null;
  }
  return {
    type: 'takeTurn',
    by: view.currentPlayer,
    pick:
      d.mode === 'naturePick'
        ? { kind: 'nature', tileSlot: d.tileSlot, tokenSlot: d.tokenSlot }
        : { kind: 'pair', slot: d.tileSlot },
    tile: { at: d.tileAt, rotation: d.rotation },
    token: d.tokenAt ? { at: d.tokenAt } : null,
  };
}
