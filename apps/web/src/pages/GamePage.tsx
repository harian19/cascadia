import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import type { Dispatch } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TURNS_PER_PLAYER, overpopulatedWildlife, score } from '@cascadia/core';
import type { GameState, Move, PublicGameState } from '@cascadia/core';
import { LocalGameClient } from '../client/LocalGameClient.ts';
import type { GameClient } from '../client/GameClient.ts';
import { EMPTY_DRAFT, describeDraft, draftReducer, draftToMove } from '../state/turnDraft.ts';
import type { Draft, DraftAction } from '../state/turnDraft.ts';
import { Board } from '../ui/Board.tsx';
import { Market } from '../ui/Market.tsx';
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

const playerName = (seat: number) => `Player ${seat + 1}`;

export function GamePage() {
  const { seed = 'default' } = useParams();
  const client: GameClient = useMemo(() => openLocalGame(seed), [seed]);
  const state = useSyncExternalStore(
    (cb) => client.subscribe(cb),
    () => client.getState(),
  );
  const [draft, dispatch] = useReducer(draftReducer, EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dispatch({ type: 'reset' });
    setError(null);
  }, [client]);

  if (!state) return <p>Loading…</p>;
  return <Game state={state} client={client} draft={draft} dispatch={dispatch} error={error} setError={setError} />;
}

interface GameProps {
  state: PublicGameState;
  client: GameClient;
  draft: Draft;
  dispatch: Dispatch<DraftAction>;
  error: string | null;
  setError: (e: string | null) => void;
}

function Game({ state, client, draft, dispatch, error, setError }: GameProps) {
  const seat = state.currentPlayer;
  const board = state.players[seat]!;
  const names = state.players.map((_, i) => playerName(i));
  const finished = state.status === 'finished';
  const { stage, tileId, wildlife, tileTargets, tokenTargets } = describeDraft(draft, state);

  const send = async (move: Move) => {
    const result = await client.submit(move);
    if (result.ok) {
      dispatch({ type: 'reset' });
      setError(null);
    } else {
      setError(result.error.message);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') dispatch({ type: 'rotate', by: e.shiftKey ? -1 : 1 });
      if (e.key === 'Escape') dispatch({ type: 'reset' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  const canOverpopulationWipe =
    !finished &&
    stage === 'pick' &&
    draft.mode === 'pair' &&
    overpopulatedWildlife(state.market) !== null &&
    !state.turn.overpopulationWipeUsed &&
    state.turn.natureSpentThisTurn === 0;
  const hasNature = board.natureTokens > 0;

  const confirmTurn = () => {
    const move = draftToMove(draft, state);
    if (move) void send(move);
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
            onPickPair={(slot) => dispatch({ type: 'pickPair', slot })}
            onPickTile={(slot) => dispatch({ type: 'pickTile', slot })}
            onPickToken={(slot) => dispatch({ type: 'pickToken', slot })}
            onToggleWipe={(slot) => dispatch({ type: 'toggleWipe', slot })}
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
                <button type="button" onClick={() => dispatch({ type: 'setMode', mode: 'naturePick' })}>
                  Nature token: take any tile + token
                </button>
                <button type="button" onClick={() => dispatch({ type: 'setMode', mode: 'natureWipe' })}>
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
                <button type="button" onClick={() => dispatch({ type: 'rotate', by: -1 })} aria-label="Rotate tile anticlockwise">
                  ⟲ Rotate
                </button>
                <button type="button" onClick={() => dispatch({ type: 'rotate', by: 1 })} aria-label="Rotate tile clockwise">
                  Rotate ⟳
                </button>
              </>
            )}
            {stage === 'token' && (
              <button type="button" onClick={() => dispatch({ type: 'declineToken' })}>
                {wildlife && <Icon name={wildlife} />} Return the {wildlife ?? 'token'} to the bag
              </button>
            )}
            {stage === 'confirm' && (
              <button type="button" className="primary" onClick={confirmTurn}>
                Confirm turn
              </button>
            )}
            {(draft.mode !== 'pair' || stage !== 'pick') && (
              <button type="button" onClick={() => dispatch({ type: 'reset' })}>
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
                {names[i]}{' '}
                <span className="muted">
                  · <Icon name="nature" /> nature tokens: {p.natureTokens}
                </span>
              </h2>
              <div className="board-scroll">
                <Board
                  board={p}
                  label={`${names[i]}'s area`}
                  size={active ? 36 : 24}
                  targets={active ? (stage === 'tile' ? tileTargets : stage === 'token' ? tokenTargets : []) : []}
                  targetKind={stage === 'token' ? 'token' : 'tile'}
                  onTarget={(at) => dispatch(stage === 'token' ? { type: 'placeToken', at } : { type: 'placeTile', at })}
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
