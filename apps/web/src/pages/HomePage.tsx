import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PlayerCount } from '@cascadia/core';
import { lastUsedNames, saveStartingNames } from '../state/playerNames.ts';
import { PLAYER_COUNTS, lastPlayerCount, saveLastPlayerCount } from '../state/gameSetup.ts';
import { Icon } from '../ui/Icon.tsx';
import { NameFields } from '../ui/NameFields.tsx';
import { HowATurnWorks } from '../ui/Legend.tsx';
import { ScoringCards } from '../ui/ScoringCards.tsx';

function newSeed(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function HomePage() {
  const navigate = useNavigate();
  const [count, setCount] = useState<PlayerCount>(lastPlayerCount);
  // Holds all four names, so switching 4 → 2 → 4 keeps what was typed; only `count` are shown.
  const [names, setNames] = useState(() => lastUsedNames(4));
  const start = () => {
    const seed = newSeed();
    saveStartingNames(seed, names.slice(0, count));
    saveLastPlayerCount(count);
    navigate(`/play/${seed}?players=${count}`);
  };
  return (
    <main className="home">
      <section className="hero">
        <p className="eyebrow">
          <Icon name="nature" /> A tile-laying game of habitats and wildlife
        </p>
        <h1>Cascadia</h1>
        <p className="lede">
          Build a landscape of mountains, forests, prairies, wetlands and rivers, and place bears, elk,
          salmon, hawks and foxes so they score.
        </p>
        <form
          className="new-game"
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <fieldset className="player-count">
            <legend className="name-label">Players</legend>
            <div className="segmented">
              {PLAYER_COUNTS.map((n) => (
                <label key={n} className={n === count ? 'active' : ''}>
                  <input
                    type="radio"
                    name="player-count"
                    value={n}
                    checked={n === count}
                    onChange={() => setCount(n)}
                  />
                  {n}
                </label>
              ))}
            </div>
          </fieldset>
          <NameFields
            values={names.slice(0, count)}
            onChange={(seat, v) => setNames((list) => list.map((x, i) => (i === seat ? v : x)))}
          />
          <div className="hero-actions">
            <button type="submit" className="primary big">
              New {count}-player game
            </button>
          </div>
          <span className="muted small">
            Everyone shares this screen and takes turns. A refresh keeps the game.
          </span>
        </form>
      </section>

      <div className="home-grid">
        <section className="panel how-to" aria-labelledby="how-title">
          <h2 id="how-title" className="panel-title">
            How a turn works
          </h2>
          <HowATurnWorks />
        </section>
        <ScoringCards layout="grid" />
      </div>

      <footer className="home-footer muted small">
        Unofficial fan project. Cascadia is designed by Randy Flynn and published by Flatout Games; this
        project isn't affiliated with them. Icons from{' '}
        <a href="https://game-icons.net" target="_blank" rel="noreferrer">
          game-icons.net
        </a>{' '}
        (CC BY 3.0).
      </footer>
    </main>
  );
}
