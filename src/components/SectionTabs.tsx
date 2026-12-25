import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * The tabs of a section (Tu liga / Liga real…, Hechos / Rumores…): they stay under the header while
 * you scroll. Changing tab further down goes back to the start of the new one.
 */
export default function SectionTabs({ active, children }: { active: string; children: ReactNode }) {
  const start = useRef<HTMLDivElement>(null);
  const last = useRef(active);
  useLayoutEffect(() => {
    if (last.current === active) return;
    last.current = active;
    const el = start.current;
    if (el && el.getBoundingClientRect().top < parseFloat(getComputedStyle(el).scrollMarginTop)) el.scrollIntoView({ block: 'start' });
  }, [active]);
  return (
    <>
      <div ref={start} className="sectabs-start" aria-hidden />
      <div className="sectabs">{children}</div>
    </>
  );
}
