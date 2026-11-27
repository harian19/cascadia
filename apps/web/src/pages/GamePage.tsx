import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import type { Dispatch } from 'react';
import { Link, useParams } from 'react-router-dom';
import { overpopulatedWildlife, score } from '@cascadia/core';
import type { GameState, Move, PublicGameState, SlotIndex } from '@cascadia/core';
import { LocalGameClient } from '../client/LocalGameClient.ts';
import type { GameClient } from '../client/GameClient.ts';
import { EMPTY_DRAFT, describeDraft, draftReducer, draftToMove } from '../state/turnDraft.ts';
import type { Draft, DraftAction } from '../state/turnDraft.ts';
import { Board, boardFrame } from '../ui/Board.tsx';
import { BoardViewport } from '../ui/BoardViewport.tsx';
import { Market } from '../ui/Market.tsx';
import { PlayerPanel } from '../ui/PlayerPanel.tsx';
import { ScoreSheet } from '../ui/ScoreSheet.tsx';
import { TurnBar } from '../ui/TurnBar.tsx';
import { AnimatePresence } from 'motion/react';
import * as motion from 'motion/react-m';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/Icon.tsx';
import { NatureMenu } from '../ui/NatureMenu.tsx';
import { ScoringCards } from '../ui/ScoringCards.tsx';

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
  const names = state.players.map((_, i) => playerName(i));
  const finished = state.status === 'finished';
  const view = describeDraft(draft, state);
  // Like the physical game, scores are only counted once the game is over.
  const scores = useMemo(() => (finished ? score(state) : null), [finished, state]);

  // Hot-seat: the board follows whoever is to play; other areas can be looked at in between.
  const [viewing, setViewing] = useState(seat);
  useEffect(() => setViewing(seat), [seat]);
  const viewingSelf = viewing === seat && !finished;
  const viewedBoard = state.players[viewing] ?? state.players[seat]!;
  const frame = boardFrame(viewedBoard);
  // Animation hooks driven by game events.
  const [tokenVersions, setTokenVersions] = useState([0, 0, 0, 0]);
  const [toasts, setToasts] = useState<{ id: number; player: number }[]>([]);
  useEffect(
    () =>
      client.subscribe((_s, events) => {
        for (const e of events) {
          if (e.type === 'tokensWiped') {
            setTokenVersions((v) => v.map((n, i) => (e.slots.includes(i as SlotIndex) ? n + 1 : n)));
          }
          if (e.type === 'natureTokenGained') {
            const id = performance.now() + Math.random();
            setToasts((t) => [...t, { id, player: e.player }]);
            window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 1800);
          }
        }
      }),
    [client],
  );

  const [showScores, setShowScores] = useState(finished);
  useEffect(() => {
    if (finished) setShowScores(true);
  }, [finished]);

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
      if (e.target instanceof HTMLInputElement) return;
      // Dialogs and popovers own their keys (Esc closes them).
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'r' || e.key === 'R') dispatch({ type: 'rotate', by: e.shiftKey ? -1 : 1 });
      if (e.key === 'Escape') dispatch({ type: 'reset' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  // Keyboard flow: when the focused control disappears (a target was used), move focus to the
  // next thing to do instead of dropping it on <body>.
  useEffect(() => {
    // Wait until the current keystroke is fully handled, so it can't activate the new focus.
    const id = window.setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const next =
        view.stage === 'tile' || view.stage === 'token'
          ? document.querySelector<HTMLElement>('.board-area .target') ??
            document.querySelector<HTMLElement>('.turnbar .actions button')
          : view.stage === 'confirm'
            ? document.querySelector<HTMLElement>('.turnbar button.primary')
            : null;
      next?.focus({ preventScroll: true });
    }, 50);
    return () => window.clearTimeout(id);
  }, [view.stage]);

  const confirmTurn = () => {
    const move = draftToMove(draft, state);
    if (move) void send(move);
  };

  const targets = viewingSelf ? (view.stage === 'tile' ? view.tileTargets : view.stage === 'token' ? view.tokenTargets : []) : [];

  return (
    <main className="game">
      <header className="topbar">
        <h1>
          <Link to="/">Cascadia</Link>
        </h1>
        <p className="topbar-status" aria-live="polite">
          <span className="chip">{finished ? 'Game over' : `${names[seat]} to play`}</span>
          <span className="chip">
            <span className="num">{state.tilesRemaining}</span> tiles left
          </span>
          {finished && (
            <button type="button" className="primary" onClick={() => setShowScores(true)}>
              Final scores
            </button>
          )}
        </p>
      </header>

      {finished && (
        <Dialog open={showScores} onOpenChange={setShowScores} title="Game over" description="Final scores" wide>
          {scores && <ScoreSheet result={scores} names={names} />}
          <div className="dialog-actions">
            <button type="button" onClick={() => setShowScores(false)}>
              Look at the boards
            </button>
            <Link className="button-link primary" to="/">
              New game
            </Link>
          </div>
        </Dialog>
      )}

      <div className="game-grid">
        <aside className="side-left">
          <PlayerPanel state={state} scores={scores} names={names} viewing={viewing} onView={setViewing} />
          <ScoringCards />
        </aside>

        <section className="board-area panel" aria-label="Player area">
          <div className="board-tabs" role="tablist" aria-label="Whose area to show">
            {state.players.map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={viewing === i}
                className={viewing === i ? 'active' : ''}
                onClick={() => setViewing(i)}
              >
                {names[i]}
                {i === seat && !finished && <span className="dot" aria-label="to play" />}
              </button>
            ))}
          </div>

          <BoardViewport
            contentWidth={frame.width}
            contentHeight={frame.height}
            fitKey={`${viewing}:${Object.keys(viewedBoard.tiles).length}`}
          >
            <Board
              board={viewedBoard}
              label={`${names[viewing]}'s area`}
              targets={targets}
              targetKind={view.stage === 'token' ? 'token' : 'tile'}
              onTarget={(at) => dispatch(view.stage === 'token' ? { type: 'placeToken', at } : { type: 'placeTile', at })}
              pendingTile={viewingSelf && draft.tileAt && view.tileId ? { at: draft.tileAt, tileId: view.tileId, rotation: draft.rotation } : null}
              pendingToken={viewingSelf && draft.tokenAt && view.wildlife ? { at: draft.tokenAt, wildlife: view.wildlife } : null}
            />
          </BoardViewport>

          <div className="toasts" aria-live="polite">
            <AnimatePresence>
              {toasts.map((t) => (
                <motion.div
                  key={t.id}
                  className="float-toast"
                  initial={{ opacity: 0, y: 16, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -24 }}
                  transition={{ duration: 0.35 }}
                >
                  <Icon name="nature" /> +1 nature token for {names[t.player]}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {!finished &&
            (viewingSelf ? (
              <TurnBar draft={draft} view={view} playerName={names[seat]!} error={error} dispatch={dispatch} onConfirm={confirmTurn} />
            ) : (
              <div className="turnbar">
                <span>You're looking at {names[viewing]}'s area.</span>
                <button type="button" className="primary" onClick={() => setViewing(seat)}>
                  Back to {names[seat]}
                </button>
              </div>
            ))}
        </section>

        {!finished && (
          <aside className="side-right">
            <section className="market-panel panel" aria-label="Market">
              <h2 className="panel-title">Market</h2>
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
                tokenVersions={tokenVersions}
              />
              <MarketActions state={state} draft={draft} stage={view.stage} dispatch={dispatch} send={send} />
            </section>
          </aside>
        )}
      </div>
    </main>
  );
}

function MarketActions({
  state,
  draft,
  stage,
  dispatch,
  send,
}: {
  state: PublicGameState;
  draft: Draft;
  stage: string;
  dispatch: Dispatch<DraftAction>;
  send: (m: Move) => Promise<void>;
}) {
  const seat = state.currentPlayer;
  const nature = state.players[seat]!.natureTokens;
  const canWipeThree =
    stage === 'pick' &&
    draft.mode === 'pair' &&
    overpopulatedWildlife(state.market) !== null &&
    !state.turn.overpopulationWipeUsed &&
    state.turn.natureSpentThisTurn === 0;

  return (
    <div className="market-actions">
      {canWipeThree && (
        <button type="button" onClick={() => void send({ type: 'overpopulationWipe', by: seat })}>
          Replace the 3 matching tokens
        </button>
      )}
      {draft.mode === 'natureWipe' ? (
        <button
          type="button"
          className="primary"
          disabled={draft.wipeSelection.length === 0}
          onClick={() => void send({ type: 'natureWipe', by: seat, slots: draft.wipeSelection })}
        >
          Replace selected ({draft.wipeSelection.length})
        </button>
      ) : (
        <NatureMenu
          count={nature}
          disabled={!(stage === 'pick' && draft.mode === 'pair')}
          onPickAny={() => dispatch({ type: 'setMode', mode: 'naturePick' })}
          onReplaceTokens={() => dispatch({ type: 'setMode', mode: 'natureWipe' })}
        />
      )}
      {draft.mode !== 'pair' && (
        <button type="button" onClick={() => dispatch({ type: 'reset' })}>
          Cancel
        </button>
      )}
    </div>
  );
}
