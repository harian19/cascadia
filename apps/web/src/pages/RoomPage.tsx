import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { PlayerIndex } from '@cascadia/core';
import type { RoomSnapshot } from '@cascadia/server';
import { OnlineGameClient } from '../client/OnlineGameClient.ts';
import { onlineAvailable } from '../client/onlineConfig.ts';
import { supabaseTransport } from '../client/supabaseTransport.ts';
import { defaultName } from '../state/playerNames.ts';
import { GameScreen } from './GamePage.tsx';
import type { GameNames } from './GamePage.tsx';

/** `?seat=N` (1-based), or `all` for everyone on this screen. Null = not chosen yet. */
function parseSeat(raw: string | null): PlayerIndex | 'all' | null {
  if (raw === 'all') return 'all';
  const n = Number(raw);
  return raw !== null && Number.isInteger(n) && n >= 1 && n <= 4 ? n - 1 : null;
}

/** The link friends open: the room, with no seat chosen. */
export function inviteLink(roomId: string): string {
  return `${location.origin}${location.pathname}#/room/${roomId}`;
}

/** `#/room/:roomId` → seat picker; `?seat=N` → the game, playing that seat. */
export function RoomPage() {
  const { roomId = '' } = useParams();
  const [params] = useSearchParams();
  const seat = parseSeat(params.get('seat'));
  if (!onlineAvailable) {
    return (
      <Notice title="Online play isn't set up">
        This copy of the game wasn't built with a server to connect to. <Link to="/">Play on one screen</Link> instead.
      </Notice>
    );
  }
  return <RoomLoader key={`${roomId}:${seat}`} roomId={roomId} seat={seat} />;
}

type Load = { status: 'loading' } | { status: 'missing' } | { status: 'error' } | { status: 'ready'; client: OnlineGameClient };

function RoomLoader({ roomId, seat }: { roomId: string; seat: PlayerIndex | 'all' | null }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let opened: OnlineGameClient | null = null;
    setLoad({ status: 'loading' });
    OnlineGameClient.open(supabaseTransport(), roomId, seat ?? 'all').then(
      (client) => {
        opened = client;
        if (cancelled) client?.close();
        else setLoad(client ? { status: 'ready', client } : { status: 'missing' });
      },
      () => !cancelled && setLoad({ status: 'error' }),
    );
    return () => {
      cancelled = true;
      opened?.close();
    };
  }, [roomId, seat, attempt]);

  if (load.status === 'loading') return <Notice title="Joining the game…" />;
  if (load.status === 'missing') {
    return (
      <Notice title="No such game">
        Check the link you were sent, or <Link to="/">start a new game</Link>.
      </Notice>
    );
  }
  if (load.status === 'error') {
    return (
      <Notice title="Couldn't reach the server">
        <button type="button" className="primary" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </Notice>
    );
  }
  const { client } = load;
  if (seat === null || (seat !== 'all' && seat >= client.getState().players.length)) {
    return <SeatPicker client={client} />;
  }
  return <RoomGame client={client} />;
}

/** Re-renders on every new snapshot of the room. */
function useRoom(client: OnlineGameClient): RoomSnapshot['state'] {
  return useSyncExternalStore(
    (cb) => client.subscribe(cb),
    () => client.getState(),
  );
}

/** Names change on renames, which keep the same state object, so they get their own store. */
function useRoomNames(client: OnlineGameClient): string[] {
  return useSyncExternalStore(
    (cb) => client.subscribe(cb),
    () => client.names,
  );
}

function RoomGame({ client }: { client: OnlineGameClient }) {
  const state = useRoom(client);
  const names = useRoomNames(client);
  const [renameError, setRenameError] = useState<string | null>(null);
  const rename = useCallback(
    (seat: number, name: string) => {
      setRenameError(null);
      void client.rename(seat as PlayerIndex, name).then((r) => {
        if (!r.ok) setRenameError(r.error.code === 'STALE' ? 'Someone else changed the game first. Try the rename again.' : r.error.message);
      });
    },
    [client],
  );
  const gameNames: GameNames = useMemo(
    () => ({
      names,
      typed: names.map((n, i) => (n === defaultName(i) ? '' : n)),
      rename,
      // Anyone with the link can play any seat, so anyone can rename any seat.
      canRename: () => true,
    }),
    [names, rename],
  );
  return (
    <GameScreen
      state={state}
      client={client}
      names={gameNames}
      headerExtra={
        <>
          <InviteButton roomId={client.roomId} />
          <Link className="button-link" to={`/room/${client.roomId}`}>
            Change seat
          </Link>
          {renameError && (
            <span className="error" role="alert">
              {renameError}
            </span>
          )}
        </>
      }
    />
  );
}

function SeatPicker({ client }: { client: OnlineGameClient }) {
  const state = useRoom(client);
  const names = useRoomNames(client);
  const finished = state.status === 'finished';
  return (
    <main className="home room-seats">
      <section className="hero">
        <h1>
          <Link to="/">Cascadia</Link>
        </h1>
        <p className="lede">{finished ? 'This game is over. Pick a seat to see the boards.' : 'Who are you playing as?'}</p>
        <ul className="seat-list">
          {names.map((name, i) => (
            <li key={i}>
              <Link className="button-link primary big" to={`/room/${client.roomId}?seat=${i + 1}`}>
                {name}
                {!finished && state.currentPlayer === i && <span className="seat-turn"> · to play</span>}
              </Link>
            </li>
          ))}
        </ul>
        <p className="muted small">
          Anyone with this game's link can play any seat. Open the link again on any device to come back.{' '}
          <Link to={`/room/${client.roomId}?seat=all`}>Everyone on this screen</Link>
        </p>
        <InviteBox roomId={client.roomId} />
      </section>
    </main>
  );
}

function useCopy(text: string) {
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setCopied('copied'),
      () => setCopied('failed'),
    );
  useEffect(() => {
    if (copied === 'idle') return;
    const t = window.setTimeout(() => setCopied('idle'), 2500);
    return () => window.clearTimeout(t);
  }, [copied]);
  return { copied, copy };
}

function InviteButton({ roomId }: { roomId: string }) {
  const link = inviteLink(roomId);
  const { copied, copy } = useCopy(link);
  return (
    <button type="button" onClick={copy} title={link}>
      {copied === 'copied' ? 'Link copied' : copied === 'failed' ? "Couldn't copy" : 'Copy invite link'}
    </button>
  );
}

/** The invite link as selectable text plus a copy button (for when the clipboard is blocked). */
function InviteBox({ roomId }: { roomId: string }) {
  const link = inviteLink(roomId);
  const { copied, copy } = useCopy(link);
  return (
    <div className="invite-box">
      <label className="name-label" htmlFor="invite-link">
        Invite link
      </label>
      <div className="invite-row">
        <input id="invite-link" type="text" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={copy}>
          {copied === 'copied' ? 'Copied' : copied === 'failed' ? "Couldn't copy" : 'Copy'}
        </button>
      </div>
    </div>
  );
}

function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="home room-seats">
      <section className="hero">
        <h1>
          <Link to="/">Cascadia</Link>
        </h1>
        <p className="lede">{title}</p>
        {children && <p>{children}</p>}
      </section>
    </main>
  );
}
