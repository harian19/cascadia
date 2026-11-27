import { useEffect, useSyncExternalStore } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';

/**
 * A small info card that follows the mouse. Components spread `hoverTip(() => content)` onto
 * the element to describe; <HoverTipLayer/> (mounted once) draws the card. Mouse only: touch
 * has no hover, and the card never takes clicks.
 */

interface Tip {
  x: number;
  y: number;
  content: ReactNode;
}

let current: Tip | null = null;
let touchedThisEvent = false;
const listeners = new Set<() => void>();

function set(tip: Tip | null) {
  if (tip === null && current === null) return;
  current = tip;
  for (const l of listeners) l();
}

export function hoverTip(content: () => ReactNode) {
  return {
    onPointerMove(e: ReactPointerEvent) {
      if (e.pointerType !== 'mouse') return;
      // A press usually starts a drag of the board: keep the card out of the way.
      if (e.buttons !== 0) return set(null);
      touchedThisEvent = true;
      set({ x: e.clientX, y: e.clientY, content: content() });
    },
    onPointerLeave() {
      set(null);
    },
  };
}

const OFFSET = 14;

export function HoverTipLayer() {
  const tip = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );

  useEffect(() => {
    // If the pointer moved and no described element claimed it (for example the tile under it
    // was just replaced, so it never got a "leave"), hide the card. React's handlers run before
    // this window listener, so the flag reflects this event.
    const onMove = () => {
      if (!touchedThisEvent) set(null);
      touchedThisEvent = false;
    };
    const hide = () => set(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', hide);
    window.addEventListener('wheel', hide, { passive: true });
    window.addEventListener('blur', hide);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', hide);
      window.removeEventListener('wheel', hide);
      window.removeEventListener('blur', hide);
    };
  }, []);

  if (!tip) return null;
  // Flip to the other side of the pointer near the right or bottom edge.
  const flipX = tip.x > window.innerWidth - 260;
  const flipY = tip.y > window.innerHeight - 140;
  return (
    <div
      className="hover-tip"
      role="tooltip"
      style={{
        left: tip.x + (flipX ? -OFFSET : OFFSET),
        top: tip.y + (flipY ? -OFFSET : OFFSET),
        transform: `translate(${flipX ? '-100%' : '0'}, ${flipY ? '-100%' : '0'})`,
      }}
    >
      {tip.content}
    </div>
  );
}
