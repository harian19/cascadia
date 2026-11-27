import type { GameState, PublicGameState } from './types.ts';

/** Strips the secret fields (PRNG state and tile order) so the state can be sent to clients. */
export function toPublic(state: GameState): PublicGameState {
  const { rng: _rng, tileStack, ...rest } = state;
  return JSON.parse(JSON.stringify({ ...rest, tilesRemaining: tileStack.length })) as PublicGameState;
}
