import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PlayerCount } from '@cascadia/core';
import { cleanName, lastUsedNames, saveLastUsedNames, saveStartingNames } from '../state/playerNames.ts';
import { onlineAvailable } from '../client/onlineConfig.ts';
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
  const [online, setOnline] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const startOnline = async () => {
    setOnline({ busy: true, error: null });
    const chosen = names.slice(0, count).map(cleanName);
    saveLastUsedNames(chosen);
    saveLastPlayerCount(count);
    try {
      // Loaded on demand, so the Supabase client isn't part of the home page.
      const { supabaseTransport } = await import('../client/supabaseTransport.ts');
      const res = await supabaseTransport().createRoom({ playerCount: count, names: chosen });
      if (!res.ok) throw new Error(res.error.message);
      // The creator plays the first seat; the room page has the invite link.
      navigate(`/room/${res.room.id}?seat=1`);
    } catch {
      setOnline({ busy: false, error: "Couldn't create the game on the server. Try again in a moment." });
    }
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
            {onlineAvailable && (
              <button type="button" className="big" onClick={startOnline} disabled={online.busy}>
                {online.busy ? 'Creating…' : 'Play online'}
              </button>
            )}
          </div>
          <span className="muted small">
            New game: everyone shares this screen and takes turns. A refresh keeps the game.
            {onlineAvailable && ' Play online: each player opens the invite link on their own device.'}
          </span>
          {online.error && (
            <span className="error" role="alert">
              {online.error}
            </span>
          )}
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
