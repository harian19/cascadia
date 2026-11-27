import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  TURNS_PER_PLAYER,
  legalTileHexes,
  legalTokenHexes,
  overpopulatedWildlife,
  score,
} from '@cascadia/core';
import type { GameState, Hex, Move, PublicGameState, Rotation, SlotIndex } from '@cascadia/core';
import { LocalGameClient } from '../client/LocalGameClient.ts';
import type { GameClient } from '../client/GameClient.ts';
import { Board } from '../ui/Board.tsx';
import { Market } from '../ui/Market.tsx';
import type { MarketMode } from '../ui/Market.tsx';
import { ScoreSheet } from '../ui/ScoreSheet.tsx';
import { Icon } from '../ui/Icon.tsx';

const STORAGE_PREFIX = 'cascadia:local:';

/** Restores a hot-seat game from this tab's sessionStorage so a refresh doesn't lose it. */
function openLocalGame(seed: string): LocalGameClient {
  const key = STORAGE_PREFIX + seed;
  const save = (state: GameState) => {
    try {
      sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      // storage unavailable: the game still works, it just won't survive a refresh
    }
  };
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) return new LocalGameClient(JSON.parse(saved) as GameState, save);
  } catch {
    // fall through to a new game
  }
  return LocalGameClient.create(seed, 2, save);
}

interface Draft {
  mode: MarketMode;
  tileSlot: SlotIndex | null;
  tokenSlot: SlotIndex | null;
  tileAt: Hex | null;
  rotation: Rotation;
  tokenAt: Hex | null;
  declineToken: boolean;
  wipeSelection: SlotIndex[];
}

const EMPTY_DRAFT: Draft = {
  mode: 'pair',
  tileSlot: null,
  tokenSlot: null,
  tileAt: null,
  rotation: 0,
  tokenAt: null,
  declineToken: false,
  wipeSelection: [],
};

const playerName = (seat: number) => `Player ${seat + 1}`;

export function GamePage() {
  const { seed = 'default' } = useParams();
  const client: GameClient = useMemo(() => openLocalGame(seed), [seed]);
  const state = useSyncExternalStore(
    (cb) => client.subscribe(cb),
    () => client.getState(),
  );
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(EMPTY_DRAFT);
    setError(null);
  }, [client]);

  if (!state) return <p>Loading…</p>;
  return <Game state={state} client={client} draft={draft} setDraft={setDraft} error={error} setError={setError} />;
}

interface GameProps {
  state: PublicGameState;
  client: GameClient;
  draft: Draft;
  setDraft: (d: Draft | ((d: Draft) => Draft)) => void;
  error: string | null;
  setError: (e: string | null) => void;
}

