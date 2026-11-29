import type { GameEvent, Move, MoveError, PlayerIndex, PublicGameState } from '@cascadia/core';

export type Listener = (state: PublicGameState, events: GameEvent[]) => void;

/**
 * Not a rules problem: STALE means the move was made from an out-of-date view (another tab or
 * player moved first; the client has already loaded the newer state). NETWORK and SERVER are
 * online-only: the move didn't reach the server, or the server failed.
 */
export interface ClientError {
  code: 'STALE' | 'NETWORK' | 'SERVER';
  message: string;
}

/** A rules error from the engine, or a ClientError. */
export type SubmitResult = { ok: true; value: undefined } | { ok: false; error: MoveError | ClientError };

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
