import { createClient } from '@supabase/supabase-js';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { RoomResult, RoomSnapshot } from '@cascadia/server';
import type { RoomTransport } from './OnlineGameClient.ts';

import { SUPABASE_KEY as key, SUPABASE_URL as url } from './onlineConfig.ts';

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

  type Listener = { onSnapshot: (s: RoomSnapshot) => void; onConnected: () => void };
  const rooms = new Map<string, { channel: RealtimeChannel; listeners: Set<Listener> }>();

  transport = {
    async fetchRoom(roomId) {
      const { data, error } = await sb.rpc('get_room', { p_id: roomId });
      if (error) throw error;
      return (data as RoomSnapshot | null) ?? null;
    },
    createRoom: (body) => call('create-room', body),
    submit: (body) => call('submit-move', body),
    listen(roomId, onSnapshot, onConnected) {
      // supabase-js hands back the same channel object for the same topic, so removing it for
      // one listener would silence every other listener on that room (e.g. the seat picker
      // closing just as the game screen opens). Share one channel per room and remove it only
      // when its last listener stops.
      let room = rooms.get(roomId);
      if (!room) {
        const listeners = new Set<Listener>();
        const channel = sb
          .channel(`room:${roomId}`)
          .on('broadcast', { event: 'room' }, ({ payload }) => listeners.forEach((l) => l.onSnapshot(payload as RoomSnapshot)))
          .subscribe((status) => {
            if (status === 'SUBSCRIBED') listeners.forEach((l) => l.onConnected());
          });
        room = { channel, listeners };
        rooms.set(roomId, room);
      }
      const listener: Listener = { onSnapshot, onConnected };
      room.listeners.add(listener);
      // Already connected: nothing will say so again, so catch up now.
      if (room.channel.state === 'joined') queueMicrotask(onConnected);
      const current = room;
      return () => {
        current.listeners.delete(listener);
        if (current.listeners.size === 0 && rooms.get(roomId) === current) {
          rooms.delete(roomId);
          void sb.removeChannel(current.channel);
        }
      };
    },
  };
  return transport;
}
