import { SLOTS } from '@cascadia/core';
import type { Market as MarketData, SlotIndex } from '@cascadia/core';
import { HEX_SIZE, TileShape, TokenDisc } from './hexDraw.tsx';

export type MarketMode = 'pair' | 'naturePick' | 'natureWipe';

export interface MarketProps {
  market: MarketData;
  mode: MarketMode;
  tileSlot: SlotIndex | null;
  tokenSlot: SlotIndex | null;
  wipeSelection: SlotIndex[];
  disabled: boolean;
  onPickPair: (slot: SlotIndex) => void;
  onPickTile: (slot: SlotIndex) => void;
  onPickToken: (slot: SlotIndex) => void;
  onToggleWipe: (slot: SlotIndex) => void;
}

export function Market(props: MarketProps) {
  const { market, mode, tileSlot, tokenSlot, wipeSelection, disabled } = props;
  const s = HEX_SIZE;
  return (
    <div className="market" role="group" aria-label="Market">
      {SLOTS.map((slot) => {
        const m = market[slot];
        const tileSelected = tileSlot === slot;
        const tokenSelected = tokenSlot === slot || wipeSelection.includes(slot);
        const tileClick = () => (mode === 'pair' ? props.onPickPair(slot) : mode === 'naturePick' ? props.onPickTile(slot) : undefined);
        const tokenClick = () =>
          mode === 'pair' ? props.onPickPair(slot) : mode === 'naturePick' ? props.onPickToken(slot) : props.onToggleWipe(slot);
        return (
          <div key={slot} className={`slot ${tileSelected && tokenSelected ? 'selected' : ''}`}>
            <button
              type="button"
              className={`slot-tile ${tileSelected ? 'selected' : ''}`}
              disabled={disabled || !m.tileId || mode === 'natureWipe'}
              onClick={tileClick}
              aria-label={`Slot ${slot + 1} tile`}
            >
              {m.tileId ? (
                <svg viewBox={`${-s} ${-s} ${2 * s} ${2 * s}`} width={2 * s} height={2 * s}>
                  <TileShape tileId={m.tileId} rotation={0} token={null} cx={0} cy={0} />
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
            >
              {m.token ? (
                <svg viewBox="-20 -20 40 40" width={40} height={40} aria-hidden>
                  <TokenDisc wildlife={m.token} cx={0} cy={0} r={17} />
                </svg>
              ) : (
                '—'
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}
