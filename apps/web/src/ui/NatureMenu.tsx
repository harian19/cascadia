import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Icon } from './Icon.tsx';

export interface NatureMenuProps {
  count: number;
  disabled: boolean;
  onPickAny: () => void;
  onReplaceTokens: () => void;
}

/** "Use a nature token" button with the two choices in a popover. */
export function NatureMenu({ count, disabled, onPickAny, onReplaceTokens }: NatureMenuProps) {
  const [open, setOpen] = useState(false);
  const choose = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="nature-trigger"
          disabled={disabled || count === 0}
          aria-label={`Use a nature token (${count} left)`}
        >
          <Icon name="nature" /> Nature token <span className="count num">{count}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover panel" side="bottom" align="end" sideOffset={6}>
          <p className="popover-title">Spend 1 nature token to…</p>
          <button type="button" className="menu-item" onClick={choose(onPickAny)}>
            <strong>Take any tile + any token</strong>
            <span className="muted small">From two different slots.</span>
          </button>
          <button type="button" className="menu-item" onClick={choose(onReplaceTokens)}>
            <strong>Replace tokens</strong>
            <span className="muted small">Choose any tokens to swap for new ones.</span>
          </button>
          <Popover.Arrow className="popover-arrow" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
