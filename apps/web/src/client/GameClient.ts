import type { GameEvent, Move, PlayerIndex, PublicGameState, Result } from '@cascadia/core';

export type Listener = (state: PublicGameState, events: GameEvent[]) => void;

/**
 * How the UI talks to a game. The local in-memory version and the later Supabase version
 * implement the same interface, so the UI doesn't change.
 */
export interface GameClient {
  /** 'all' = hot-seat: the UI acts for whoever's turn it is. Online, this is the user's seat. */
  readonly me: PlayerIndex | 'all';
  getState(): PublicGameState | null;
  submit(move: Move): Promise<Result<void>>;
  /** Returns an unsubscribe function. */
  subscribe(listener: Listener): () => void;
}
