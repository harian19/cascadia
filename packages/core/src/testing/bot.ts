// A random but always-legal player, for tests (here and later in the web app and server).
import { overpopulatedWildlife } from '../market.ts';
import { legalTileHexes, legalTokenHexes } from '../placement.ts';
import { randInt, seedRng } from '../rng.ts';
import { SLOTS } from '../types.ts';
import type { GameView, Move, PlayerIndex, Rotation, RngState, SlotIndex } from '../types.ts';

export interface Bot {
  /** Next move for the current player. Moves before `takeTurn` are optional wipes. */
  nextMove(view: GameView): Move;
}

function pickOne<T>(rng: RngState, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pickOne: empty');
  return items[randInt(rng, items.length)]!;
}

export function createRandomBot(seed: string): Bot {
  const rng = seedRng(seed);
  const chance = (p: number) => randInt(rng, 1000) < p * 1000;

  return {
    nextMove(view) {
      const by: PlayerIndex = view.currentPlayer;
      const board = view.players[by]!;
      const t = view.turn;

      if (!t.overpopulationWipeUsed && t.natureSpentThisTurn === 0 && overpopulatedWildlife(view.market) && chance(0.5)) {
        return { type: 'overpopulationWipe', by };
      }
      if (board.natureTokens > 0 && t.natureSpentThisTurn < 2 && chance(0.15)) {
        const slots = SLOTS.filter(() => chance(0.5));
        return { type: 'natureWipe', by, slots: slots.length ? slots : [pickOne(rng, SLOTS)] };
      }

      const tileSlot: SlotIndex = pickOne(rng, SLOTS);
      let tokenSlot: SlotIndex = tileSlot;
      if (board.natureTokens > 0 && chance(0.3)) {
        tokenSlot = pickOne(rng, SLOTS.filter((s) => s !== tileSlot));
      }
      const tileId = view.market[tileSlot].tileId!;
      const wildlife = view.market[tokenSlot].token!;
      const at = pickOne(rng, legalTileHexes(board));
      const rotation = randInt(rng, 6) as Rotation;
      const spots = legalTokenHexes(board, wildlife, { at, tileId });
      const token = spots.length > 0 && chance(0.9) ? { at: pickOne(rng, spots) } : null;
      const pick =
        tileSlot === tokenSlot
          ? ({ kind: 'pair', slot: tileSlot } as const)
          : ({ kind: 'nature', tileSlot, tokenSlot } as const);
      return { type: 'takeTurn', by, pick, tile: { at, rotation }, token };
    },
  };
}
