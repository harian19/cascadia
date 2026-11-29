import { createClient } from '@supabase/supabase-js';
import type { RoomResult, RoomSnapshot } from '@cascadia/server';
import type { RoomTransport } from './OnlineGameClient.ts';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

/** True when this build was given a Supabase project to talk to. */
export const onlineAvailable = Boolean(url && key);

let transport: RoomTransport | null = null;

/**
 * The Supabase connection, made on first use. Uses only the public key: there is no sign-in,
 * players read rooms through get_room() and write through the Edge Functions.
 */
export function supabaseTransport(): RoomTransport {
  if (transport) return transport;
  if (!url || !key) throw new Error('Online play is not configured (VITE_SUPABASE_URL / key missing).');
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  async function call(fn: string, body: Record<string, unknown>): Promise<RoomResult> {
    const { data, error } = await sb.functions.invoke<RoomResult>(fn, { body });
    if (!error) return data!;
    // A 4xx/5xx from our function still carries a RoomResult body; anything else is the network.
    const res = (error as { context?: unknown }).context;
    if (res instanceof Response) {
      try {
        return (await res.json()) as RoomResult;
      } catch {
        // fall through
      }
    }
    throw error;
  }

  transport = {
    async fetchRoom(roomId) {
      const { data, error } = await sb.rpc('get_room', { p_id: roomId });
      if (error) throw error;
      return (data as RoomSnapshot | null) ?? null;
    },
    createRoom: (body) => call('create-room', body),
    submit: (body) => call('submit-move', body),
    listen(roomId, onSnapshot, onConnected) {
      const channel = sb
        .channel(`room:${roomId}`)
        .on('broadcast', { event: 'room' }, ({ payload }) => onSnapshot(payload as RoomSnapshot))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') onConnected();
        });
      return () => void sb.removeChannel(channel);
    },
  };
  return transport;
}
