import { TURNS_PER_PLAYER } from '@cascadia/core';
import type { PlayerIndex, PublicGameState, ScoreResult } from '@cascadia/core';
import { Icon } from './Icon.tsx';

export interface PlayerPanelProps {
  state: PublicGameState;
  /** Final scores; null while the game is running (as in the physical game, scores are only counted at the end). */
  scores: ScoreResult | null;
  names: string[];
  /** The seat this tab plays, or 'all' when everyone shares the screen. */
  me: PlayerIndex | 'all';
  viewing: number;
  onView: (seat: number) => void;
  onEditNames: () => void;
}

/** One row per seat: whose turn it is, turns played, nature tokens, and the final score once the game is over. */
export function PlayerPanel({ state, scores, names, me, viewing, onView, onEditNames }: PlayerPanelProps) {
  const finished = state.status === 'finished';
  return (
    <section className="player-panel panel" aria-label="Players">
      <h2 className="panel-title">Players</h2>
      <ul>
        {state.players.map((p, seat) => {
          const toPlay = !finished && seat === state.currentPlayer;
          return (
            <li key={seat}>
              <button
                type="button"
                className={`player-row ${toPlay ? 'to-play' : ''} ${viewing === seat ? 'viewing' : ''}`}
                onClick={() => onView(seat)}
                aria-pressed={viewing === seat}
                aria-label={`${names[seat]}${seat === me ? ' (you)' : ''}: ${scores ? `${scores.players[seat]!.total} points, ` : ''}${p.natureTokens} nature tokens, ${state.turnsTaken[seat]} of ${TURNS_PER_PLAYER} turns${toPlay ? ', to play' : ''}. Show their area.`}
              >
                <span className="player-name">
                  {names[seat]}
                  {toPlay && <span className="badge">to play</span>}
                </span>
                {scores && <span className="player-score num">{scores.players[seat]!.total}</span>}
                <span className="player-meta">
                  <span title="Nature tokens">
                    <Icon name="nature" /> {p.natureTokens}
                  </span>
                  <span title="Turns played">
                    {state.turnsTaken[seat]}/{TURNS_PER_PLAYER} turns
                  </span>
                  {seat === me && <span className="you-mark">you</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="player-panel-foot">
        <p className="muted small">{scores ? 'Final scores.' : 'Scores are counted at the end of the game.'}</p>
        <button type="button" className="link-button small" onClick={onEditNames}>
          {me === 'all' ? 'Edit names' : 'Edit your name'}
        </button>
      </div>
    </section>
  );
}
