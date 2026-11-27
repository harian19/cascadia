import type { GameEvent, Move, MoveError, PlayerIndex, PublicGameState } from '@cascadia/core';

export type Listener = (state: PublicGameState, events: GameEvent[]) => void;

/**
 * A rules error, or STALE: the move was made from an out-of-date view (another tab or player
 * moved first). The client has already loaded the newer state when it says STALE.
 */
export type SubmitResult =
  | { ok: true; value: undefined }
  | { ok: false; error: MoveError | { code: 'STALE'; message: string } };

/**
 * How the UI talks to a game. The local in-memory version and the later Supabase version
 * implement the same interface, so the UI doesn't change.
 */
export interface GameClient {
  /** 'all' = hot-seat: the UI acts for whoever's turn it is. Online, this is the user's seat. */
  readonly me: PlayerIndex | 'all';
  getState(): PublicGameState | null;
  submit(move: Move): Promise<SubmitResult>;
  /** Returns an unsubscribe function. */
  subscribe(listener: Listener): () => void;
}
