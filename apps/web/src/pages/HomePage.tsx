import { useNavigate } from 'react-router-dom';

function newSeed(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function HomePage() {
  const navigate = useNavigate();
  return (
    <main className="home">
      <h1>Cascadia</h1>
      <p className="muted">
        Unofficial fan project. Cascadia is designed by Randy Flynn and published by Flatout Games; this project is
        not affiliated with them.
      </p>
      <button type="button" className="primary" onClick={() => navigate(`/play/${newSeed()}`)}>
        New 2-player game (same screen)
      </button>
      <p className="muted small">Players take turns on this device. A refresh keeps the game in this tab.</p>
    </main>
  );
}
