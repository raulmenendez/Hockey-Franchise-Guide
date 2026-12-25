import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { t } from '../i18n';

export function useEscape(on: boolean, close: () => void) {
  const last = useRef(close);
  last.current = close;
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') last.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [on]);
}

export const CloseButton = ({ onClick }: { onClick: () => void }) => <button className="mn-close" onClick={onClick} aria-label={t('Cerrar')}><X size={20} aria-hidden /></button>;

/** Panel over the page: the menu from the left, or a sheet. Closes with Escape or a tap outside. */
export default function Overlay({ className, label, onClose, children }: { className: string; label: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEscape(true, onClose);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => { document.body.style.overflow = overflow; back?.focus?.(); };
  }, []);
  return (
    <div className={`modal hw ${className === 'drawer' ? 'left' : ''}`} onClick={onClose}>
      <div ref={panel} className={className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
