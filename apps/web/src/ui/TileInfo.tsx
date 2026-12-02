import { getTileDef, isKeystone } from '@cascadia/core';
import type { Wildlife } from '@cascadia/core';
import { HABITAT_COLOR, wildlifeColors } from './hexDraw.tsx';
import { Icon } from './Icon.tsx';

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function Animal({ w }: { w: Wildlife }) {
  return (
    <span className="tip-animal">
      <span className="tip-token" style={{ background: wildlifeColors(w).bg, color: wildlifeColors(w).ink }}>
        <Icon name={w} />
      </span>
      {cap(w)}
    </span>
  );
}

/** Hover card for a tile: its habitats, keystone status, and the animal on it (or allowed on it). */
export function TileInfo({ tileId, token }: { tileId: string; token: Wildlife | null }) {
  const def = getTileDef(tileId);
  return (
    <div className="tip-body">
      <div className="tip-title">
        {def.habitats.map((h, i) => (
          <span key={h} className="tip-habitat">
            {i > 0 && <span className="tip-amp">&amp;</span>}
            <span className="tip-swatch" style={{ background: HABITAT_COLOR[h] }} />
            {cap(h)}
          </span>
        ))}
      </div>
      {isKeystone(def) && (
        <div className="tip-note">
          Keystone{token ? '' : ': a token here earns a '}
          {!token && (
            <>
              <Icon name="nature" /> nature token
            </>
          )}
        </div>
      )}
      {token ? (
        <div className="tip-row">
          <span className="tip-label">Animal</span>
          <Animal w={token} />
        </div>
      ) : (
        <div className="tip-row">
          <span className="tip-label">Accepts</span>
          <span className="tip-animals">
            {def.wildlife.map((w) => (
              <Animal key={w} w={w} />
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

/** Hover card for a token in the market. */
export function TokenInfo({ wildlife }: { wildlife: Wildlife }) {
  return (
    <div className="tip-body">
      <div className="tip-row">
        <Animal w={wildlife} /> <span className="muted">token</span>
      </div>
    </div>
  );
}
