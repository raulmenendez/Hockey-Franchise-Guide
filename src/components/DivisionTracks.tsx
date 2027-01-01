import { useState, type PointerEvent } from 'react';
import { t } from '../i18n';
import { nickname, teamByAbbr } from '../league';
import { shortDivision } from '../gameStory';
import type { Track } from '../progress';
import { shortDate } from '../schedule';
import type { Franchise } from '../types';
import { RosterBox, RosterHead } from './RosterArt';
import TeamBadge from './TeamBadge';

const time = (iso: string) => Date.parse(`${iso}T12:00:00Z`);

/** The place of each team of a division, standings by standings: one stands out and the rest stay behind in grey. */
export default function DivisionTracks({ franchise, tracks, me, hint }: { franchise: Franchise; tracks: Track[]; me?: string; /** What the points of the chart are */ hint?: string }) {
  const [id, setId] = useState('');
  const track = tracks.find((x) => x.id === id) ?? tracks[0];
  const [picked, setPicked] = useState('');
  const { dates, teams } = track;
  const on = teams.find((x) => x.abbr === picked) ?? teams.find((x) => x.abbr === me) ?? teams[0];
  // Which standings the line below the chart reads: the last ones until you point at others.
  const [at, setAt] = useState<number | null>(null);
  const shown = Math.min(at ?? dates.length - 1, dates.length - 1);
  const [from, to] = [time(dates[0]), time(dates[dates.length - 1])];
  const x = (i: number) => ((time(dates[i]) - from) / (to - from || 1)) * 100;
  const y = (place: number) => ((place - 0.5) / teams.length) * 100;
  const point = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * 100;
    setAt(dates.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0));
  };
  const name = (abbr: string) => { const team = teamByAbbr(franchise, abbr); return team ? nickname(team) : abbr; };
  const say = (i: number) => t('{date}: {team}, {place}.º con {pts} puntos', { date: shortDate(dates[i]), team: name(on.abbr), place: on.places[i], pts: on.pts[i] });
  return (
    <section className="dt">
      <RosterHead title={t('La progresión')} />
      <RosterBox><div className="rt-body">
      {tracks.length > 1 && (
        <div className="ui-tabs sm" role="group" aria-label={t('Conferencia y división')}>
          {tracks.map((d) => <button key={d.id} aria-pressed={d === track} onClick={() => { setId(d.id); setPicked(''); setAt(null); }}>{shortDivision(d.division)}</button>)}
        </div>
      )}
      <div className="dt-chart">
        <ol className="dt-places" aria-hidden>{teams.map((_, i) => <li key={i}>{i + 1}</li>)}</ol>
        <div className="dt-plot" onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[...teams].sort((a, b) => Number(a === on) - Number(b === on)).map((r) => (
              <polyline key={r.abbr} className={r === on ? 'on' : ''} points={r.places.map((p, i) => `${x(i)},${y(p)}`).join(' ')} />
            ))}
          </svg>
          <span className="dt-now" style={{ left: `${x(shown)}%` }} aria-hidden />
          {on.places.map((p, i) => <i key={dates[i]} className={i === shown ? 'at' : ''} style={{ left: `${x(i)}%`, top: `${y(p)}%` }} aria-hidden />)}
        </div>
        <ul className="dt-teams">
          {teams.map((r) => (
            <li key={r.abbr}><button className={r === on ? 'on' : ''} aria-pressed={r === on} onClick={() => setPicked(r.abbr)}><TeamBadge team={teamByAbbr(franchise, r.abbr)} size="sm" /><span>{name(r.abbr)}</span></button></li>
          ))}
        </ul>
        <div className="dt-dates" aria-hidden><span>{shortDate(dates[0])}</span><span>{shortDate(dates[dates.length - 1])}</span></div>
      </div>
      <p className="dt-say" aria-live="polite">{say(shown)}</p>
      <ul className="sr-only">{dates.map((d, i) => <li key={d}>{say(i)}</li>)}</ul>
      <p className="st-note">{hint ?? t('Puesto en la división en cada clasificación que has leído. Toca un equipo para seguirlo.')}</p>
      </div></RosterBox>
    </section>
  );
}
