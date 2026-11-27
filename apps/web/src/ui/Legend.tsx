import { HABITATS, WILDLIFE } from '@cascadia/core';
import type { Habitat, Wildlife } from '@cascadia/core';
import type { ReactNode } from 'react';
import { HABITAT_COLOR, TokenDisc, hexPoints, wildlifeColors } from './hexDraw.tsx';
import { Icon, SvgIcon } from './Icon.tsx';

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** A little hex drawn at board scale (so the terrain texture matches), shown at `px` pixels. */
function Swatch({ children, px = 30 }: { children: ReactNode; px?: number }) {
  return (
    <svg className="legend-swatch" viewBox="-40 -40 80 80" width={px} height={px} aria-hidden>
      {children}
    </svg>
  );
}

function HabitatSwatch({ h, px }: { h: Habitat; px?: number }) {
  return (
    <Swatch px={px}>
      <polygon points={hexPoints(0, 0, 36)} fill={HABITAT_COLOR[h]} />
      <polygon points={hexPoints(0, 0, 36)} fill={`url(#tex-${h})`} stroke="var(--tile-edge)" strokeWidth={2} />
    </Swatch>
  );
}

function AnimalSwatch({ w, px }: { w: Wildlife; px?: number }) {
  return (
    <Swatch px={px}>
      <TokenDisc wildlife={w} cx={0} cy={0} r={30} />
    </Swatch>
  );
}

const BLANK = 'var(--hab-wetland)';

/** Symbols that appear on the board, each drawn the way the board draws it. */
const SYMBOLS: { key: string; name: string; detail: string; draw: ReactNode }[] = [
  {
    key: 'placed',
    name: 'Placed animal',
    detail: 'A wooden token with a cream rim is an animal living on that tile.',
    draw: (
      <>
        <polygon points={hexPoints(0, 0, 36)} fill={BLANK} />
        <TokenDisc wildlife="bear" cx={0} cy={0} r={18} />
      </>
    ),
  },
  {
    key: 'chips',
    name: 'Accepts',
    detail: 'Small flat chips on an empty tile show which animals may be placed there.',
    draw: (
      <>
        <polygon points={hexPoints(0, 0, 36)} fill={BLANK} />
        {(['elk', 'salmon'] as Wildlife[]).map((w, i) => (
          <g key={w}>
            <circle cx={i ? 9 : -9} cy={0} r={8.5} fill={wildlifeColors(w).bg} stroke="var(--wl-rim)" />
            <SvgIcon name={w} cx={i ? 9 : -9} cy={0} size={12} color={wildlifeColors(w).ink} />
          </g>
        ))}
      </>
    ),
  },
  {
    key: 'keystone',
    name: 'Keystone',
    detail: 'Single-habitat tile with a pine badge. Placing its animal here earns you a nature token.',
    draw: (
      <>
        <polygon points={hexPoints(0, 0, 36)} fill="var(--hab-forest)" />
        <polygon points={hexPoints(0, 0, 29)} fill="none" stroke="var(--keystone-ring)" strokeWidth={2.5} />
        <circle cx={0} cy={24} r={7} fill="var(--token-face)" stroke="var(--wl-rim)" />
        <SvgIcon name="nature" cx={0} cy={24} size={10} color="var(--hab-forest)" />
      </>
    ),
  },
  {
    key: 'nature',
    name: 'Nature token',
    detail: 'Spend one to take any tile and any token, or to replace market tokens. Each left over is 1 point.',
    draw: (
      <>
        <circle cx={0} cy={0} r={28} fill="var(--token-face)" stroke="var(--wl-rim)" strokeWidth={2} />
        <SvgIcon name="nature" cx={0} cy={0} size={38} color="var(--hab-forest)" />
      </>
    ),
  },
  {
    key: 'target',
    name: 'You can place here',
    detail: 'Dashed orange spaces are where the current tile or token can go.',
    draw: <polygon points={hexPoints(0, 0, 33)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={3} strokeDasharray="7 5" />,
  },
  {
    key: 'pending',
    name: 'This turn',
    detail: 'An orange outline or ring marks the tile and token you are placing, until you confirm.',
    draw: (
      <>
        <polygon points={hexPoints(0, 0, 35)} fill={BLANK} stroke="var(--accent)" strokeWidth={4} />
        <TokenDisc wildlife="fox" cx={0} cy={0} r={16} highlight />
      </>
    ),
  },
];

/**
 * Key to the board: habitat colours and textures, animal tokens, and symbols. `detailed` adds a
 * sentence per symbol (help dialog); the compact form is the sidebar panel.
 */
export function Legend({ detailed }: { detailed?: boolean }) {
  const px = detailed ? 40 : 30;
  return (
    <div className={`legend ${detailed ? 'detailed' : ''}`}>
      <div className="legend-group">
        <h3 className="legend-heading">Habitats</h3>
        <ul className="legend-list">
          {HABITATS.map((h) => (
            <li key={h}>
              <HabitatSwatch h={h} px={px} />
              <span>{cap(h)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="legend-group">
        <h3 className="legend-heading">Animals</h3>
        <ul className="legend-list">
          {WILDLIFE.map((w) => (
            <li key={w}>
              <AnimalSwatch w={w} px={px} />
              <span>{cap(w)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="legend-group">
        <h3 className="legend-heading">Symbols</h3>
        <ul className="legend-list symbols">
          {SYMBOLS.map((s) => (
            <li key={s.key} title={detailed ? undefined : s.detail}>
              <Swatch px={detailed ? 48 : px}>{s.draw}</Swatch>
              <span className="legend-text">
                <span>{s.name}</span>
                {detailed && <span className="muted small">{s.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The turn steps, shared by the home page and the help dialog. */
export function HowATurnWorks() {
  return (
    <>
      <ol className="turn-steps">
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
          A token on a single-habitat <em>keystone</em> tile earns a <Icon name="nature" /> nature token. Spend one to
          take any tile and any token, or to swap tokens.
        </li>
      </ol>
      <p className="muted small">
        After 20 turns each, score each animal's card, your largest area of each habitat (with a bonus for the
        largest), and 1 point per unused nature token.
      </p>
    </>
  );
}
