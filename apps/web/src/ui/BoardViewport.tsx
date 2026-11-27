import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';

export interface BoardViewportProps {
  /** Natural size of the content (the board's SVG frame). */
  contentWidth: number;
  contentHeight: number;
  /** Change this to re-fit the view (e.g. when a tile is added or another area is shown). */
  fitKey: string;
  children: ReactNode;
}

const MAX_FIT = 1.4;

/** Pan (drag), zoom (wheel / pinch / buttons) and auto-fit around the board. */
export function BoardViewport({ contentWidth, contentHeight, fitKey, children }: BoardViewportProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      // Re-fit on real resizes only: the board's height now follows the window, and the turn bar
      // under it gaining or losing a line shouldn't reset the player's zoom.
      setBox((b) => (b && Math.abs(b.w - width) < 8 && Math.abs(b.h - height) < 64 ? b : { w: width, h: height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = box ? Math.min(MAX_FIT, (box.w - 24) / contentWidth, (box.h - 24) / contentHeight) : 1;
  const minScale = Math.min(0.3, fit);

  return (
    <div className="viewport" ref={frame}>
      {box && (
        <TransformWrapper
          key={`${fitKey}:${Math.round(box.w)}x${Math.round(box.h)}`}
          initialScale={fit}
          minScale={minScale}
          maxScale={3}
          centerOnInit
          onInit={(ref) => requestAnimationFrame(() => ref.centerView(fit, 0))}
          limitToBounds={false}
          doubleClick={{ disabled: true }}
          wheel={{ step: 0.08 }}
          panning={{ excluded: ['target', 'drag-piece'], velocityDisabled: true }}
        >
          {({ zoomIn, zoomOut, centerView }) => (
            <>
              <div className="zoom-controls" role="toolbar" aria-label="Board view">
                <button type="button" className="icon-button" onClick={() => zoomIn(0.25)} aria-label="Zoom in">
                  +
                </button>
                <button type="button" className="icon-button" onClick={() => zoomOut(0.25)} aria-label="Zoom out">
                  −
                </button>
                <button type="button" className="icon-button" onClick={() => centerView(fit)} aria-label="Fit board to view" title="Fit">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                  </svg>
                </button>
              </div>
              <TransformComponent wrapperClass="viewport-wrapper" contentClass="viewport-content">
                {children}
              </TransformComponent>
            </>
          )}
        </TransformWrapper>
      )}
    </div>
  );
}
