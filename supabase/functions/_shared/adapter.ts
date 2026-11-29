// Connects @cascadia/server's pure room logic to this Supabase project: the database through
// the service-role-only RPC functions, and players through a Realtime broadcast per room.
import type { Deps, RoomResult, RoomSnapshot, RoomStore } from '@cascadia/server';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${fn} failed: ${res.status} ${await res.text()}`);
  const text = await res.text(); // empty (204) for functions returning void
  return (text ? JSON.parse(text) : undefined) as T;
}

const store: RoomStore = {
  async insert(room) {
    await rpc('create_room', {
      p_id: room.id,
      p_player_count: room.names.length,
      p_names: room.names,
      p_public_state: room.publicState,
      p_seed: room.seed,
      p_state: room.state,
    });
  },
  load: (id) => rpc('load_room', { p_id: id }),
  commit: (id, expectedVersion, next) =>
    rpc('commit_move', {
      p_id: id,
      p_expected_version: expectedVersion,
      p_names: next.names,
      p_public_state: next.publicState,
      p_events: next.events,
      p_state: next.state,
    }),
};

/** Clients listen on channel `room:<id>` for event `room`. */
export const roomTopic = (id: string) => `room:${id}`;

async function publish(snapshot: RoomSnapshot) {
  const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ messages: [{ topic: roomTopic(snapshot.id), event: 'room', payload: snapshot, private: false }] }),
  });
  if (!res.ok) {
    const err = new Error(`broadcast failed: ${res.status} ${await res.text()}`);
    console.error(err); // the move still counts: players catch up from get_room
    throw err;
  }
}

export const deps: Deps = { store, publish, randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)) };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** A POST endpoint that takes JSON and answers with a RoomResult (HTTP 200 for game errors too). */
export function serveRoomAction(handle: (deps: Deps, input: unknown) => Promise<RoomResult>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return json({ ok: false, error: { code: 'BAD_REQUEST', message: 'POST only' } }, 405);
    let input: unknown;
    try {
      input = await req.json();
    } catch {
      return json({ ok: false, error: { code: 'BAD_REQUEST', message: 'Body must be JSON' } }, 400);
    }
    try {
      return json(await handle(deps, input));
    } catch (e) {
      console.error(e);
      return json({ ok: false, error: { code: 'SERVER_ERROR', message: 'Something went wrong on the server' } }, 500);
    }
  });
}
