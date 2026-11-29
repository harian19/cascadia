import { describe, expect, it } from 'vitest';
import { createRandomBot } from '@cascadia/core/testing';
import { createRoom, submitMove } from '@cascadia/server';
import type { Deps, RoomSnapshot, RoomStore, StoredRoom } from '@cascadia/server';
import { OnlineGameClient } from './OnlineGameClient.ts';
import type { RoomTransport } from './OnlineGameClient.ts';

/** A fake server: the real room logic over an in-memory store, with a fake broadcast channel. */
function fakeServer() {
  const rows = new Map<string, StoredRoom>();
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const store: RoomStore = {
    async insert({ id, version, names, state }) {
      rows.set(id, copy({ id, version, names, state }));
    },
    async load(id) {
      return rows.has(id) ? copy(rows.get(id)!) : null;
    },
    async commit(id, expected, next) {
      const row = rows.get(id);
      if (!row || row.version !== expected) return false;
      rows.set(id, copy({ id, version: expected + 1, names: next.names, state: next.state }));
      return true;
    },
  };
  const watchers = new Set<(s: RoomSnapshot) => void>();
  let n = 0;
  const deps: Deps = {
    store,
    publish: async (s) => watchers.forEach((w) => w(copy(s))),
    randomBytes: (len) => Uint8Array.from({ length: len }, () => n++ & 255),
  };
  let online = true;
  const connected = new Set<() => void>();
  const transport: RoomTransport = {
    async fetchRoom(id) {
      if (!online) throw new Error('offline');
      const row = rows.get(id);
      if (!row) return null;
      // Same shape get_room returns.
      const { toPublic } = await import('@cascadia/core');
      return copy({ id, version: row.version, names: row.names, state: toPublic(row.state), events: [] });
    },
    async createRoom(body) {
      return createRoom(deps, body);
    },
    async submit(body) {
      if (!online) throw new Error('offline');
      return submitMove(deps, copy(body));
    },
    listen(_id, onSnapshot, onConnected) {
      watchers.add(onSnapshot);
      connected.add(onConnected);
      return () => {
        watchers.delete(onSnapshot);
        connected.delete(onConnected);
      };
    },
  };
  return {
    transport,
    deps,
    setOnline: (v: boolean) => (online = v),
    reconnect: () => connected.forEach((c) => c()),
    watcherCount: () => watchers.size,
    /** Lets a broadcast be withheld, as if the connection dropped it. */
    muted: (fn: () => Promise<unknown>) => {
      const saved = new Set(watchers);
      watchers.clear();
      return fn().finally(() => saved.forEach((w) => watchers.add(w)));
    },
  };
}

async function twoPlayers() {
  const server = fakeServer();
  const made = await server.transport.createRoom({ playerCount: 2, names: ['Ana', 'Ben'] });
  if (!made.ok) throw new Error('create failed');
  const ana = (await OnlineGameClient.open(server.transport, made.room.id, 0))!;
  const ben = (await OnlineGameClient.open(server.transport, made.room.id, 1))!;
  return { server, ana, ben, id: made.room.id };
}

describe('OnlineGameClient', () => {
  it('opens a room, or returns null for an unknown one', async () => {
    const { server, ana } = await twoPlayers();
    expect(ana.version).toBe(0);
    expect(ana.names).toEqual(['Ana', 'Ben']);
    expect(ana.getState().players).toHaveLength(2);
    expect(await OnlineGameClient.open(server.transport, 'Z'.repeat(22), 0)).toBeNull();
  });

  it("sends a move and both players see it", async () => {
    const { ana, ben } = await twoPlayers();
    const seen: number[] = [];
    ben.subscribe((s) => seen.push(s.turnsTaken[0]!));
    const bot = createRandomBot('m');
    let move = bot.nextMove(ana.getState());
    while (move.type !== 'takeTurn') {
      expect((await ana.submit(move)).ok).toBe(true);
      move = bot.nextMove(ana.getState());
    }
    expect(await ana.submit(move)).toEqual({ ok: true, value: undefined });
    expect(ana.getState().turnsTaken).toEqual([1, 0]);
    expect(ben.version).toBe(ana.version);
    expect(seen.at(-1)).toBe(1);
  });

  it("refuses to play another seat's move locally", async () => {
    const { ana, ben } = await twoPlayers();
    const move = createRandomBot('x').nextMove(ana.getState());
    const res = await ben.submit(move);
    expect(res).toMatchObject({ ok: false, error: { code: 'NOT_YOUR_TURN' } });
  });

  it('passes rules errors through', async () => {
    const { server, ana } = await twoPlayers();
    const all = (await OnlineGameClient.open(server.transport, ana.roomId, 'all'))!;
    const move = { ...createRandomBot('x').nextMove(all.getState()), by: 1 as const };
    expect(await all.submit(move)).toMatchObject({ ok: false, error: { code: 'NOT_YOUR_TURN' } });
  });

  it('on STALE, takes the newer room and says so', async () => {
    const { server, ana, ben } = await twoPlayers();
    // Ben renames, but Ana never hears the broadcast.
    await server.muted(() => ben.rename(1, 'Benny'));
    expect(ana.version).toBe(0);
    const res = await ana.rename(0, 'Anna');
    expect(res).toMatchObject({ ok: false, error: { code: 'STALE' } });
    expect(ana.version).toBe(1);
    expect(ana.names).toEqual(['Ana', 'Benny']);
    expect((await ana.rename(0, 'Anna')).ok).toBe(true);
    expect(ben.names).toEqual(['Anna', 'Benny']);
  });

  it('catches up on reconnect, and ignores old or repeated snapshots', async () => {
    const { server, ana, ben } = await twoPlayers();
    await server.muted(() => ben.rename(1, 'B2'));
    const before = ana.version;
    server.reconnect();
    await new Promise((r) => setTimeout(r, 0));
    expect(ana.version).toBe(before + 1);
    expect(ana.names[1]).toBe('B2');
    let calls = 0;
    ana.subscribe(() => calls++);
    await ana.refresh(); // same version again
    expect(calls).toBe(0);
  });

  it('reports network failures without changing anything', async () => {
    const { server, ana } = await twoPlayers();
    server.setOnline(false);
    const res = await ana.rename(0, 'X');
    expect(res).toMatchObject({ ok: false, error: { code: 'NETWORK' } });
    await ana.refresh(); // doesn't throw
    expect(ana.names[0]).toBe('Ana');
  });

  it('keeps the same state object after a rename, so a planned turn survives', async () => {
    const { ana, ben } = await twoPlayers();
    const before = ana.getState();
    await ben.rename(1, 'Benny');
    expect(ana.names[1]).toBe('Benny');
    expect(ana.getState()).toBe(before);
  });

  it('stops listening on close', async () => {
    const { server, ana, ben } = await twoPlayers();
    expect(server.watcherCount()).toBe(2);
    ana.close();
    ben.close();
    expect(server.watcherCount()).toBe(0);
  });
});
