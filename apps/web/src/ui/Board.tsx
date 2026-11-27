import { hexKey, legalTileHexes, parseHexKey } from '@cascadia/core';
import type { Hex, PlayerBoard, Rotation, Wildlife } from '@cascadia/core';
import { HEX_SIZE, TileShape, hexCenter, hexPoints } from './hexDraw.tsx';

export interface BoardProps {
  board: PlayerBoard;
  label: string;
  /** Hexes the player can click right now, and what clicking does. */
  targets?: Hex[];
  targetKind?: 'tile' | 'token';
  onTarget?: (h: Hex) => void;
  pendingTile?: { at: Hex; tileId: string; rotation: Rotation } | null;
  pendingToken?: { at: Hex; wildlife: Wildlife } | null;
  size?: number;
}

/**
 * The board's drawing frame: every placed tile plus the ring of empty spaces around them.
 * Targets and the pending tile always sit inside it, so the frame doesn't move mid-turn.
 */
export function boardFrame(board: PlayerBoard, size = HEX_SIZE) {
  const hexes = [...Object.keys(board.tiles).map(parseHexKey), ...legalTileHexes(board)];
  const xs = hexes.map((h) => hexCenter(h, size).x);
  const ys = hexes.map((h) => hexCenter(h, size).y);
  const pad = size * 1.1;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  return { minX, minY, width: Math.max(...xs) - minX + pad, height: Math.max(...ys) - minY + pad };
}

export function Board({ board, label, targets = [], targetKind, onTarget, pendingTile, pendingToken, size = HEX_SIZE }: BoardProps) {
  const placed = Object.entries(board.tiles).map(([k, t]) => ({ at: parseHexKey(k), ...t }));
  const { minX, minY, width, height } = boardFrame(board, size);

  return (
    <svg
      className="board"
      viewBox={`${minX} ${minY} ${width} ${height}`}
      width={width}
      height={height}
      role="group"
      aria-label={label}
    >
      {placed.map((p) => {
        const c = hexCenter(p.at, size);
        const showPendingToken = pendingToken && hexKey(pendingToken.at) === hexKey(p.at);
        return (
          <TileShape
            key={hexKey(p.at)}
            tileId={p.tileId}
            rotation={p.rotation}
            token={showPendingToken ? pendingToken.wildlife : p.token}
            cx={c.x}
            cy={c.y}
            size={size}
          />
        );
      })}
      {pendingTile && (
        <g className="pending">
          <TileShape
            tileId={pendingTile.tileId}
            rotation={pendingTile.rotation}
            token={pendingToken && hexKey(pendingToken.at) === hexKey(pendingTile.at) ? pendingToken.wildlife : null}
            cx={hexCenter(pendingTile.at, size).x}
            cy={hexCenter(pendingTile.at, size).y}
            size={size}
            faded
          />
          <polygon
            points={hexPoints(hexCenter(pendingTile.at, size).x, hexCenter(pendingTile.at, size).y, size - 1)}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={3}
          />
        </g>
      )}
      {targets.map((h) => {
        const c = hexCenter(h, size);
        const name = targetKind === 'token' ? 'Place token here' : 'Place tile here';
        return (
          <g
            key={`t-${hexKey(h)}`}
            className={`target target-${targetKind ?? 'tile'}`}
            role="button"
            tabIndex={0}
            aria-label={`${name} (${h.q}, ${h.r})`}
            onClick={() => onTarget?.(h)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onTarget?.(h)}
          >
            <polygon points={hexPoints(c.x, c.y, size - 3)} />
          </g>
        );
      })}
    </svg>
  );
}
