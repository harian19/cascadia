import { getTileDef, isKeystone } from '@cascadia/core';
import type { Habitat, Hex, Rotation, Wildlife } from '@cascadia/core';

export const HABITAT_COLOR: Record<Habitat, string> = {
  mountain: '#9a9fa6',
  forest: '#2f6b3a',
  prairie: '#dcbf55',
  wetland: '#7aa983',
  river: '#4a8fc9',
};

export const WILDLIFE_ICON: Record<Wildlife, string> = {
  bear: '🐻',
  elk: '🦌',
  salmon: '🐟',
  hawk: '🦅',
  fox: '🦊',
};

export const HEX_SIZE = 32;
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
    <g opacity={faded ? 0.75 : 1}>
      {def.habitats.length === 1 ? (
        <polygon points={hexPoints(cx, cy, inner)} fill={HABITAT_COLOR[def.habitats[0]]} />
      ) : (
        <>
          <polygon points={halfPoints(cx, cy, inner, rotation)} fill={HABITAT_COLOR[def.habitats[0]]} />
          <polygon points={halfPoints(cx, cy, inner, rotation + 3)} fill={HABITAT_COLOR[def.habitats[1]]} />
        </>
      )}
      <polygon points={hexPoints(cx, cy, inner)} fill="none" stroke="var(--tile-edge)" strokeWidth={1} />
      {isKeystone(def) && (
        <circle cx={cx} cy={cy} r={size * 0.62} fill="none" stroke="var(--keystone)" strokeWidth={2} strokeDasharray="3 3" />
      )}
      {token ? (
        <>
          <circle cx={cx} cy={cy} r={size * 0.45} fill="var(--token-bg)" stroke="var(--token-edge)" strokeWidth={1.5} />
          <text x={cx} y={cy} fontSize={size * 0.55} textAnchor="middle" dominantBaseline="central">
            {WILDLIFE_ICON[token]}
          </text>
        </>
      ) : (
        <text x={cx} y={cy} fontSize={size * (def.wildlife.length === 3 ? 0.3 : 0.38)} textAnchor="middle" dominantBaseline="central">
          {def.wildlife.map((w) => WILDLIFE_ICON[w]).join('')}
        </text>
      )}
    </g>
  );
}
