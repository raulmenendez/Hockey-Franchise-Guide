import { Check, ChevronDown } from 'lucide-react';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { RosterBox, RosterHead } from './RosterArt';

/**
 * Pages of settings, as in the Basketball app: the value to set in large, lists to tick, notes and sliders.
 * Only the looks: every text comes from the page.
 */

interface HeroProps {
  from: string;
  to: string;
  art: ReactNode;
  kicker: string;
  title: string;
  range: string;
}

export const SetupHero = ({ from, to, art, kicker, title, range }: HeroProps) => (
  <header className="cf-hero" style={{ '--a': from, '--b': to } as CSSProperties}>
    {art}
    <small>{kicker}</small>
    <h1>{title}</h1>
    <small>{range}</small>
  </header>
);

export const SetupSection = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section>
    <RosterHead title={title} note={note} />
    <RosterBox>{children}</RosterBox>
  </section>
);

export const SetupProgress = ({ count, of, title, text }: { count: number; of: number; title: string; text: string }) => (
  <RosterBox>
    <div className="cf-prog">
      <b>{title}</b>
      <span>{text}</span>
      <i style={{ '--w': `${(count / of) * 100}%` } as CSSProperties} aria-hidden="true" />
    </div>
  </RosterBox>
);

export interface TickRow {
  id: string;
  name: string;
  value: string;
  tone: 'on' | 'off' | 'neutral';
  /** Where it is in the game's menus, when known */
  path?: string;
  why: ReactNode;
}

/** Tap a row to tick it; its arrow opens the reason. */
export function TickRows({ rows, ticks, onTick, whyLabel }: { rows: TickRow[]; ticks: ReadonlySet<string>; onTick: (id: string) => void; whyLabel: (name: string) => string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul>
      {rows.map((r) => {
        const on = ticks.has(r.id);
        const shown = open === r.id;
        return (
          <li key={r.id}>
            <div className="cf-tickrow">
              <button type="button" role="checkbox" aria-checked={on} className="cf-row tick" onClick={() => onTick(r.id)}>
                <i className={`cf-tick ${on ? 'y' : ''}`}>{on && <Check size={20} strokeWidth={3} />}</i>
                <b>{r.name}</b>
                <span className={`cf-val ${r.tone}`}>{r.value}</span>
              </button>
              <button type="button" className="cf-more" aria-expanded={shown} aria-label={whyLabel(r.name)} onClick={() => setOpen(shown ? null : r.id)}>
                <ChevronDown size={20} />
              </button>
            </div>
            {shown && (
              <p className="cf-why">
                {r.path && <small>{r.path}</small>}
                {r.why}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Short texts under their title. */
export const Notes = ({ items }: { items: { title: string; body: ReactNode }[] }) => (
  <ul className="cf-notes">
    {items.map((n) => (
      <li key={n.title}>
        <b>{n.title}</b>
        <p>{n.body}</p>
      </li>
    ))}
  </ul>
);

export interface SliderRow {
  name: string;
  /** A number is drawn with its bar; pairs such as "52 / 40" stay as they are */
  value: string;
}

export const SliderRows = ({ rows }: { rows: SliderRow[] }) => (
  <ul>
    {rows.map((r) => (
      <li key={r.name}>
        <div className="cf-row still">
          <b>{r.name}</b>
          <span className="cf-val num">{r.value}</span>
        </div>
        {/^\d+$/.test(r.value) && <div className="cf-bar" style={{ '--w': `${r.value}%` } as CSSProperties} aria-hidden="true" />}
      </li>
    ))}
  </ul>
);
