import { useState } from 'react';
import type { FormEvent } from 'react';
import { MAX_NAME_LENGTH, defaultName } from '../state/playerNames.ts';
import { Dialog } from './Dialog.tsx';

/** One labelled text box per seat; seats not in `editable` are shown but locked. */
export function NameFields({
  values,
  onChange,
  editable,
}: {
  values: string[];
  onChange: (seat: number, value: string) => void;
  editable?: (seat: number) => boolean;
}) {
  return (
    <div className="name-fields">
      {values.map((value, seat) => {
        const canEdit = editable ? editable(seat) : true;
        return (
          <label key={seat} className="name-field">
            <span className="name-label">{defaultName(seat)}</span>
            <input
              type="text"
              value={value}
              placeholder={defaultName(seat)}
              maxLength={MAX_NAME_LENGTH}
              autoComplete="off"
              spellCheck={false}
              disabled={!canEdit}
              onChange={(e) => onChange(seat, e.target.value)}
            />
          </label>
        );
      })}
    </div>
  );
}

/** "Edit names" dialog during a game. In one-tab-per-player mode only your own seat is editable. */
export function NamesDialog({
  open,
  onOpenChange,
  typed,
  editable,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  typed: string[];
  editable: (seat: number) => boolean;
  onSave: (names: string[]) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Player names" description="Leave a name blank to use the default.">
      {/* Re-mounted on each open so it starts from the current names. */}
      {open && <NamesForm typed={typed} editable={editable} onSave={onSave} onCancel={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function NamesForm({
  typed,
  editable,
  onSave,
  onCancel,
}: {
  typed: string[];
  editable: (seat: number) => boolean;
  onSave: (names: string[]) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(typed);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(draft);
  };
  return (
    <form onSubmit={submit}>
      <NameFields values={draft} editable={editable} onChange={(seat, v) => setDraft((d) => d.map((n, i) => (i === seat ? v : n)))} />
      <div className="dialog-actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary">
          Save
        </button>
      </div>
    </form>
  );
}
