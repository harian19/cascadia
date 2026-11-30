import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { Dispatch, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { createGame, overpopulatedWildlife, score } from '@cascadia/core';
import type { Move, PlayerCount, PlayerIndex, PublicGameState, SlotIndex, Wildlife } from '@cascadia/core';
import { SharedLocalGameClient, localStorageStore } from '../client/SharedLocalGameClient.ts';
import { parsePlayerCount } from '../state/gameSetup.ts';
import type { GameClient } from '../client/GameClient.ts';
import { EMPTY_DRAFT, describeDraft, draftReducer, draftToMove } from '../state/turnDraft.ts';
import type { Draft, DraftAction } from '../state/turnDraft.ts';
import { Board, boardFrame } from '../ui/Board.tsx';
import { DragProvider, useDrag } from '../ui/DragDrop.tsx';
import { HEX_SIZE, TileShape, TokenDisc } from '../ui/hexDraw.tsx';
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
import { NamesDialog } from '../ui/NameFields.tsx';
import { useGameNames } from '../state/playerNames.ts';
import { ScoringCards } from '../ui/ScoringCards.tsx';
import { HelpDialog } from '../ui/HelpDialog.tsx';
import { Legend } from '../ui/Legend.tsx';

const STORAGE_PREFIX = 'cascadia:game:';
const MAX_PLAYERS = 4;

/** `?player=N` (1-based) makes this tab play one seat; without it, everyone plays here. */
function parseSeat(raw: string | null): PlayerIndex | 'all' | 'invalid' {
  if (raw === null) return 'all';
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= MAX_PLAYERS ? n - 1 : 'invalid';
}

export function GamePage() {
  const { seed = 'default' } = useParams();
  const [params] = useSearchParams();
  const me = parseSeat(params.get('player'));
  // Only used if this game doesn't exist yet; a saved game keeps its own player count.
  const players = parsePlayerCount(params.get('players'));
  if (me === 'invalid') return <BadSeat seed={seed} />;
  return <GameLoader key={`${seed}:${me}`} seed={seed} me={me} players={players} />;
}

function BadSeat({ seed }: { seed: string }) {
  return (
    <main className="game">
      <p>
        That player number isn't in this game. Open it as <Link to={`/play/${seed}?player=1`}>Player 1</Link>,{' '}
        <Link to={`/play/${seed}?player=2`}>Player 2</Link>, or <Link to={`/play/${seed}`}>everyone on one screen</Link>.
      </p>
    </main>
  );
}

function GameLoader({ seed, me, players }: { seed: string; me: PlayerIndex | 'all'; players: PlayerCount }) {
  // The game lives in localStorage, so every tab with this seed shares it (and a refresh keeps it).
  const client: GameClient = useMemo(
    () => new SharedLocalGameClient(localStorageStore(STORAGE_PREFIX + seed), me, () => createGame(seed, players)),
    [seed, me, players],
  );
  const state = useSyncExternalStore(
    (cb) => client.subscribe(cb),
    () => client.getState(),
  );
  if (!state) return <p>Loading…</p>;
  if (me !== 'all' && me >= state.players.length) return <BadSeat seed={seed} />;
  return <LocalGame seed={seed} state={state} client={client} />;
}

/** Pass-and-play names live in localStorage beside the game. */
function LocalGame({ seed, state, client }: { seed: string; state: PublicGameState; client: GameClient }) {
  const { names, typed, rename } = useGameNames(seed, state.players.length);
  const me = client.me;
  // In one-tab-per-player mode you can only rename yourself.
  const gameNames: GameNames = { names, typed, rename, canRename: (s) => me === 'all' || me === s };
  return <GameScreen state={state} client={client} names={gameNames} />;
}

/** Player names as the game screen needs them, wherever they're stored. */
export interface GameNames {
  names: string[];
  /** As typed, blank where the default "Player N" is used (for the edit form). */
  typed: string[];
  rename: (seat: number, name: string) => void;
  canRename: (seat: number) => boolean;
}

/** The game screen with its own turn-planning state. Used by pass-and-play and online rooms. */
export function GameScreen({
  state,
  client,
  names,
  headerExtra,
}: {
  state: PublicGameState;
  client: GameClient;
  names: GameNames;
  headerExtra?: ReactNode;
}) {
  const [draft, dispatch] = useReducer(draftReducer, EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  return (
    <DragProvider>
      <Game
        state={state}
        client={client}
        gameNames={names}
        headerExtra={headerExtra}
        draft={draft}
        dispatch={dispatch}
        error={error}
        setError={setError}
      />
    </DragProvider>
  );
}

interface GameProps {
  state: PublicGameState;
  gameNames: GameNames;
  headerExtra?: ReactNode;
  client: GameClient;
  draft: Draft;
  dispatch: Dispatch<DraftAction>;
  error: string | null;
  setError: (e: string | null) => void;
}

function Game({ state, gameNames, headerExtra, client, draft, dispatch, error, setError }: GameProps) {
  const seat = state.currentPlayer;
  const me = client.me;
  // The seat this tab plays: its own, or (pass-and-play) whoever's turn it is.
  const mySeat = me === 'all' ? seat : me;
  const myTurn = me === 'all' || me === seat;
  const { names, typed, rename, canRename } = gameNames;
  const [editingNames, setEditingNames] = useState(false);
  const [layout, setLayout] = useBoardLayout();
  const [help, setHelp] = useState(false);
  const finished = state.status === 'finished';
  const view = describeDraft(draft, state);
  // Like the physical game, scores are only counted once the game is over.
  const scores = useMemo(() => (finished ? score(state) : null), [finished, state]);

  // Show this tab's own area whenever it becomes its turn; other areas can be looked at in between.
  const [viewing, setViewing] = useState(mySeat);
  useEffect(() => {
    if (myTurn) setViewing(mySeat);
  }, [seat, myTurn, mySeat]);
  // With every board shown, the one this tab plays is the one it plays on.
  const shown = layout === 'all' ? mySeat : viewing;
  const viewingSelf = shown === mySeat && myTurn && !finished;

  // Any new state (this tab's move or another tab's) starts the turn plan afresh.
  useEffect(() => dispatch({ type: 'reset' }), [state, dispatch]);

  // Tell seat tabs apart, and flag when it's this tab's turn.
  useEffect(() => {
    const before = document.title;
    if (me !== 'all') document.title = `${myTurn && !finished ? '● ' : ''}${names[me]} · Cascadia`;
    return () => {
      document.title = before;
    };
  }, [me, myTurn, finished, names]);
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
  // The scores are counted out row by row the first time the sheet opens; after that it shows filled in,
  // and the players panel shows the totals (not before, so it doesn't give the result away).
  const [scoresSeen, setScoresSeen] = useState(false);
  const closeScores = () => {
    setShowScores(false);
    setScoresSeen(true);
  };
  useEffect(() => {
    if (finished) setShowScores(true);
  }, [finished]);

  const send = async (move: Move) => {
    const result = await client.submit(move);
    if (result.ok) {
      setError(null);
    } else {
      if (result.error.code === 'STALE') dispatch({ type: 'reset' });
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

  // ---- drag and drop (mouse / pen). Every drag ends in the same actions a click would. ----
  const drag = useDrag();
  const rotationRef = useRef(draft.rotation);
  rotationRef.current = draft.rotation; // R during a drag turns the ghost too
  const canPlay = myTurn && !finished;
  const tileGhost = (tileId: string) => () => (
    <svg viewBox={`${-HEX_SIZE} ${-HEX_SIZE} ${2 * HEX_SIZE} ${2 * HEX_SIZE}`} width={2 * HEX_SIZE} height={2 * HEX_SIZE}>
      <TileShape tileId={tileId} rotation={rotationRef.current} token={null} cx={0} cy={0} />
    </svg>
  );
  const tokenGhost = (w: Wildlife) => () => (
    <svg viewBox="-22 -22 44 44" width={44} height={44}>
      <TokenDisc wildlife={w} cx={0} cy={0} r={18} />
    </svg>
  );
  const grabTile = (slot: SlotIndex) => {
    const tileId = state.market[slot].tileId;
    if (!canPlay || !tileId || draft.mode === 'natureWipe') return undefined;
    return (e: ReactPointerEvent) =>
      drag.begin(e, {
        kind: 'tile',
        ghost: tileGhost(tileId),
        onStart: () => {
          setViewing(mySeat);
          if (draft.tileSlot !== slot) dispatch(draft.mode === 'pair' ? { type: 'pickPair', slot } : { type: 'pickTile', slot });
        },
        onDrop: (at) => dispatch({ type: 'placeTile', at }),
      });
  };
  const grabToken = (slot: SlotIndex) => {
    const w = state.market[slot].token;
    // The token can only go down once its tile is placed, and only the one picked this turn.
    if (!canPlay || !w || !draft.tileAt || slot !== draft.tokenSlot) return undefined;
    return (e: ReactPointerEvent) =>
      drag.begin(e, { kind: 'token', ghost: tokenGhost(w), onDrop: (at) => dispatch({ type: 'placeToken', at }) });
  };
  const grabPendingTile =
    viewingSelf && view.tileId && draft.tileAt
      ? (e: ReactPointerEvent) =>
          drag.begin(e, { kind: 'tile', ghost: tileGhost(view.tileId!), onDrop: (at) => dispatch({ type: 'placeTile', at }) })
      : undefined;
  const grabPendingToken =
    viewingSelf && view.wildlife && draft.tokenAt
      ? (e: ReactPointerEvent) =>
          drag.begin(e, { kind: 'token', ghost: tokenGhost(view.wildlife!), onDrop: (at) => dispatch({ type: 'placeToken', at }) })
      : undefined;

  // While dragging, show the spaces that kind of piece can go; otherwise follow the turn's stage.
  const targets = viewingSelf
    ? drag.kind === 'tile'
      ? view.tileTargets
      : drag.kind === 'token'
        ? view.tokenTargets
        : view.stage === 'tile'
          ? view.tileTargets
          : view.stage === 'token'
            ? view.tokenTargets
            : []
    : [];
  const targetKind = drag.kind ?? (view.stage === 'token' ? 'token' : 'tile');

  /** One player's area in its own pan/zoom view; playable when it's this tab's turn on it. */
  const renderBoard = (i: number) => {
    const board = state.players[i] ?? state.players[seat]!;
    const frame = boardFrame(board);
    const live = viewingSelf && i === mySeat;
    return (
      <BoardViewport contentWidth={frame.width} contentHeight={frame.height} fitKey={`${layout}:${i}:${Object.keys(board.tiles).length}`}>
        <Board
          board={board}
          label={`${names[i]}'s area`}
          targets={live ? targets : []}
          targetKind={targetKind}
          onTarget={(at) => dispatch(targetKind === 'token' ? { type: 'placeToken', at } : { type: 'placeTile', at })}
          onGrabTile={live ? grabPendingTile : undefined}
          onGrabToken={live ? grabPendingToken : undefined}
          dropOver={live ? drag.over : null}
          pendingTile={live && draft.tileAt && view.tileId ? { at: draft.tileAt, tileId: view.tileId, rotation: draft.rotation } : null}
          pendingToken={live && draft.tokenAt && view.wildlife ? { at: draft.tokenAt, wildlife: view.wildlife } : null}
        />
      </BoardViewport>
    );
  };

  return (
    <main className="game">
      <header className="topbar">
        <h1>
          <Link to="/">Cascadia</Link>
        </h1>
        <p className="topbar-status" aria-live="polite">
          {me !== 'all' && <span className="chip you">You are {names[me]}</span>}
          <span className="chip">
            {finished ? 'Game over' : me !== 'all' && myTurn ? 'Your turn' : `${names[seat]} to play`}
          </span>
          <span className="chip">
            <span className="num">{state.tilesRemaining}</span> tiles left
          </span>
          {headerExtra}
          {finished && (
            <button type="button" className="primary" onClick={() => setShowScores(true)}>
              Final scores
            </button>
          )}
          <button type="button" className="help-button" onClick={() => setHelp(true)}>
            <span className="help-mark" aria-hidden>
              ?
            </span>
            How to play
          </button>
        </p>
      </header>
      <HelpDialog open={help} onOpenChange={setHelp} />

      {finished && (
        <Dialog
          open={showScores}
          onOpenChange={(open) => (open ? setShowScores(true) : closeScores())}
          title="Game over"
          description="Final scores"
          wide
        >
          {scores && <ScoreSheet result={scores} names={names} animate={!scoresSeen} />}
          <div className="dialog-actions">
            <button type="button" onClick={closeScores}>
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
          <PlayerPanel
            state={state}
            scores={scoresSeen ? scores : null}
            names={names}
            me={me}
            viewing={viewing}
            onView={setViewing}
            onEditNames={() => setEditingNames(true)}
          />
          <NamesDialog
            open={editingNames}
            onOpenChange={setEditingNames}
            typed={typed}
            editable={canRename}
            onSave={(next) => {
              next.forEach((n, s) => canRename(s) && n !== typed[s] && rename(s, n));
              setEditingNames(false);
            }}
          />
          <InfoTabs onHelp={() => setHelp(true)} />
        </aside>

        <section className="board-area panel" aria-label="Player area">
          <div className="board-head">
            {layout === 'all' ? (
              <span className="board-head-title">Everyone's areas</span>
            ) : (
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
            )}
            <button
              type="button"
              className="overview-button"
              aria-pressed={layout === 'all'}
              onClick={() => setLayout(layout === 'all' ? 'one' : 'all')}
              title={layout === 'all' ? 'Show one area at a time' : 'Show every area side by side'}
            >
              {layout === 'all' ? (
                <>
                  <SingleIcon /> One board
                </>
              ) : (
                <>
                  <OverviewIcon /> All boards
                </>
              )}
            </button>
          </div>

          {layout === 'all' ? (
            <div className={`boards-grid players-${state.players.length}`}>
              {state.players.map((_, i) => (
                <section key={i} className={`board-cell ${i === seat && !finished ? 'to-play' : ''}`} aria-label={`${names[i]}'s area`}>
                  <div className="board-cell-head">
                    <span className="board-cell-name">{names[i]}</span>
                    {i === mySeat && me !== 'all' && <span className="muted small">you</span>}
                    {i === seat && !finished && <span className="badge">to play</span>}
                  </div>
                  {renderBoard(i)}
                </section>
              ))}
            </div>
          ) : (
            renderBoard(viewing)
          )}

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
              <div className="turnbar" aria-live="polite">
                <span>
                  {myTurn ? `You're looking at ${names[shown]}'s area.` : `Waiting for ${names[seat]} to play…`}
                </span>
                {shown !== mySeat && (
                  <button type="button" className={myTurn ? 'primary' : ''} onClick={() => setViewing(mySeat)}>
                    {me === 'all' ? `Back to ${names[mySeat]}` : 'Back to your area'}
                  </button>
                )}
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
                disabled={!myTurn}
                onPickPair={(slot) => dispatch({ type: 'pickPair', slot })}
                onPickTile={(slot) => dispatch({ type: 'pickTile', slot })}
                onPickToken={(slot) => dispatch({ type: 'pickToken', slot })}
                onToggleWipe={(slot) => dispatch({ type: 'toggleWipe', slot })}
                tokenVersions={tokenVersions}
                grabTile={grabTile}
                grabToken={grabToken}
              />
              {myTurn && <MarketActions state={state} draft={draft} stage={view.stage} dispatch={dispatch} send={send} />}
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

/** Four small hexes: "see every board". */
const LAYOUT_KEY = 'cascadia:boardLayout';

/** One board at a time, or every board side by side. Remembered in this browser. */
function useBoardLayout(): ['one' | 'all', (l: 'one' | 'all') => void] {
  const [layout, setLayout] = useState<'one' | 'all'>(() => {
    try {
      return localStorage.getItem(LAYOUT_KEY) === 'all' ? 'all' : 'one';
    } catch {
      return 'one';
    }
  });
  const set = (l: 'one' | 'all') => {
    setLayout(l);
    try {
      localStorage.setItem(LAYOUT_KEY, l);
    } catch {
      // storage unavailable: the choice lasts until the page closes
    }
  };
  return [layout, set];
}

function SingleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
      <polygon points="10,2.5 16.5,6.25 16.5,13.75 10,17.5 3.5,13.75 3.5,6.25" />
    </svg>
  );
}

function OverviewIcon() {
  const hex = (x: number, y: number) =>
    [0, 1, 2, 3, 4, 5]
      .map((k) => {
        const a = ((60 * k - 90) * Math.PI) / 180;
        return `${(x + 4.2 * Math.cos(a)).toFixed(2)},${(y + 4.2 * Math.sin(a)).toFixed(2)}`;
      })
      .join(' ');
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
      <polygon points={hex(5.5, 5.5)} />
      <polygon points={hex(14.5, 5.5)} />
      <polygon points={hex(5.5, 14.5)} />
      <polygon points={hex(14.5, 14.5)} />
    </svg>
  );
}

/** Left-column panel with two tabs: the scoring cards, and the legend. */
function InfoTabs({ onHelp }: { onHelp: () => void }) {
  const [tab, setTab] = useState<'cards' | 'legend'>('cards');
  const tabs = [
    { id: 'cards', label: 'Scoring cards' },
    { id: 'legend', label: 'Legend' },
  ] as const;
  return (
    <section className="info-panel panel">
      <div className="info-tabs" role="tablist" aria-label="Reference">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`info-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="info-tabpanel"
            className={tab === t.id ? 'active' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="info-body" role="tabpanel" id="info-tabpanel" aria-labelledby={`info-tab-${tab}`}>
        {tab === 'cards' ? (
          <ScoringCards bare />
        ) : (
          <>
            <Legend />
            <button type="button" className="link-button small more-help" onClick={onHelp}>
              More help
            </button>
          </>
        )}
      </div>
    </section>
  );
}
