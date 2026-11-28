import { describe, expect, it } from 'vitest';
import { createRandomBot } from '@cascadia/core/testing';
import { base64url, createRoom, submitMove } from './rooms.ts';
import type { Deps, RoomSnapshot } from './rooms.ts';
import { memoryStore } from './memoryStore.ts';

function setup() {
  const { store, rows } = memoryStore();
  const published: RoomSnapshot[] = [];
  let counter = 0;
  const deps: Deps = {
    store,
    publish: async (s) => {
      published.push(s);
    },
    // Deterministic "random" bytes: different on every call.
    randomBytes: (n) => Uint8Array.from({ length: n }, (_, i) => (counter++ * 31 + i * 7) & 255),
  };
  return { deps, rows, published };
}

async function newRoom(deps: Deps, names?: unknown) {
  const res = await createRoom(deps, { playerCount: 2, names });
  if (!res.ok) throw new Error(res.error.message);
  return res.room;
}

describe('base64url', () => {
  it('encodes without padding', () => {
    expect(base64url(new Uint8Array([0xff, 0xee, 0xdd]))).toBe('_-7d');
    expect(base64url(new Uint8Array(16))).toHaveLength(22);
  });
});

describe('createRoom', () => {
  it('creates a game with a room id separate from the seed, and hides the secrets', async () => {
    const { deps, rows } = setup();
    const room = await newRoom(deps, ['  Ana  ', '']);
    expect(room.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(room.version).toBe(0);
    expect(room.names).toEqual(['Ana', 'Player 2']);
    expect(room.state.players).toHaveLength(2);
    expect(room.state).not.toHaveProperty('tileStack');
    expect(room.state).not.toHaveProperty('rng');
    const row = rows.get(room.id)!;
    expect(row.seed).toHaveLength(43);
    expect(row.seed).not.toContain(room.id);
  });

  it('rejects bad player counts', async () => {
    const { deps } = setup();
    for (const playerCount of [1, 5, '2', undefined]) {
      const res = await createRoom(deps, { playerCount });
      expect(res.ok).toBe(false);
    }
    expect((await createRoom(deps, null)).ok).toBe(false);
  });
});

describe('submitMove', () => {
  it('applies a legal move, bumps the version and publishes it', async () => {
    const { deps, published } = setup();
    const room = await newRoom(deps);
    const move = createRandomBot('t').nextMove(room.state);
    const res = await submitMove(deps, { roomId: room.id, version: 0, action: { type: 'move', move } });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.room.version).toBe(1);
    expect(res.room.state).not.toHaveProperty('tileStack');
    expect(published).toEqual([res.room]);
  });

  it('plays a whole game through the store', async () => {
    const { deps } = setup();
    let room = await newRoom(deps);
    const bot = createRandomBot('whole');
    while (room.state.status === 'playing') {
      const res = await submitMove(deps, {
        roomId: room.id,
        version: room.version,
        action: { type: 'move', move: bot.nextMove(room.state) },
      });
      if (!res.ok) throw new Error(res.error.message);
      room = res.room;
    }
    expect(room.state.turnsTaken).toEqual([20, 20]);
  });

  it('returns rule errors without saving', async () => {
    const { deps, published } = setup();
    const room = await newRoom(deps);
    const move = { ...createRandomBot('t').nextMove(room.state), by: 1 };
    const res = await submitMove(deps, { roomId: room.id, version: 0, action: { type: 'move', move } });
    expect(res).toMatchObject({ ok: false, error: { code: 'NOT_YOUR_TURN' } });
    expect(published).toEqual([]);
    const again = await submitMove(deps, { roomId: room.id, version: 0, action: { type: 'rename', seat: 0, name: 'A' } });
    expect(again.ok && again.room.version).toBe(1);
  });

  it('refuses a move made from an old version, and hands back the current room', async () => {
    const { deps } = setup();
    const room = await newRoom(deps);
    await submitMove(deps, { roomId: room.id, version: 0, action: { type: 'rename', seat: 1, name: 'Ben' } });
    const move = createRandomBot('t').nextMove(room.state);
    const res = await submitMove(deps, { roomId: room.id, version: 0, action: { type: 'move', move } });
    expect(res).toMatchObject({ ok: false, error: { code: 'STALE' }, room: { version: 1, names: ['Player 1', 'Ben'] } });
  });

  it('refuses when another write lands between load and commit', async () => {
    const { deps } = setup();
    const room = await newRoom(deps);
    const realLoad = deps.store.load;
    deps.store.load = async (id) => {
      const loaded = await realLoad(id);
      deps.store.load = realLoad;
      // Someone else commits right after we loaded.
      await submitMove(deps, { roomId: id, version: 0, action: { type: 'rename', seat: 0, name: 'Fast' } });
      return loaded;
    };
    const res = await submitMove(deps, { roomId: room.id, version: 0, action: { type: 'rename', seat: 0, name: 'Slow' } });
    expect(res).toMatchObject({ ok: false, error: { code: 'STALE' }, room: { version: 1, names: ['Fast', 'Player 2'] } });
  });

  it('renames a seat, cleaning the name', async () => {
    const { deps } = setup();
    const room = await newRoom(deps);
    const res = await submitMove(deps, {
      roomId: room.id,
      version: 0,
      action: { type: 'rename', seat: 1, name: '  Benedict   the  Very Long Name ' },
    });
    expect(res.ok && res.room.names).toEqual(['Player 1', 'Benedict the Very Lo']);
    const blank = await submitMove(deps, { roomId: room.id, version: 1, action: { type: 'rename', seat: 1, name: ' ' } });
    expect(blank.ok && blank.room.names).toEqual(['Player 1', 'Player 2']);
  });

  it('rejects malformed requests', async () => {
    const { deps } = setup();
    const room = await newRoom(deps);
    const bad: unknown[] = [
      null,
      { roomId: 'short', version: 0, action: { type: 'rename', seat: 0, name: 'x' } },
      { roomId: room.id, version: '0', action: { type: 'rename', seat: 0, name: 'x' } },
      { roomId: room.id, version: 0 },
      { roomId: room.id, version: 0, action: { type: 'explode' } },
      { roomId: room.id, version: 0, action: { type: 'rename', seat: 2, name: 'x' } },
      { roomId: room.id, version: 0, action: { type: 'rename', seat: 0, name: 5 } },
      { roomId: room.id, version: 0, action: { type: 'move', move: { type: 'takeTurn', by: 0 } } },
      { roomId: room.id, version: 0, action: { type: 'move', move: null } },
    ];
    for (const input of bad) {
      const res = await submitMove(deps, input);
      expect(res.ok, JSON.stringify(input)).toBe(false);
    }
    const missing = await submitMove(deps, { roomId: 'A'.repeat(22), version: 0, action: { type: 'rename', seat: 0, name: 'x' } });
    expect(missing).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});
