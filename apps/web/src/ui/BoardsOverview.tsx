import type { CSSProperties } from 'react';
import { TURNS_PER_PLAYER } from '@cascadia/core';
import type { PublicGameState } from '@cascadia/core';
import { Board } from './Board.tsx';
import { Dialog } from './Dialog.tsx';
import { Icon } from './Icon.tsx';

/**
 * Every player's area at once, each shrunk to fit its card. Read-only: it doesn't touch the
 * turn in progress. Clicking an area closes the overview and shows that board.
 */
export function BoardsOverview({
  open,
  onOpenChange,
  state,
  names,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: PublicGameState;
  names: string[];
  onPick: (seat: number) => void;
}) {
  const finished = state.status === 'finished';
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="All boards" description="Click an area to open it." full>
      {/* Two per row; --rows lets the CSS size each board so every card fits on screen. */}
      <ul
        className="overview-grid"
        style={{ '--rows': Math.ceil(state.players.length / 2) } as CSSProperties}
      >
        {state.players.map((board, seat) => {
          const toPlay = !finished && seat === state.currentPlayer;
          return (
            <li key={seat}>
              <button
                type="button"
                className={`overview-card ${toPlay ? 'to-play' : ''}`}
                onClick={() => onPick(seat)}
                aria-label={`Open ${names[seat]}'s area`}
              >
                <span className="overview-head">
                  <span className="overview-name">
                    {names[seat]}
                    {toPlay && <span className="badge">to play</span>}
                  </span>
                  <span className="overview-meta muted">
                    <span title="Nature tokens">
                      <Icon name="nature" /> {board.natureTokens}
                    </span>
                    <span>
                      {state.turnsTaken[seat]}/{TURNS_PER_PLAYER} turns
                    </span>
                  </span>
                </span>
                <span className="overview-board">
                  <Board board={board} label={`${names[seat]}'s area`} tight />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