function Game({ state, client, draft, setDraft, error, setError }: GameProps) {
  const seat = state.currentPlayer;
  const board = state.players[seat]!;
  const names = state.players.map((_, i) => playerName(i));
  const finished = state.status === 'finished';

  const tileId = draft.tileSlot !== null ? state.market[draft.tileSlot].tileId : null;
  const wildlife = draft.tokenSlot !== null ? state.market[draft.tokenSlot].token : null;
  const picked = tileId !== null && wildlife !== null;
  const tileTargets = picked ? legalTileHexes(board) : [];
  const tokenTargets =
    picked && draft.tileAt ? legalTokenHexes(board, wildlife, { at: draft.tileAt, tileId }) : [];
  const stage: 'pick' | 'tile' | 'token' | 'confirm' = !picked
    ? 'pick'
    : !draft.tileAt
      ? 'tile'
      : !draft.tokenAt && !draft.declineToken
        ? 'token'
        : 'confirm';

  const send = async (move: Move) => {
    const result = await client.submit(move);
    if (result.ok) {
      setDraft(EMPTY_DRAFT);
      setError(null);
    } else {
      setError(result.error.message);
    }
  };

  const rotate = (by: 1 | -1) =>
    setDraft((d) => ({ ...d, rotation: (((d.rotation + by) % 6) + 6) % 6 as Rotation }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') rotate(e.shiftKey ? -1 : 1);
      if (e.key === 'Escape') setDraft(EMPTY_DRAFT);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const canOverpopulationWipe =
    !finished &&
    stage === 'pick' &&
    draft.mode === 'pair' &&
    overpopulatedWildlife(state.market) !== null &&
    !state.turn.overpopulationWipeUsed &&
    state.turn.natureSpentThisTurn === 0;
  const hasNature = board.natureTokens > 0;

  const confirmTurn = () => {
    if (!picked || !draft.tileAt || draft.tileSlot === null || draft.tokenSlot === null) return;
    void send({
      type: 'takeTurn',
      by: seat,
      pick:
        draft.mode === 'naturePick'
          ? { kind: 'nature', tileSlot: draft.tileSlot, tokenSlot: draft.tokenSlot }
          : { kind: 'pair', slot: draft.tileSlot },
      tile: { at: draft.tileAt, rotation: draft.rotation },
      token: draft.tokenAt ? { at: draft.tokenAt } : null,
    });
  };

  const instructions: Record<typeof stage, string> = {
    pick:
      draft.mode === 'naturePick'
        ? 'Nature token: choose any tile and any token (from different slots).'
        : draft.mode === 'natureWipe'
          ? 'Nature token: choose the tokens to replace, then press "Replace selected".'
          : 'Choose a tile + token pair from the market.',
    tile: 'Click a highlighted space to place the tile. Rotate with the buttons or R / Shift+R.',
    token: tokenTargets.length
      ? `Click a highlighted tile to place the ${wildlife}, or return it to the bag.`
      : `No tile can take the ${wildlife}: it goes back to the bag.`,
    confirm: 'Check your placement, then confirm the turn.',
  };

  return (
    <main className="game">
      <header className="game-header">
        <h1>
          <Link to="/">Cascadia</Link> <span className="muted">· local game</span>
        </h1>
        <p className="status" aria-live="polite">
          {finished ? 'Game over' : `${names[seat]}'s turn`} · tiles left: {state.tilesRemaining} ·{' '}
          {names.map((n, i) => `${n}: ${state.turnsTaken[i]}/${TURNS_PER_PLAYER}`).join(' · ')}
        </p>
      </header>

      {finished ? (
        <ScoreSheet result={score(state)} names={names} />
      ) : (
        <section className="turn" aria-label="Your turn">
          <Market
            market={state.market}
            mode={draft.mode}
            tileSlot={draft.tileSlot}
            tokenSlot={draft.tokenSlot}
            wipeSelection={draft.wipeSelection}
            disabled={false}
            onPickPair={(slot) => setDraft({ ...EMPTY_DRAFT, tileSlot: slot, tokenSlot: slot })}
            onPickTile={(slot) =>
              setDraft((d) => ({ ...d, tileSlot: slot, tokenSlot: d.tokenSlot === slot ? null : d.tokenSlot, tileAt: null, tokenAt: null, declineToken: false }))
            }
            onPickToken={(slot) =>
              setDraft((d) => (d.tileSlot === slot ? d : { ...d, tokenSlot: slot, tokenAt: null, declineToken: false }))
            }
            onToggleWipe={(slot) =>
              setDraft((d) => ({
                ...d,
                wipeSelection: d.wipeSelection.includes(slot)
                  ? d.wipeSelection.filter((s) => s !== slot)
                  : [...d.wipeSelection, slot],
              }))
            }
          />

          <p className="instructions">{instructions[stage]}</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <div className="actions">
            {canOverpopulationWipe && (
              <button type="button" onClick={() => void send({ type: 'overpopulationWipe', by: seat })}>
                Replace the 3 matching tokens
              </button>
            )}
            {stage === 'pick' && draft.mode === 'pair' && hasNature && (
              <>
                <button type="button" onClick={() => setDraft({ ...EMPTY_DRAFT, mode: 'naturePick' })}>
                  Nature token: take any tile + token
                </button>
                <button type="button" onClick={() => setDraft({ ...EMPTY_DRAFT, mode: 'natureWipe' })}>
                  Nature token: replace tokens
                </button>
              </>
            )}
            {draft.mode === 'natureWipe' && (
              <button
                type="button"
                disabled={draft.wipeSelection.length === 0}
                onClick={() => void send({ type: 'natureWipe', by: seat, slots: draft.wipeSelection })}
              >
                Replace selected ({draft.wipeSelection.length})
              </button>
            )}
            {draft.tileAt && (
              <>
                <button type="button" onClick={() => rotate(-1)} aria-label="Rotate tile anticlockwise">
                  ⟲ Rotate
                </button>
                <button type="button" onClick={() => rotate(1)} aria-label="Rotate tile clockwise">
                  Rotate ⟳
                </button>
              </>
            )}
            {stage === 'token' && (
              <button type="button" onClick={() => setDraft((d) => ({ ...d, declineToken: true }))}>
                Return {wildlife ? <Icon name={wildlife} label={wildlife} /> : 'token'} to the bag
              </button>
            )}
            {stage === 'confirm' && (
              <button type="button" className="primary" onClick={confirmTurn}>
                Confirm turn
              </button>
            )}
            {(draft.mode !== 'pair' || stage !== 'pick') && (
              <button type="button" onClick={() => setDraft(EMPTY_DRAFT)}>
                Cancel
              </button>
            )}
          </div>
        </section>
      )}

      <section className="boards" aria-label="Player areas">
        {state.players.map((p, i) => {
          const active = !finished && i === seat;
          return (
            <div key={i} className={`player ${active ? 'active' : ''}`}>
              <h2>
                {names[i]} <span className="muted">· <Icon name="nature" /> nature tokens: {p.natureTokens}</span>
              </h2>
              <div className="board-scroll">
                <Board
                  board={p}
                  label={`${names[i]}'s area`}
                  size={active ? 32 : 22}
                  targets={active ? (stage === 'tile' ? tileTargets : stage === 'token' ? tokenTargets : []) : []}
                  targetKind={stage === 'token' ? 'token' : 'tile'}
                  onTarget={(h) =>
                    setDraft((d) =>
                      stage === 'token' ? { ...d, tokenAt: h } : { ...d, tileAt: h, tokenAt: null, declineToken: false },
                    )
                  }
                  pendingTile={active && draft.tileAt && tileId ? { at: draft.tileAt, tileId, rotation: draft.rotation } : null}
                  pendingToken={active && draft.tokenAt && wildlife ? { at: draft.tokenAt, wildlife } : null}
                />
              </div>
            </div>
          );
        })}
      </section>
    </main>
  );
}
