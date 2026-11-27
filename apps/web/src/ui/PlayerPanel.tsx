import { TURNS_PER_PLAYER } from '@cascadia/core';
import type { PublicGameState, ScoreResult } from '@cascadia/core';
import { Icon } from './Icon.tsx';

export interface PlayerPanelProps {
  state: PublicGameState;
  scores: ScoreResult;
  names: string[];
  viewing: number;
  onView: (seat: number) => void;
}

/** One row per seat: whose turn it is, turns played, nature tokens and the live score. */
export function PlayerPanel({ state, scores, names, viewing, onView }: PlayerPanelProps) {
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
                aria-label={`${names[seat]}: ${scores.players[seat]!.total} points, ${p.natureTokens} nature tokens, ${state.turnsTaken[seat]} of ${TURNS_PER_PLAYER} turns${toPlay ? ', to play' : ''}. Show their area.`}
              >
                <span className="player-name">
                  {names[seat]}
                  {toPlay && <span className="badge">to play</span>}
                </span>
                <span className="player-score num">{scores.players[seat]!.total}</span>
                <span className="player-meta">
                  <span title="Nature tokens">
                    <Icon name="nature" /> {p.natureTokens}
                  </span>
                  <span title="Turns played">
                    {state.turnsTaken[seat]}/{TURNS_PER_PLAYER} turns
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Score so far, updated after every turn.</p>
    </section>
  );
}
