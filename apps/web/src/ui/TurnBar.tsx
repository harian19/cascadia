import type { Dispatch } from 'react';
import type { Draft, DraftAction, DraftView } from '../state/turnDraft.ts';
import { Icon } from './Icon.tsx';

export interface TurnBarProps {
  draft: Draft;
  view: DraftView;
  playerName: string;
  error: string | null;
  dispatch: Dispatch<DraftAction>;
  onConfirm: () => void;
}

function instruction(draft: Draft, view: DraftView): string {
  switch (view.stage) {
    case 'pick':
      if (draft.mode === 'naturePick') return 'Nature token: pick any tile and any token from different slots.';
      if (draft.mode === 'natureWipe') return 'Nature token: select the tokens to replace.';
      return 'Pick a tile and token pair from the market, or drag the tile onto your area.';
    case 'tile':
      return 'Click or drag the tile onto a highlighted space. Rotate with the buttons or R / Shift+R.';
    case 'token':
      return view.tokenTargets.length
        ? `Place the ${view.wildlife} on a highlighted tile, or return it to the bag.`
        : `No tile can take the ${view.wildlife}, so it goes back to the bag.`;
    case 'confirm':
      return 'Happy with it? Confirm your turn.';
  }
}

function RotateIcon({ flip }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v4.5h-4.5" />
    </svg>
  );
}

/** The placement half of a turn: instructions plus rotate / return / confirm / cancel. */
export function TurnBar({ draft, view, playerName, error, dispatch, onConfirm }: TurnBarProps) {
  const busy = draft.mode !== 'pair' || view.stage !== 'pick';
  return (
    <div className="turnbar" role="region" aria-label="Turn controls">
      <div className="turnbar-text">
        <strong>{playerName}</strong>
        <span aria-live="polite">{instruction(draft, view)}</span>
        {error && (
          <span className="error" role="alert">
            {error}
          </span>
        )}
      </div>
      <div className="actions">
        {draft.tileAt && (
          <>
            <button type="button" className="icon-button" onClick={() => dispatch({ type: 'rotate', by: -1 })} aria-label="Rotate tile anticlockwise" title="Rotate anticlockwise (Shift+R)">
              <RotateIcon flip />
            </button>
            <button type="button" className="icon-button" onClick={() => dispatch({ type: 'rotate', by: 1 })} aria-label="Rotate tile clockwise" title="Rotate clockwise (R)">
              <RotateIcon />
            </button>
          </>
        )}
        {view.stage === 'token' && (
          <button type="button" onClick={() => dispatch({ type: 'declineToken' })}>
            {view.wildlife && <Icon name={view.wildlife} />} Return the {view.wildlife ?? 'token'}
          </button>
        )}
        {busy && (
          <button type="button" onClick={() => dispatch({ type: 'reset' })}>
            Cancel
          </button>
        )}
        {view.stage === 'confirm' && (
          <button type="button" className="primary" onClick={onConfirm}>
            Confirm turn
          </button>
        )}
      </div>
    </div>
  );
}
