import { useEffect, useSyncExternalStore } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';

/**
 * A small info card that follows the mouse. Components spread `hoverTip(() => content)` onto
 * the element to describe; <HoverTipLayer/> (mounted once) draws the card. The card never takes
 * clicks. Touch has no hover: with `longPress`, holding a finger still on the element shows the
 * card until the next tap.
 */

interface Tip {
  x: number;
  y: number;
  content: ReactNode;
  /** Who showed the card, so they can highlight what it describes (see useHoverOwner). */
  owner?: string;
  /** Shown by a long press: stays until the next press, whatever the pointer does. */
  pinned?: boolean;
}

let current: Tip | null = null;
let touchedThisEvent = false;
const listeners = new Set<() => void>();

const LONG_PRESS_MS = 450;
const LONG_PRESS_SLOP = 8;
let press: { timer: number; x: number; y: number } | null = null;
/** Set when a long press showed a card, so the tap that ends it doesn't also act. */
let longPressed = false;

function cancelPress() {
  if (press) window.clearTimeout(press.timer);
  press = null;
}

/** True (once) if the click being handled ends a long press that showed a card. */
export function consumeLongPress(): boolean {
  const was = longPressed;
  longPressed = false;
  return was;
}

function set(tip: Tip | null) {
  if (tip === null && current === null) return;
  current = tip;
  for (const l of listeners) l();
}

export interface HoverTipOptions {
  owner?: string;
  /** Also show the card on a touch long press. Adds an onPointerDown handler. */
  longPress?: boolean;
}

export function hoverTip(content: () => ReactNode, { owner, longPress }: HoverTipOptions = {}) {
  const handlers = {
    onPointerMove(e: ReactPointerEvent) {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > LONG_PRESS_SLOP) cancelPress();
      if (e.pointerType !== 'mouse' || current?.pinned) return;
      // A press usually starts a drag of the board: keep the card out of the way.
      if (e.buttons !== 0) return set(null);
      touchedThisEvent = true;
      set({ x: e.clientX, y: e.clientY, content: content(), owner });
    },
    onPointerLeave() {
      if (!current?.pinned) set(null);
    },
  };
  if (!longPress) return handlers;
  return {
    ...handlers,
    onPointerDown(e: ReactPointerEvent) {
      if (e.pointerType === 'mouse') return;
      cancelPress();
      const { clientX: x, clientY: y } = e;
      press = {
        x,
        y,
        timer: window.setTimeout(() => {
          press = null;
          longPressed = true;
          set({ x, y: y - 24, content: content(), owner, pinned: true });
        }, LONG_PRESS_MS),
      };
    },
  };
}

/** The owner of the card on screen, if any (see HoverTipOptions.owner). */
export function useHoverOwner(): string | null {
  return useSyncExternalStore(subscribe, () => current?.owner ?? null);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

const OFFSET = 14;

export function HoverTipLayer() {
  const tip = useSyncExternalStore(subscribe, () => current);

  useEffect(() => {
    // If the pointer moved and no described element claimed it (for example the tile under it
    // was just replaced, so it never got a "leave"), hide the card. React's handlers run before
    // this window listener, so the flag reflects this event.
    const onMove = () => {
      if (!touchedThisEvent && !current?.pinned) set(null);
      touchedThisEvent = false;
    };
    const hide = () => set(null);
    // Every new press starts fresh: the flag is only for the click that ends a long press.
    const onDown = () => {
      longPressed = false;
      hide();
    };
    const endPress = () => cancelPress();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('wheel', hide, { passive: true });
    window.addEventListener('blur', hide);
    window.addEventListener('pointerup', endPress);
    window.addEventListener('pointercancel', endPress);
    return () => {
      window.removeEventListener('pointerup', endPress);
      window.removeEventListener('pointercancel', endPress);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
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
