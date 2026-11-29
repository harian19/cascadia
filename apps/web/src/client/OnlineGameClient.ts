import type { Move, MoveErrorCode, PlayerIndex, PublicGameState } from '@cascadia/core';
import type { RoomResult, RoomSnapshot } from '@cascadia/server';
import type { ClientError, GameClient, Listener, SubmitResult } from './GameClient.ts';

/** How the client reaches the server. The real one is Supabase (`supabaseTransport`); tests fake it. */
export interface RoomTransport {
  /** The room's current public snapshot, or null if there is no such room. */
  fetchRoom(roomId: string): Promise<RoomSnapshot | null>;
  /** Calls the create-room function. Throws on network failure. */
  createRoom(body: { playerCount: number; names: string[] }): Promise<RoomResult>;
  /** Calls the submit-move function. Throws on network failure. */
  submit(body: { roomId: string; version: number; action: unknown }): Promise<RoomResult>;
  /**
   * Listens for new snapshots of the room. `onConnected` is called each time the connection is
   * (re)established, when updates may have been missed. Returns a stop function.
   */
  listen(roomId: string, onSnapshot: (s: RoomSnapshot) => void, onConnected: () => void): () => void;
}

const networkError: ClientError = { code: 'NETWORK', message: "Couldn't reach the server. Check your connection and try again." };

/**
 * A game in an online room. Anyone with the room id can play any seat; `me` is the seat this
 * browser chose ('all' would act for whoever's turn it is). The server is in charge: every move
 * and rename goes to submit-move, and the screen follows the snapshots it sends back and
 * broadcasts. Snapshots are only ever applied in version order, so late or repeated ones are ignored.
 */
export class OnlineGameClient implements GameClient {
  readonly me: PlayerIndex | 'all';
  readonly roomId: string;
  private transport: RoomTransport;
  private room: RoomSnapshot;
  private listeners = new Set<Listener>();
  private stopListening: () => void;

  /** Loads the room and starts listening. Null if the room doesn't exist. Throws on network failure. */
  static async open(transport: RoomTransport, roomId: string, me: PlayerIndex | 'all'): Promise<OnlineGameClient | null> {
    const room = await transport.fetchRoom(roomId);
    return room ? new OnlineGameClient(transport, room, me) : null;
  }

  constructor(transport: RoomTransport, room: RoomSnapshot, me: PlayerIndex | 'all') {
    this.transport = transport;
    this.room = room;
    this.roomId = room.id;
    this.me = me;
    this.stopListening = transport.listen(room.id, (s) => this.apply(s), () => void this.refresh());
  }

  getState(): PublicGameState {
    return this.room.state;
  }

  get version(): number {
    return this.room.version;
  }

  get names(): string[] {
    return this.room.names;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async submit(move: Move): Promise<SubmitResult> {
    if (this.me !== 'all' && move.by !== this.me) {
      return { ok: false, error: { code: 'NOT_YOUR_TURN', message: `You're playing as ${this.room.names[this.me]}.` } };
    }
    return this.send({ type: 'move', move });
  }

  /** Renames a seat for everyone in the room. */
  rename(seat: PlayerIndex, name: string): Promise<SubmitResult> {
    return this.send({ type: 'rename', seat, name });
  }

  /** Fetches the latest snapshot (e.g. after reconnecting). */
  async refresh(): Promise<void> {
    try {
      const latest = await this.transport.fetchRoom(this.roomId);
      if (latest) this.apply(latest);
    } catch {
      // offline: the next broadcast or reconnect catches up
    }
  }

  close() {
    this.stopListening();
    this.listeners.clear();
  }

  private async send(action: unknown): Promise<SubmitResult> {
    let result: RoomResult;
    try {
      result = await this.transport.submit({ roomId: this.roomId, version: this.room.version, action });
    } catch {
      return { ok: false, error: networkError };
    }
    if (result.ok) {
      this.apply(result.room);
      return { ok: true, value: undefined };
    }
    if (result.room) this.apply(result.room);
    const { code, message } = result.error;
    if (code === 'STALE') return { ok: false, error: { code: 'STALE', message } };
    if (code === 'BAD_REQUEST' || code === 'NOT_FOUND' || code === 'SERVER_ERROR') {
      return { ok: false, error: { code: 'SERVER', message } };
    }
    // Anything else is a rules error from the engine, passed through unchanged.
    return { ok: false, error: { code: code as MoveErrorCode, message } };
  }

  /** Takes a snapshot if it's newer than what we have. */
  private apply(snapshot: RoomSnapshot): boolean {
    if (snapshot.id !== this.roomId || snapshot.version <= this.room.version) return false;
    // A rename leaves the game as it was: keep the same state object, so screens that restart
    // the player's half-planned turn on every new state don't.
    const sameGame = JSON.stringify(snapshot.state) === JSON.stringify(this.room.state);
    this.room = sameGame ? { ...snapshot, state: this.room.state } : snapshot;
    for (const l of this.listeners) l(snapshot.state, snapshot.events);
    return true;
  }
}
