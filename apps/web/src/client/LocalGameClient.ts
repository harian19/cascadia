import { applyMove, createGame, toPublic } from '@cascadia/core';
import type { GameState, Move, PlayerCount, PublicGameState } from '@cascadia/core';
import type { GameClient, Listener, SubmitResult } from './GameClient.ts';

/**
 * Hot-seat game held in memory. It owns the full state (including the secret PRNG and tile
 * order) and only ever hands out the public view, the same way the server will.
 */
export class LocalGameClient implements GameClient {
  readonly me = 'all' as const;
  private state: GameState;
  private publicState: PublicGameState;
  private listeners = new Set<Listener>();
  private onChange: ((state: GameState) => void) | undefined;

  constructor(state: GameState, onChange?: (state: GameState) => void) {
    this.state = state;
    this.publicState = toPublic(state);
    this.onChange = onChange;
  }

  static create(seed: string, playerCount: PlayerCount, onChange?: (state: GameState) => void): LocalGameClient {
    return new LocalGameClient(createGame(seed, playerCount), onChange);
  }

  getState(): PublicGameState {
    return this.publicState;
  }

  async submit(move: Move): Promise<SubmitResult> {
    const result = applyMove(this.state, move);
    if (!result.ok) return result;
    this.state = result.value.state;
    this.publicState = toPublic(this.state);
    this.onChange?.(this.state);
    for (const listener of this.listeners) listener(this.publicState, result.value.events);
    return { ok: true, value: undefined };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
