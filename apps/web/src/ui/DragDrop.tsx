import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { Hex } from '@cascadia/core';

/**
 * Drag and drop of tiles and tokens onto board spaces, using pointer events (SVG targets inside
 * the zoomable board don't work with native HTML drag and drop). A press only becomes a drag
 * after the pointer moves a few pixels, so plain clicks keep working everywhere.
 *
 * Drop targets are elements with data-drop="tile" | "token" and data-q / data-r.
 */

export type DragKind = 'tile' | 'token';

export interface DragOptions {
  kind: DragKind;
  /** What follows the pointer. */
  ghost: () => ReactNode;
  /** Called once the press turns into a drag (e.g. to select the market pair so targets show). */
  onStart?: () => void;
  onDrop: (at: Hex) => void;
}

interface Live {
  kind: DragKind;
  ghost: ReactNode;
  x: number;
  y: number;
  /** "q,r" of the drop target under the pointer, if any. */
  over: string | null;
}

interface DragApi {
  /** Spread onto a press-able element: `onPointerDown={(e) => drag.begin(e, options)}`. */
  begin: (e: ReactPointerEvent, options: DragOptions) => void;
  /** What's being dragged right now (null when nothing). */
  kind: DragKind | null;
  /** The target under the pointer, as "q,r". */
  over: string | null;
}

const DragContext = createContext<DragApi>({ begin: () => {}, kind: null, over: null });
export const useDrag = () => useContext(DragContext);

const THRESHOLD = 6;

function targetAt(x: number, y: number, kind: DragKind): HTMLElement | SVGElement | null {
  const el = document.elementFromPoint(x, y);
  return (el?.closest(`[data-drop="${kind}"]`) as HTMLElement | SVGElement | null) ?? null;
}

const keyOf = (el: Element | null) => (el ? `${el.getAttribute('data-q')},${el.getAttribute('data-r')}` : null);

export function DragProvider({ children }: { children: ReactNode }) {
  const [live, setLive] = useState<Live | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanup.current?.(), []);

  const begin = useCallback((e: ReactPointerEvent, options: DragOptions) => {
    // Mouse and pen only for now: on touch screens a press-and-move should keep scrolling the page.
    if (e.pointerType === 'touch' || e.button !== 0) return;
    cleanup.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    let started = false;

    const move = (ev: PointerEvent) => {
      if (!started) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < THRESHOLD) return;
        started = true;
        options.onStart?.();
        document.body.classList.add('dragging');
      }
      ev.preventDefault();
      const over = keyOf(targetAt(ev.clientX, ev.clientY, options.kind));
      setLive({ kind: options.kind, ghost: options.ghost(), x: ev.clientX, y: ev.clientY, over });
    };
    const up = (ev: PointerEvent) => {
      const wasDrag = started;
      stop();
      if (!wasDrag) return; // a plain click: let it through
      // The click that follows this pointerup would re-trigger whatever was pressed: swallow it.
      const swallow = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
      const target = targetAt(ev.clientX, ev.clientY, options.kind);
      if (target) {
        options.onDrop({ q: Number(target.getAttribute('data-q')), r: Number(target.getAttribute('data-r')) });
      }
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        stop();
      }
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', key, { capture: true });
      document.body.classList.remove('dragging');
      setLive(null);
      cleanup.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', key, { capture: true });
    cleanup.current = stop;
  }, []);

  const api = useMemo<DragApi>(() => ({ begin, kind: live?.kind ?? null, over: live?.over ?? null }), [begin, live]);

  return (
    <DragContext.Provider value={api}>
      {children}
      {live && (
        <div className="drag-ghost" style={{ left: live.x, top: live.y }} aria-hidden>
          {live.ghost}
        </div>
      )}
    </DragContext.Provider>
  );
}
