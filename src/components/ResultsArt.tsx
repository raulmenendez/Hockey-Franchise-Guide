import { ChevronLeft, ChevronRight, PlayCircle } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { gameColors } from './GameHeader';
import { inkOn } from './SeasonMonth';
import type { TableTeam } from './TableArt';
import '../resultsArt.css';

/**
 * The games of a day in the colours of the teams: the week to pick the day from and a tile per game, cut on the diagonal
 * like the header of Game Day. This file and resultsArt.css are the same in the Baseball, Hockey and Basketball apps:
 * change them in the three. What differs by sport comes in through the props.
 */
export interface WeekDay {
  id: string;
  letter: string;
  number: number;
  /** Date in full, for screen readers */
  label: string;
  /** How many games it has */
  note?: string;
  /** No games: it cannot be picked */
  off?: boolean;
  /** Still to be played */
  todo?: boolean;
}

export function ResultsWeek({ month, days, day, onPick, prev, next, labels }: {
  month: string;
  days: WeekDay[];
  day: string;
  onPick: (day: string) => void;
  /** Day the arrows go to; without it they are off */
  prev?: string;
  next?: string;
  labels: { prev: string; next: string };
}) {
  return (
    <div className="ra-week">
      <div className="ra-month">
        <button type="button" disabled={!prev} onClick={() => prev && onPick(prev)} aria-label={labels.prev}><ChevronLeft size={20} aria-hidden /></button>
        <b>{month}</b>
        <button type="button" disabled={!next} onClick={() => next && onPick(next)} aria-label={labels.next}><ChevronRight size={20} aria-hidden /></button>
      </div>
      <div className="ra-days">
        {days.map((d) => (
          <button key={d.id} type="button" className={`${d.id === day ? 'on' : ''} ${d.todo ? 'todo' : ''}`} disabled={d.off} aria-pressed={d.id === day} aria-label={d.note ? `${d.label}, ${d.note}` : d.label} onClick={() => onPick(d.id)}>
            <small>{d.letter}</small><b>{d.number}</b><em>{d.note ?? '–'}</em>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The day shown, how many games it has and the way back to where you came in. */
export function ResultsDay({ title, note, back }: { title: string; note: string; back?: { label: string; go: () => void } }) {
  return (
    <div className="ra-day">
      <b>{title}</b>
      <small>{note}</small>
      {back && <button type="button" onClick={back.go}>{back.label}</button>}
    </div>
  );
}

export interface ResultSide {
  team: TableTeam;
  /** W-L */
  record?: string;
  score?: number;
}

export function ResultTile({ away, home, me, status, tag, note, video, open }: {
  away: ResultSide;
  home: ResultSide;
  /** Your team: its game stands out */
  me?: string | null;
  /** How it ended, or that it is still to be played */
  status?: string;
  /** The same in short, on the colours: for the small tiles */
  tag?: { text: string; title: string };
  /** Your result of the same game */
  note?: { text: string; same: boolean };
  video?: { href: string; label: string; /** For screen readers */ hint: string };
  /** The whole tile opens the game. */
  open?: { go: () => void; label: string };
}) {
  const mine = me === away.team.id || me === home.team.id;
  const played = away.score !== undefined && home.score !== undefined;
  // When both wear nearly the same colour the second one changes: never your team.
  const swap = me === home.team.id;
  const [c1, c2] = swap ? gameColors(home.team, away.team) : gameColors(away.team, home.team);
  const [left, right] = swap ? [c2, c1] : [c1, c2];
  const lost = (s: ResultSide, other: ResultSide) => played && s.score! < other.score!;
  const digits = played ? String(Math.max(away.score!, home.score!)).length : 0;
  const half = (s: ResultSide, other: ResultSide, color: string) => (
    <span className={`ra-half ${s === home ? 'r' : ''} ${lost(s, other) ? 'lost' : ''}`} style={{ color: inkOn(color) }}>
      <span className="ra-row">
        {s.team.logo ? <img src={s.team.logo} alt="" draggable={false} /> : <i aria-hidden>{s.team.abbr}</i>}
        {played && <strong>{s.score}</strong>}
      </span>
      <span className="ra-name">
        <b style={{ '--len': s.team.name.length } as CSSProperties}>{s.team.name}</b>
        {s.record && <small>{s.record}</small>}
      </span>
    </span>
  );
  return (
    <div className={`ra-tile ${mine ? 'mine' : ''} ${open ? 'open' : ''} ${played ? `d${digits}` : ''}`}>
      <div className="ra-art" style={{ '--a': left, '--h': right } as CSSProperties}>
        {half(away, home, left)}
        {half(home, away, right)}
        {!played && <span className="ra-at" aria-hidden>@</span>}
        {tag && <abbr className="ra-tag" title={tag.title}>{tag.text}</abbr>}
      </div>
      {note && <p className={`ra-note ${note.same ? 'same' : ''}`}>{note.text}</p>}
      {(status || video || open) && (
        <div className="ra-foot">
          {video && <a href={video.href} target="_blank" rel="noopener noreferrer"><PlayCircle size={15} aria-hidden />{video.label}<span className="sr-only"> ({video.hint})</span></a>}
          {status && <b>{status}</b>}
          {open && <button type="button" onClick={open.go}>{open.label}<span className="sr-only">: {away.team.name} - {home.team.name}</span><ChevronRight size={15} aria-hidden /></button>}
        </div>
      )}
    </div>
  );
}

/** `compact`: two to a row on phones, for the list below your game. */
export function ResultsGrid({ compact, children }: { compact?: boolean; children: ReactNode }) {
  return <div className={`ra ${compact ? 'ra-small' : ''}`}><div className="ra-grid">{children}</div></div>;
}
