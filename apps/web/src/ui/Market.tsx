import { SLOTS } from '@cascadia/core';
import type { Market as MarketData, SlotIndex } from '@cascadia/core';
import type { DraftMode } from '../state/turnDraft.ts';
import { HEX_SIZE, TileShape, TokenDisc } from './hexDraw.tsx';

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
}

const TILE = HEX_SIZE * 1.15;

/** The 4 tile + token pairs. Vertical on wide screens, a row on narrow ones (CSS). */
export function Market(props: MarketProps) {
  const { market, mode, tileSlot, tokenSlot, wipeSelection, disabled } = props;
  return (
    <ol className={`market mode-${mode}`} aria-label="Market">
      {SLOTS.map((slot) => {
        const m = market[slot];
        const tileSelected = tileSlot === slot;
        const tokenSelected = tokenSlot === slot || wipeSelection.includes(slot);
        const tileClick = () => (mode === 'pair' ? props.onPickPair(slot) : props.onPickTile(slot));
        const tokenClick = () =>
          mode === 'pair' ? props.onPickPair(slot) : mode === 'naturePick' ? props.onPickToken(slot) : props.onToggleWipe(slot);
        return (
          <li key={slot} className={`slot ${tileSelected && tokenSelected ? 'selected' : ''}`}>
            <button
              type="button"
              className={`slot-tile ${tileSelected ? 'selected' : ''}`}
              disabled={disabled || !m.tileId || mode === 'natureWipe'}
              onClick={tileClick}
              aria-label={`Slot ${slot + 1} tile`}
              aria-pressed={tileSelected}
            >
              {m.tileId ? (
                <svg viewBox={`${-TILE} ${-TILE} ${2 * TILE} ${2 * TILE}`} width={2 * TILE} height={2 * TILE} aria-hidden>
                  <TileShape tileId={m.tileId} rotation={0} token={null} cx={0} cy={0} size={TILE} />
                </svg>
              ) : (
                <span className="empty">—</span>
              )}
            </button>
            <button
              type="button"
              className={`slot-token ${tokenSelected ? 'selected' : ''}`}
              disabled={disabled || !m.token}
              onClick={tokenClick}
              aria-label={`Slot ${slot + 1} token${m.token ? `: ${m.token}` : ''}`}
              aria-pressed={tokenSelected}
            >
              {m.token ? (
                <svg viewBox="-22 -22 44 44" width={44} height={44} aria-hidden>
                  <TokenDisc wildlife={m.token} cx={0} cy={0} r={19} />
                </svg>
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
