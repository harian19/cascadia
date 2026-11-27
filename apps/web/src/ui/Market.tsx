import { SLOTS } from '@cascadia/core';
import type { Market as MarketData, SlotIndex } from '@cascadia/core';
import type { PointerEvent } from 'react';
import * as motion from 'motion/react-m';
import type { DraftMode } from '../state/turnDraft.ts';
import { HEX_SIZE, TileShape, TokenDisc } from './hexDraw.tsx';
import { hoverTip } from './HoverTip.tsx';
import { TileInfo, TokenInfo } from './TileInfo.tsx';

export interface MarketProps {
  market: MarketData;
  mode: DraftMode;
  tileSlot: SlotIndex | null;
  tokenSlot: SlotIndex | null;
  wipeSelection: SlotIndex[];
  disabled: boolean;
  onPickPair: (slot: SlotIndex) => void;
  onPickTile: (slot: SlotIndex) => void;
  onPickToken: (slot: SlotIndex) => void;
  onToggleWipe: (slot: SlotIndex) => void;
  /** Bumped per slot whenever its token is redrawn, so a same-species redraw still animates. */
  tokenVersions?: readonly number[];
  /** Press handlers that start a drag, for slots whose tile / token can be dragged right now. */
  grabTile?: (slot: SlotIndex) => ((e: PointerEvent) => void) | undefined;
  grabToken?: (slot: SlotIndex) => ((e: PointerEvent) => void) | undefined;
}

const TILE = HEX_SIZE * 1.15;

/** The 4 tile + token pairs. Vertical on wide screens, a row on narrow ones (CSS). */
export function Market(props: MarketProps) {
  const { market, mode, tileSlot, tokenSlot, wipeSelection, disabled, tokenVersions } = props;
  return (
    <ol className={`market mode-${mode}`} aria-label="Market">
      {SLOTS.map((slot) => {
        const m = market[slot];
        const tileSelected = tileSlot === slot;
        const tokenSelected = tokenSlot === slot || wipeSelection.includes(slot);
        const tileClick = () => (mode === 'pair' ? props.onPickPair(slot) : props.onPickTile(slot));
        const onGrabTile = props.grabTile?.(slot);
        const onGrabToken = props.grabToken?.(slot);
        const tokenClick = () =>
          mode === 'pair' ? props.onPickPair(slot) : mode === 'naturePick' ? props.onPickToken(slot) : props.onToggleWipe(slot);
        return (
          <li key={slot} className={`slot ${tileSelected && tokenSelected ? 'selected' : ''}`}>
            <button
              type="button"
              className={`slot-tile ${tileSelected ? 'selected' : ''} ${onGrabTile ? 'draggable' : ''}`}
              onPointerDown={onGrabTile}
              disabled={disabled || !m.tileId || mode === 'natureWipe'}
              onClick={tileClick}
              aria-label={`Slot ${slot + 1} tile`}
              aria-pressed={tileSelected}
              {...(m.tileId ? hoverTip(() => <TileInfo tileId={m.tileId!} token={null} />) : {})}
            >
              {m.tileId ? (
                <motion.svg
                  key={m.tileId}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  viewBox={`${-TILE} ${-TILE} ${2 * TILE} ${2 * TILE}`}
                  width={2 * TILE}
                  height={2 * TILE}
                  aria-hidden
                >
                  <TileShape tileId={m.tileId} rotation={0} token={null} cx={0} cy={0} size={TILE} />
                </motion.svg>
              ) : (
                <span className="empty">—</span>
              )}
            </button>
            <button
              type="button"
              className={`slot-token ${tokenSelected ? 'selected' : ''} ${onGrabToken ? 'draggable' : ''}`}
              onPointerDown={onGrabToken}
              disabled={disabled || !m.token}
              onClick={tokenClick}
              aria-label={`Slot ${slot + 1} token${m.token ? `: ${m.token}` : ''}`}
              aria-pressed={tokenSelected}
              {...(m.token ? hoverTip(() => <TokenInfo wildlife={m.token!} />) : {})}
            >
              {m.token ? (
                <motion.svg
                  key={`${m.token}-${tokenVersions?.[slot] ?? 0}`}
                  initial={{ opacity: 0, scale: 0.4, rotate: -40 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 22, delay: slot * 0.04 }}
                  viewBox="-24 -24 48 48"
                  width={46}
                  height={46}
                  aria-hidden
                >
                  <TokenDisc wildlife={m.token} cx={0} cy={0} r={20} />
                </motion.svg>
              ) : (
                <span className="empty">—</span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
