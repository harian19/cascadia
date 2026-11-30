import { hexKey, legalTileHexes, parseHexKey } from '@cascadia/core';
import type { Hex, PlayerBoard, Rotation, Wildlife } from '@cascadia/core';
import { useId, useMemo } from 'react';
import type { PointerEvent } from 'react';
import * as motion from 'motion/react-m';
import { HABITAT_COLOR, HEX_SIZE, TileShape, TokenDisc, hexCenter, hexPoints } from './hexDraw.tsx';
import { boardInsight } from './boardInsight.ts';
import { consumeLongPress, hoverTip, useHoverOwner } from './HoverTip.tsx';
import { TileInfo } from './TileInfo.tsx';

export interface BoardProps {
  board: PlayerBoard;
  label: string;
  /** Hexes the player can click right now, and what clicking does. */
  targets?: Hex[];
  targetKind?: 'tile' | 'token';
  onTarget?: (h: Hex) => void;
  pendingTile?: { at: Hex; tileId: string; rotation: Rotation } | null;
  pendingToken?: { at: Hex; wildlife: Wildlife } | null;
  /** Press handlers to drag this turn's tile / token to another space. */
  onGrabTile?: (e: PointerEvent) => void;
  onGrabToken?: (e: PointerEvent) => void;
  /** "q,r" of the target a dragged piece is over, to highlight it. */
  dropOver?: string | null;
  size?: number;
  /** Frame only the placed tiles (no room for new ones), for small read-only previews. */
  tight?: boolean;
}

/**
 * The board's drawing frame: every placed tile plus the ring of empty spaces around them.
 * Targets and the pending tile always sit inside it, so the frame doesn't move mid-turn.
 * `tight` leaves out the empty ring.
 */
export function boardFrame(board: PlayerBoard, size = HEX_SIZE, tight = false) {
  const placed = Object.keys(board.tiles).map(parseHexKey);
  const hexes = tight ? placed : [...placed, ...legalTileHexes(board)];
  const xs = hexes.map((h) => hexCenter(h, size).x);
  const ys = hexes.map((h) => hexCenter(h, size).y);
  const pad = size * 1.1;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  return { minX, minY, width: Math.max(...xs) - minX + pad, height: Math.max(...ys) - minY + pad };
}

export function Board({
  board,
  label,
  targets = [],
  targetKind,
  onTarget,
  pendingTile,
  pendingToken,
  size = HEX_SIZE,
  tight,
  onGrabTile,
  onGrabToken,
  dropOver,
}: BoardProps) {
  const placed = Object.entries(board.tiles).map(([k, t]) => ({ at: parseHexKey(k), ...t }));
  const { minX, minY, width, height } = boardFrame(board, size, tight);

  // Hovering (or long-pressing) a placed tile describes it and outlines what it scores with.
  const insightOf = useMemo(() => boardInsight(board), [board]);
  const id = useId();
  const owner = useHoverOwner();
  const focusKey = owner?.startsWith(`${id}|`) ? owner.slice(id.length + 1) : null;
  const focus = focusKey ? insightOf(focusKey) : null;
  const lit = new Set<string>(focus ? [...focus.habitats.flatMap((h) => h.tiles), ...(focus.wildlife?.hexes ?? [])] : []);
  const describe = (key: string) => {
    const t = board.tiles[key]!;
    return hoverTip(() => <TileInfo tileId={t.tileId} token={t.token} insight={insightOf(key)} />, { owner: `${id}|${key}`, longPress: true });
  };

  return (
    <svg
      className={`board ${focus ? 'has-focus' : ''}`}
      viewBox={`${minX} ${minY} ${width} ${height}`}
      width={width}
      height={height}
      role="group"
      aria-label={label}
    >
      {placed.map((p) => {
        const c = hexCenter(p.at, size);
        const key = hexKey(p.at);
        return (
          <g key={key} className={`placed ${lit.has(key) ? 'lit' : ''}`} {...describe(key)}>
            <TileShape tileId={p.tileId} rotation={p.rotation} token={p.token} cx={c.x} cy={c.y} size={size} />
          </g>
        );
      })}
      {focus && (
        <g className="insight-overlay" aria-hidden>
          {focus.habitats.map((h, i) =>
            h.tiles.length > 1
              ? h.tiles.map((k) => {
                  const c = hexCenter(parseHexKey(k), size);
                  return (
                    <polygon
                      key={`${h.habitat}-${k}`}
                      points={hexPoints(c.x, c.y, size - 3 - i * 5)}
                      fill="none"
                      stroke={HABITAT_COLOR[h.habitat]}
                      strokeWidth={4}
                      strokeLinejoin="round"
                      style={{ filter: 'drop-shadow(0 0 1.5px var(--ink))' }}
                    />
                  );
                })
              : null,
          )}
          {focus.wildlife?.hexes.map((k) => {
            const c = hexCenter(parseHexKey(k), size);
            return <circle key={`w-${k}`} cx={c.x} cy={c.y} r={size * 0.56} fill="none" stroke="var(--accent)" strokeWidth={3.5} />;
          })}
        </g>
      )}
      {pendingTile && (
        <motion.g
          key={`pending-${hexKey(pendingTile.at)}`}
          className={`pending ${onGrabTile ? 'drag-piece' : ''}`}
          onPointerDown={onGrabTile}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          initial={{ opacity: 0, scale: 1.25 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        >
          <TileShape
            tileId={pendingTile.tileId}
            rotation={pendingTile.rotation}
            token={null}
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
        </motion.g>
      )}
      {pendingToken && (
        <motion.g
          key={`token-${hexKey(pendingToken.at)}`}
          className={onGrabToken ? 'drag-piece' : undefined}
          onPointerDown={onGrabToken}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          initial={{ opacity: 0, scale: 1.6, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 24 }}
        >
          <TokenDisc
            wildlife={pendingToken.wildlife}
            cx={hexCenter(pendingToken.at, size).x}
            cy={hexCenter(pendingToken.at, size).y}
            r={size * 0.48}
            highlight
          />
        </motion.g>
      )}
      {targets.map((h) => {
        const c = hexCenter(h, size);
        const name = targetKind === 'token' ? 'Place token here' : 'Place tile here';
        // Token targets sit over placed tiles: keep describing the tile underneath.
        const under = board.tiles[hexKey(h)];
        return (
          <g
            key={`t-${hexKey(h)}`}
            {...(under ? describe(hexKey(h)) : {})}
            className={`target target-${targetKind ?? 'tile'} ${dropOver === `${h.q},${h.r}` ? 'drop-over' : ''}`}
            data-drop={targetKind ?? 'tile'}
            data-q={h.q}
            data-r={h.r}
            role="button"
            tabIndex={0}
            aria-label={`${name} (${h.q}, ${h.r})`}
            onClick={() => {
              // Lifting the finger after a long press only shows the card.
              if (!consumeLongPress()) onTarget?.(h);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              // Stop the same keystroke from also activating whatever gets focus next.
              e.preventDefault();
              e.stopPropagation();
              onTarget?.(h);
            }}
          >
            <polygon points={hexPoints(c.x, c.y, size - 3)} />
          </g>
        );
      })}
    </svg>
  );
}
