import { useNavigate } from 'react-router-dom';
import { Icon } from '../ui/Icon.tsx';
import { ScoringCards } from '../ui/ScoringCards.tsx';

function newSeed(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function HomePage() {
  const navigate = useNavigate();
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
        <div className="hero-actions">
          <button type="button" className="primary big" onClick={() => navigate(`/play/${newSeed()}`)}>
            New 2-player game
          </button>
          <button type="button" className="big" onClick={() => navigate(`/play/${newSeed()}?player=1`)}>
            New game, one tab per player
          </button>
          <span className="muted small">
            Share one screen, or play each player in their own tab of this browser. A refresh keeps the game.
          </span>
        </div>
      </section>

      <div className="home-grid">
        <section className="panel how-to" aria-labelledby="how-title">
          <h2 id="how-title" className="panel-title">
            How a turn works
          </h2>
          <ol>
            <li>
              <strong>Pick</strong> a tile and the token next to it from the market.
            </li>
            <li>
              <strong>Place the tile</strong> touching your area, turned any way you like.
            </li>
            <li>
              <strong>Place the token</strong> on any of your tiles that shows that animal, or put it back.
            </li>
            <li>
              A token on a single-habitat <em>keystone</em> tile earns a <Icon name="nature" /> nature token. Spend
              one to take any tile and any token, or to swap tokens.
            </li>
          </ol>
          <p className="muted small">
            After 20 turns each, score each animal's card, your largest area of each habitat (with a bonus for
            the largest), and 1 point per unused nature token.
          </p>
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
