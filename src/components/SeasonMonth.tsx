import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Star, X } from 'lucide-react';
import '../seasonMonth.css';

/**
 * Pieces of the season calendar once the player imports the logos: cover of the month with your team, months, days in
 * the rival's colours and the game of the day picked. This file and seasonMonth.css are the same in the Baseball, Hockey
 * and Basketball apps: change them in the three. What differs by sport comes in through the props.
 */
export interface MonthTeam { abbr: string; logo?: string; color?: string; color2?: string }

export interface MonthDay {
  id: string;
  number: number;
  /** All the day has, for screen readers */
  label: string;
  selected: boolean;
  /** The day your save is on */
  save: boolean;
  /** A key date of the season */
  key?: boolean;
  /** Real moves that day: pending, or already late */
  moves?: 'due' | 'late';
  disabled?: boolean;
  game?: MonthTeam & {
    away: boolean;
    /** Doubleheader */
    twice?: boolean;
    /** Home or away, until there is a result */
    place: string;
    /** `won` is null when two games were split */
    result?: { won: boolean | null; letter?: string; score?: string };
  };
}

export const isHex = (c?: string): c is string => /^#[0-9a-f]{6}$/i.test(c ?? '');
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** White or black, whichever reads better on that colour. */
export const inkOn = (c: string) => (1.05 / (lum(c) + 0.05) >= (lum(c) + 0.05) / 0.056 ? '#fff' : '#111');
const gap = (a: string, b: string) => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

export function MonthCover({ team, eyebrow, month, facts, onClose, closeLabel }: { team: MonthTeam; eyebrow: string; month: string; facts: string[]; onClose: () => void; closeLabel: string }) {
  return (
    <>
      <div className="sm-close-row"><button type="button" className="sm-close" onClick={onClose} aria-label={closeLabel}><X size={20} aria-hidden /></button></div>
      <header className="sm-hero">
        <span className="sm-slab" aria-hidden />
        {team.logo && <img className="sm-crest sm-logo" src={team.logo} alt="" draggable={false} />}
        <div className="sm-words">
          <small>{eyebrow}</small>
          <h2 style={{ '--len': Math.max(8, month.length) } as CSSProperties}>{month}</h2>
          <p>{facts.map((f) => <span key={f}>{f}</span>)}</p>
        </div>
      </header>
    </>
  );
}

export function MonthTabs({ months, value, onPick, label }: { months: { id: string; name: string; /** Its key date */ note?: string }[]; value: string; onPick: (id: string) => void; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  // The month on screen, in the middle of the row.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('.on');
    if (on && row.current) row.current.scrollLeft = on.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [value]);
  return (
    <div className="sm-months" ref={row} role="group" aria-label={label}>
      {months.map((m) => (
        <button key={m.id} type="button" className={m.id === value ? 'on' : ''} aria-pressed={m.id === value} onClick={() => onPick(m.id)}>
          {m.name}{m.note && <small>{m.note}</small>}
        </button>
      ))}
    </div>
  );
}

function DayGame({ game }: { game: NonNullable<MonthDay['game']> }) {
  const r = game.result;
  const long = (r?.score?.length ?? 0) > 5;
  const chip = [game.away && '@', game.twice && '×2'].filter(Boolean).join(' ');
  return (
    <>
      {chip && <span className="sm-chip">{chip}</span>}
      {game.logo ? <img className="sm-logo" src={game.logo} alt="" draggable={false} /> : <span className="sm-abbr">{game.abbr}</span>}
      {/* A long score leaves no room for the letter on a phone: the strip is green or red all the same. */}
      <span className={`sm-foot ${long ? 'long' : ''} ${r && r.won !== null ? (r.won ? 'w' : 'l') : ''}`}>
        {r ? <>{r.letter && <i>{r.letter}{r.score ? ' ' : ''}</i>}{r.score}</> : game.place}
      </span>
    </>
  );
}

export function MonthGrid({ weekdays, lead, days, onPick, legend }: {
  weekdays: string[]; /** Empty cells before day 1 */ lead: number; days: MonthDay[]; onPick: (id: string) => void;
  legend: { save?: string; key?: string; due?: string; late?: string; away?: string };
}) {
  return (
    <div className="sm-grid">
      <div className="sm-days">
        {weekdays.map((d, i) => <span key={i} className="sm-wd">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {days.map((d) => {
          const c1 = isHex(d.game?.color) ? d.game.color : '#334155';
          const style = d.game && ({ '--c1': c1, '--c2': isHex(d.game.color2) ? d.game.color2 : '#64748b', '--ink': inkOn(c1) } as CSSProperties);
          return (
            <button key={d.id} type="button" disabled={d.disabled} aria-pressed={d.selected} aria-label={d.label} onClick={() => onPick(d.id)} style={style}
              className={`sm-day ${d.game ? 'game' : ''} ${d.selected ? 'sel' : ''} ${d.save ? 'save' : ''}`}>
              <b>{d.number}</b>
              {d.game && <DayGame game={d.game} />}
              {(d.key || d.moves) && (
                <span className="sm-marks">
                  {d.key && <Star className="sm-star" fill="currentColor" aria-hidden />}
                  {d.moves && <i className={`sm-dot ${d.moves}`} />}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="sm-legend">
        {legend.save && <span><i className="sm-key save">1</i>{legend.save}</span>}
        {legend.key && <span><Star className="sm-star" fill="currentColor" aria-hidden />{legend.key}</span>}
        {legend.due && <span><i className="sm-dot" />{legend.due}</span>}
        {legend.late && <span><i className="sm-dot late" />{legend.late}</span>}
        {legend.away && <span>@ {legend.away}</span>}
      </div>
    </div>
  );
}

/** Your team on the left and the rival on the right, with the score in the middle once played. */
export function MonthMatch({ me, rival, away, score }: { me: MonthTeam; rival: MonthTeam; away: boolean; score?: string }) {
  const mine = isHex(me.color) ? me.color : '#334155';
  // Two teams of nearly the same colour: the rival takes its second one.
  const theirs = [rival.color, rival.color2, '#111111', '#ffffff'].find((c) => isHex(c) && gap(mine, c) >= 80) as string;
  const crest = (t: MonthTeam, bg: string): ReactNode => (t.logo ? <img className="sm-logo" src={t.logo} alt="" draggable={false} /> : <b style={{ color: inkOn(bg) }}>{t.abbr}</b>);
  return (
    <div className="sm-match" style={{ '--mine': mine, '--theirs': theirs } as CSSProperties} aria-hidden>
      {crest(me, mine)}{crest(rival, theirs)}
      <b className="sm-vs">{score ?? (away ? '@' : 'VS')}</b>
    </div>
  );
}
