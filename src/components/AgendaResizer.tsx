import { useEffect, useRef } from 'react';
import { t } from '../i18n';

const KEY = 'hfg-agenda-width';
const MIN = 320;
const MAX = 560;
/** Space the main column keeps however wide the agenda gets. */
const MAIN_MIN = 520;

const maxWidth = () => Math.max(MIN, Math.min(MAX, window.innerWidth - MAIN_MIN));
const clamp = (w: number) => Math.round(Math.min(maxWidth(), Math.max(MIN, w)));

/** The chosen width goes in --agenda-w; without one the column keeps the default in styles.css. */
function apply(w: number | null) {
  const root = document.documentElement.style;
  if (w === null) root.removeProperty('--agenda-w');
  else root.setProperty('--agenda-w', `${w}px`);
}

function read(): number | null {
  try {
    return Number(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

function save(w: number | null) {
  try {
    if (w === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(w));
  } catch { /* ignore */ }
}

/** Put back the remembered width, or as much of it as this window allows. */
function fit() {
  const stored = read();
  apply(stored === null ? null : clamp(stored));
}

/**
 * Drag handle on the left edge of the agenda column (PC and landscape tablets), like the basketball app.
 * Drag to resize, arrow keys to nudge, double-click to go back to the default width. The width is remembered.
 */
export default function AgendaResizer() {
  const ref = useRef<HTMLDivElement>(null);
  const stopDrag = useRef<(() => void) | null>(null);

  useEffect(() => {
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      stopDrag.current?.();
      apply(null);
    };
  }, []);

  const current = () => ref.current?.parentElement?.getBoundingClientRect().width ?? MIN;
  const set = (w: number) => {
    const c = clamp(w);
    apply(c);
    save(c);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    stopDrag.current?.();
    const { pointerId, clientX: startX } = e;
    const startW = current();
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      moved = true;
      apply(clamp(startW + startX - ev.clientX));
    };
    const stop = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      stopDrag.current = null;
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      stop();
      if (moved) set(startW + startX - ev.clientX);
    };
    const cancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      stop();
      fit();
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    stopDrag.current = stop;
  };

  return (
    <div
      ref={ref}
      className="agendaresizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t('Cambiar el ancho de la agenda')}
      tabIndex={0}
      title={t('Arrastra para cambiar el ancho · doble clic para restablecer')}
      onPointerDown={onPointerDown}
      onDoubleClick={() => { apply(null); save(null); }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') set(current() + 16);
        else if (e.key === 'ArrowRight') set(current() - 16);
        else return;
        e.preventDefault();
      }}
    />
  );
}
