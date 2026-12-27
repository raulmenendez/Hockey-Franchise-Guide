import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';

/** Past this share of the width, letting go sends it away. */
const THRESHOLD = 0.25;

/**
 * Swipe something away to either side. Short of the threshold it slides back; vertical scrolling
 * still works, and the tap that ends a swipe does not press the buttons inside.
 */
export function useSwipeAway(onAway: () => void) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragging = useRef(false);
  const swallow = useRef(false);
  const width = useRef(1);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);

  const reset = () => { start.current = null; dragging.current = false; setDx(0); };
  const style: CSSProperties = {
    touchAction: 'pan-y',
    transform: leaving ? `translateX(${leaving * 110}%)` : dx ? `translateX(${dx}px)` : undefined,
    opacity: leaving ? 0 : dx ? Math.max(0.4, 1 - Math.abs(dx) / width.current) : undefined,
    transition: dx && !leaving ? 'none' : 'transform 180ms ease-out, opacity 180ms ease-out',
    userSelect: dx ? 'none' : undefined,
  };

  return {
    style,
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      swallow.current = false;
      if (leaving || (e.pointerType === 'mouse' && e.button !== 0)) return;
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      width.current = e.currentTarget.getBoundingClientRect().width || 1;
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      const mx = e.clientX - s.x, my = e.clientY - s.y;
      if (!dragging.current) {
        if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) { start.current = null; return; } // scrolling
        if (Math.abs(mx) < 10) return;
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        window.getSelection()?.removeAllRanges(); // a mouse drag would select text
      }
      setDx(mx);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s || !dragging.current) { start.current = null; return; }
      swallow.current = true;
      const mx = e.clientX - s.x;
      if (Math.abs(mx) / width.current < THRESHOLD) { reset(); return; }
      start.current = null;
      dragging.current = false;
      setLeaving(mx > 0 ? 1 : -1);
      window.setTimeout(onAway, 180);
    },
    onPointerCancel: reset,
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); }
    },
  };
}
