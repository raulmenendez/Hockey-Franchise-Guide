import { Check, SkipForward } from 'lucide-react';
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

interface Props {
  /** Left swipe */
  onDone: () => void;
  /** Right swipe */
  onSkip: () => void;
  doneLabel: string;
  skipLabel: string;
  /** No swiping, for a card already decided */
  disabled?: boolean;
  children: ReactNode;
}

/** Past this share of the row's width the swipe counts. */
const THRESHOLD = 0.35;

/**
 * A list row that can be swiped, as in the basketball app: left for done, right for skip. Vertical
 * scrolling still works, and the tap that ends a swipe does not press the buttons of the row.
 */
export default function SwipeRow({ onDone, onSkip, doneLabel, skipLabel, disabled = false, children }: Props) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragging = useRef(false);
  const swallow = useRef(false);
  const width = useRef(1);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);

  const reset = () => { start.current = null; dragging.current = false; setDx(0); };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    swallow.current = false;
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // Text fields keep their own gestures
    if ((e.target as HTMLElement).closest('select, input')) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    width.current = e.currentTarget.getBoundingClientRect().width || 1;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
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
  };
  const up = () => {
    if (!dragging.current) { start.current = null; return; }
    swallow.current = true;
    const share = dx / width.current;
    if (Math.abs(share) < THRESHOLD) { reset(); return; }
    const dir = share > 0 ? 1 : -1;
    setLeaving(dir);
    start.current = null;
    dragging.current = false;
    window.setTimeout(() => {
      if (dir < 0) onDone(); else onSkip();
      // A card that stays in the list slides back in.
      setLeaving(0);
      setDx(0);
    }, 180);
  };

  const way = leaving || dx;
  return (
    <li className="swipe">
      {way !== 0 && (
        <div className={`sw-behind ${way < 0 ? 'done' : 'skip'} ${leaving || Math.abs(dx) / width.current >= THRESHOLD ? 'past' : ''}`} aria-hidden>
          {way < 0 ? <span>{doneLabel}<Check size={20} strokeWidth={2.5} /></span> : <span><SkipForward size={20} />{skipLabel}</span>}
        </div>
      )}
      <div className="sw-row" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={reset}
        onClickCapture={(e) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } }}
        style={way ? { transform: `translateX(${leaving ? `${leaving * 110}%` : `${dx}px`})`, transition: leaving ? undefined : 'none', userSelect: 'none' } : undefined}>
        {children}
      </div>
    </li>
  );
}
