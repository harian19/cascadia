import { applyMove, toPublic } from '@cascadia/core';
import type { GameEvent, GameState, Move, PlayerIndex, PublicGameState } from '@cascadia/core';
import type { GameClient, Listener, SubmitResult } from './GameClient.ts';

/** A single saved value that several browser tabs share, e.g. one localStorage key. */
export interface SharedStore {
  read(): string | null;
  write(value: string): void;
  /** Calls back when another tab changes the value. Returns an unsubscribe function. */
  onExternalChange(callback: () => void): () => void;
}

/** What is saved: the full game, a version that goes up by one per move, and that move's events. */
interface Saved {
  schema: 1;
  version: number;
  state: GameState;
  /** Events from the move that produced this version, so other tabs can animate them too. */
  events: GameEvent[];
}

function parse(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Saved;
    return saved?.schema === 1 && Number.isInteger(saved.version) && saved.state ? saved : null;
  } catch {
    return null;
  }
}

/**
 * A local game shared between browser tabs. Each tab can act for one seat (`me`), or for
 * everyone ('all', pass-and-play). Moves are checked by the rules engine and saved with a
 * version number; a move made from an out-of-date view is refused, like the server will do.
 *
 * Testing aid only: the full state, including the secret tile order, sits in browser storage.
 */
export class SharedLocalGameClient implements GameClient {
  readonly me: PlayerIndex | 'all';
  private store: SharedStore;
  private saved: Saved;
  private publicState: PublicGameState;
  private listeners = new Set<Listener>();
  private stopWatching: (() => void) | null = null;

  /** Opens the game in `store`, or starts it with `create()` if there isn't one yet. */
  constructor(store: SharedStore, me: PlayerIndex | 'all', create: () => GameState) {
    this.store = store;
    this.me = me;
    const existing = parse(store.read());
    if (existing) {
      this.saved = existing;
    } else {
      this.saved = { schema: 1, version: 0, state: create(), events: [] };
      store.write(JSON.stringify(this.saved));
    }
    this.publicState = toPublic(this.saved.state);
  }

  getState(): PublicGameState {
    return this.publicState;
  }

  /** Version of the state this tab is showing. */
  get version(): number {
    return this.saved.version;
  }

  async submit(move: Move): Promise<SubmitResult> {
    if (this.me !== 'all' && move.by !== this.me) {
      return { ok: false, error: { code: 'NOT_YOUR_TURN', message: `This tab plays as Player ${this.me + 1}.` } };
    }
    // Another tab may have moved since this view was drawn: refuse, and show the new state.
    if (this.refresh()) {
      return {
        ok: false,
        error: { code: 'STALE', message: 'The game changed in another tab, so your view was updated. Try again.' },
      };
    }
    const result = applyMove(this.saved.state, move);
    if (!result.ok) return result;
    this.adopt({ schema: 1, version: this.saved.version + 1, state: result.value.state, events: result.value.events });
    this.store.write(JSON.stringify(this.saved));
    return { ok: true, value: undefined };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    if (!this.stopWatching) {
      // Only listen to other tabs while someone is subscribed; catch up on anything missed.
      this.stopWatching = this.store.onExternalChange(() => this.refresh());
      this.refresh();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.stopWatching) {
        this.stopWatching();
        this.stopWatching = null;
      }
    };
  }

  /** Loads a newer saved version if there is one. Returns true if the state changed. */
  private refresh(): boolean {
    const latest = parse(this.store.read());
    if (!latest || latest.version <= this.saved.version) return false;
    this.adopt(latest);
    return true;
  }

  private adopt(saved: Saved) {
    this.saved = saved;
    this.publicState = toPublic(saved.state);
    for (const listener of this.listeners) listener(this.publicState, saved.events);
  }
}

/** Browser localStorage under `key`; other tabs' writes arrive through the `storage` event. */
export function localStorageStore(key: string): SharedStore {
  return {
    read() {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write(value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        // storage unavailable or full: this tab still works, other tabs just won't see it
      }
    },
    onExternalChange(callback) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) callback();
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    },
  };
}
