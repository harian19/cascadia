// THROWAWAY: preview switcher for retro vibes (see theme/vibes.css).
import { useEffect, useState } from 'react';
import '../theme/vibes.css';

const VIBES = [
  ['', 'Current'],
  ['poster', "Trailhead '74"],
] as const;

function initialVibe(): string {
  const fromUrl = new URLSearchParams(window.location.search).get('vibe');
  if (fromUrl !== null) return fromUrl;
  try {
    return localStorage.getItem('vibe') ?? '';
  } catch {
    return '';
  }
}

export function VibeSwitcher() {
  const [vibe, setVibe] = useState(initialVibe);

  useEffect(() => {
    const root = document.documentElement;
    if (vibe) root.dataset.vibe = vibe;
    else delete root.dataset.vibe;
    try {
      localStorage.setItem('vibe', vibe);
    } catch {
      /* ignore */
    }
    const url = new URL(window.location.href);
    if (vibe) url.searchParams.set('vibe', vibe);
    else url.searchParams.delete('vibe');
    window.history.replaceState(window.history.state, '', url);
  }, [vibe]);

  return (
    <div className="vibe-switcher" role="group" aria-label="Preview vibe">
      {VIBES.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={vibe === id} onClick={() => setVibe(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
