import { applyMove, createGame, toPublic } from '@cascadia/core';
import type { GameEvent, GameState, Move, PlayerCount, PublicGameState } from '@cascadia/core';

/**
 * Online rooms: create a game, apply a move or a rename. Pure logic; the database and the
 * Realtime channel are reached only through the `RoomStore` and `Publish` passed in, so this
 * runs the same in the Edge Function and in Node tests.
 *
 * There is no sign-in: anyone with a room's id can play any seat. The room id is random and
 * separate from the game's seed, and the full state (tile order, RNG) never leaves the server.
 */

export const MAX_NAME_LENGTH = 20;
export const ROOM_ID_BYTES = 16;
export const SEED_BYTES = 32;

/** What players see of a room. */
export interface RoomSnapshot {
  id: string;
  /** Goes up by one with every accepted move or rename. */
  version: number;
  names: string[];
  state: PublicGameState;
  /** Events from the move that produced this version (empty after a rename). */
  events: GameEvent[];
}

/** A room as the server holds it, with the secret full state. */
export interface StoredRoom {
  id: string;
  version: number;
  names: string[];
  state: GameState;
}

export interface RoomStore {
  insert(room: StoredRoom & { seed: string; publicState: PublicGameState }): Promise<void>;
  load(id: string): Promise<StoredRoom | null>;
  /** Saves the next version only if the room is still at `expectedVersion`. False if it isn't. */
  commit(
    id: string,
    expectedVersion: number,
    next: { names: string[]; state: GameState; publicState: PublicGameState; events: GameEvent[] },
  ): Promise<boolean>;
}

/** Sends a new snapshot to everyone watching the room. */
export type Publish = (snapshot: RoomSnapshot) => Promise<void>;

export interface Deps {
  store: RoomStore;
  publish: Publish;
  randomBytes: (n: number) => Uint8Array;
}

export type RoomErrorCode = 'BAD_REQUEST' | 'NOT_FOUND' | 'STALE' | (string & {});
export type RoomResult =
  | { ok: true; room: RoomSnapshot }
  /** On STALE, `room` is the current snapshot so the client can catch up straight away. */
  | { ok: false; error: { code: RoomErrorCode; message: string }; room?: RoomSnapshot };

const fail = (code: RoomErrorCode, message: string, room?: RoomSnapshot): RoomResult =>
  room ? { ok: false, error: { code, message }, room } : { ok: false, error: { code, message } };

export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();
}

const defaultName = (seat: number) => `Player ${seat + 1}`;

function cleanNames(raw: unknown, count: number): string[] {
  const list = Array.isArray(raw) ? raw : [];
  return Array.from({ length: count }, (_, i) => {
    const v = list[i];
    return (typeof v === 'string' && cleanName(v)) || defaultName(i);
  });
}

/** URL-safe base64 without padding. */
export function base64url(bytes: Uint8Array): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6));
    for (let c = 0; c < chars; c++) out += abc[(n >> (18 - 6 * c)) & 63];
  }
  return out;
}

/** A room id looks like what `base64url(16 bytes)` produces. */
export const isRoomId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{22}$/.test(v);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function snapshot(room: StoredRoom, events: GameEvent[] = []): RoomSnapshot {
  return { id: room.id, version: room.version, names: room.names, state: toPublic(room.state), events };
}

/** `{ playerCount, names? }` → a new room. */
export async function createRoom(deps: Deps, input: unknown): Promise<RoomResult> {
  if (!isObject(input)) return fail('BAD_REQUEST', 'Expected a JSON object');
  const count = input.playerCount;
  if (count !== 2 && count !== 3 && count !== 4) return fail('BAD_REQUEST', 'playerCount must be 2, 3 or 4');

  const id = base64url(deps.randomBytes(ROOM_ID_BYTES));
  const seed = base64url(deps.randomBytes(SEED_BYTES));
  const state = createGame(seed, count as PlayerCount);
  const room: StoredRoom = { id, version: 0, names: cleanNames(input.names, count), state };
  await deps.store.insert({ ...room, seed, publicState: toPublic(state) });
  return { ok: true, room: snapshot(room) };
}

/**
 * `{ roomId, version, action }`, where action is `{ type: 'move', move }` or
 * `{ type: 'rename', seat, name }`. `version` is the version the player was looking at.
 */
export async function submitMove(deps: Deps, input: unknown): Promise<RoomResult> {
  if (!isObject(input)) return fail('BAD_REQUEST', 'Expected a JSON object');
  const { roomId, version, action } = input;
  if (!isRoomId(roomId)) return fail('BAD_REQUEST', 'Bad room id');
  if (!Number.isInteger(version)) return fail('BAD_REQUEST', 'version must be an integer');
  if (!isObject(action)) return fail('BAD_REQUEST', 'Missing action');

  const room = await deps.store.load(roomId);
  if (!room) return fail('NOT_FOUND', 'No such room');
  if (version !== room.version) {
    return fail('STALE', 'Someone else moved first, so your view was updated. Try again.', snapshot(room));
  }

  let names = room.names;
  let state = room.state;
  let events: GameEvent[] = [];
  if (action.type === 'move') {
    let result: ReturnType<typeof applyMove>;
    try {
      result = applyMove(room.state, action.move as Move);
    } catch {
      return fail('BAD_REQUEST', 'Malformed move');
    }
    if (!result.ok) return fail(result.error.code, result.error.message);
    state = result.value.state;
    events = result.value.events;
  } else if (action.type === 'rename') {
    const { seat, name } = action;
    if (!Number.isInteger(seat) || (seat as number) < 0 || (seat as number) >= room.names.length) {
      return fail('BAD_REQUEST', 'Bad seat');
    }
    if (typeof name !== 'string') return fail('BAD_REQUEST', 'name must be a string');
    names = room.names.map((n, i) => (i === seat ? cleanName(name) || defaultName(i) : n));
  } else {
    return fail('BAD_REQUEST', 'Unknown action');
  }

  const publicState = toPublic(state);
  const saved = await deps.store.commit(room.id, room.version, { names, state, publicState, events });
  if (!saved) {
    const latest = await deps.store.load(room.id);
    return latest
      ? fail('STALE', 'Someone else moved first, so your view was updated. Try again.', snapshot(latest))
      : fail('NOT_FOUND', 'No such room');
  }
  const next: RoomSnapshot = { id: room.id, version: room.version + 1, names, state: publicState, events };
  // Players who miss this catch up from get_room, so a failed broadcast doesn't fail the move.
  await deps.publish(next).catch(() => {});
  return { ok: true, room: next };
}
