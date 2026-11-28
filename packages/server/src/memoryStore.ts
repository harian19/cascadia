import type { RoomStore, StoredRoom } from './rooms.ts';

/** An in-memory RoomStore, for tests. `rows` is exposed so tests can look inside. */
export function memoryStore() {
  const rows = new Map<string, StoredRoom & { seed: string }>();
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const store: RoomStore = {
    async insert({ id, version, names, state, seed }) {
      if (rows.has(id)) throw new Error('duplicate room id');
      rows.set(id, copy({ id, version, names, state, seed }));
    },
    async load(id) {
      const row = rows.get(id);
      return row ? copy({ id: row.id, version: row.version, names: row.names, state: row.state }) : null;
    },
    async commit(id, expectedVersion, next) {
      const row = rows.get(id);
      if (!row || row.version !== expectedVersion) return false;
      rows.set(id, copy({ ...row, version: row.version + 1, names: next.names, state: next.state }));
      return true;
    },
  };
  return { store, rows };
}
