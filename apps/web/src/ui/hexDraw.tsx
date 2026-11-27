import { getTileDef, isKeystone } from '@cascadia/core';
import type { Habitat, Hex, Rotation, Wildlife } from '@cascadia/core';
import { SvgIcon } from './Icon.tsx';

export const HABITAT_COLOR: Record<Habitat, string> = {
  mountain: 'var(--hab-mountain)',
  forest: 'var(--hab-forest)',
  prairie: 'var(--hab-prairie)',
  wetland: 'var(--hab-wetland)',
  river: 'var(--hab-river)',
};

export const HEX_SIZE = 36;
const SQRT3 = Math.sqrt(3);

/** Pixel centre of a pointy-top axial hex. */
export function hexCenter(h: Hex, size = HEX_SIZE): { x: number; y: number } {
  return { x: size * SQRT3 * (h.q + h.r / 2), y: size * 1.5 * h.r };
}

/** Corner k (0 = top, clockwise). Edge d (NE=0 … NW=5) runs from corner d to corner d+1. */
function corner(cx: number, cy: number, size: number, k: number): string {
  const a = ((60 * k - 90) * Math.PI) / 180;
  return `${(cx + size * Math.cos(a)).toFixed(2)},${(cy + size * Math.sin(a)).toFixed(2)}`;
}

export function hexPoints(cx: number, cy: number, size = HEX_SIZE): string {
  return [0, 1, 2, 3, 4, 5].map((k) => corner(cx, cy, size, k)).join(' ');
}

/** Half of a hex covering edges start, start+1, start+2. */
function halfPoints(cx: number, cy: number, size: number, start: number): string {
  return [0, 1, 2, 3].map((i) => corner(cx, cy, size, start + i)).join(' ');
}

/** Fill and icon colours for a wildlife token, from the theme. */
export const wildlifeColors = (w: Wildlife) => ({ bg: `var(--wl-${w})`, ink: `var(--wl-${w}-ink)` });

/**
 * A wooden wildlife token: the animal's colour inside a cream rim, with a drop shadow so it
 * clearly sits on top of the tile (unlike the flat option chips). `highlight` adds an accent
 * ring, used for the token being placed this turn.
 */
export function TokenDisc({
  wildlife,
  cx,
  cy,
  r,
  highlight,
}: {
  wildlife: Wildlife;
  cx: number;
  cy: number;
  r: number;
  highlight?: boolean;
}) {
  const { bg, ink } = wildlifeColors(wildlife);
  return (
    <g className="token-disc">
      {highlight && <circle cx={cx} cy={cy} r={r * 1.22} fill="none" stroke="var(--accent)" strokeWidth={r * 0.16} />}
      <circle cx={cx} cy={cy} r={r} fill="var(--token-face)" filter="url(#token-shadow)" />
      <circle cx={cx} cy={cy} r={r * 0.82} fill={bg} stroke="var(--wl-rim)" strokeWidth={r * 0.06} />
      <SvgIcon name={wildlife} cx={cx} cy={cy} size={r * 1.25} color={ink} />
    </g>
  );
}

/** Small chips showing which wildlife a tile accepts. */
function OptionChips({ wildlife, cx, cy, size }: { wildlife: Wildlife[]; cx: number; cy: number; size: number }) {
  const r = size * (wildlife.length === 3 ? 0.2 : wildlife.length === 2 ? 0.23 : 0.3);
  const gap = r * 2.15;
  const positions =
    wildlife.length === 3
      ? [
          { x: cx - gap / 2, y: cy - r * 0.9 },
          { x: cx + gap / 2, y: cy - r * 0.9 },
          { x: cx, y: cy + r * 1.0 },
        ]
      : wildlife.map((_, i) => ({ x: cx + (i - (wildlife.length - 1) / 2) * gap, y: cy }));
  return (
    <g>
      {wildlife.map((w, i) => (
        <g key={w}>
          <circle cx={positions[i]!.x} cy={positions[i]!.y} r={r} fill={wildlifeColors(w).bg} stroke="var(--wl-rim)" strokeWidth={r * 0.1} />
          <SvgIcon name={w} cx={positions[i]!.x} cy={positions[i]!.y} size={r * 1.5} color={wildlifeColors(w).ink} />
        </g>
      ))}
    </g>
  );
}

/** The nature-token symbol on keystone tiles: placing a token here earns one. */
function KeystoneBadge({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g aria-hidden>
      <circle cx={cx} cy={cy} r={r} fill="var(--token-face)" stroke="var(--wl-rim)" strokeWidth={r * 0.12} />
      <SvgIcon name="nature" cx={cx} cy={cy} size={r * 1.5} color="var(--hab-forest)" />
    </g>
  );
}

export interface TileShapeProps {
  tileId: string;
  rotation: Rotation;
  token: Wildlife | null;
  cx: number;
  cy: number;
  size?: number;
  faded?: boolean;
}

/** One habitat tile: habitat colours, keystone ring, and either the placed token or the options. */
export function TileShape({ tileId, rotation, token, cx, cy, size = HEX_SIZE, faded }: TileShapeProps) {
  const def = getTileDef(tileId);
  const inner = size - 1;
  return (
    <g className="tile-shape" opacity={faded ? 0.8 : 1}>
      {def.habitats.length === 1 ? (
        <>
          <polygon points={hexPoints(cx, cy, inner)} fill={HABITAT_COLOR[def.habitats[0]]} />
          <polygon points={hexPoints(cx, cy, inner)} fill={`url(#tex-${def.habitats[0]})`} />
        </>
      ) : (
        <>
          <polygon points={halfPoints(cx, cy, inner, rotation)} fill={HABITAT_COLOR[def.habitats[0]]} />
          <polygon points={halfPoints(cx, cy, inner, rotation)} fill={`url(#tex-${def.habitats[0]})`} />
          <polygon points={halfPoints(cx, cy, inner, rotation + 3)} fill={HABITAT_COLOR[def.habitats[1]]} />
          <polygon points={halfPoints(cx, cy, inner, rotation + 3)} fill={`url(#tex-${def.habitats[1]})`} />
        </>
      )}
      <polygon className="tile-outline" points={hexPoints(cx, cy, inner)} fill="none" stroke="var(--tile-edge)" strokeWidth={1.25} />
      {isKeystone(def) && (
        <polygon points={hexPoints(cx, cy, size * 0.8)} fill="none" stroke="var(--keystone-ring)" strokeWidth={1.5} />
      )}
      {isKeystone(def) && <KeystoneBadge cx={cx} cy={cy + size * 0.68} r={size * 0.15} />}
      {token ? (
        <TokenDisc wildlife={token} cx={cx} cy={cy} r={size * 0.48} />
      ) : (
        <OptionChips wildlife={def.wildlife} cx={cx} cy={cy} size={size} />
      )}
    </g>
  );
}
