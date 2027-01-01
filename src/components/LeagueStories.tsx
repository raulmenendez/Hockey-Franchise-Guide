import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { MIN_GAMES } from '../headline';
import { t } from '../i18n';
import { myTeam, nickname, teamByAbbr } from '../league';
import { leagueStory, type PowerRow, type Race, type Story } from '../leagueStory';
import { leadersRead } from '../leaders';
import { ownCalendar } from '../mySchedule';
import { myPlayoffs } from '../myPlayoffs';
import { playoffPage } from '../seriesStory';
import { shortDate, type Schedule } from '../schedule';
import { useTableTeam } from '../tableTeam';
import type { Franchise, Rec } from '../types';
import DivisionTracks from './DivisionTracks';
import LeagueLeaders from './LeagueLeaders';
import { RosterBars, RosterBox, RosterHead, RosterHero, RosterMore, RosterPlayer, crestOf } from './RosterArt';

/** Races shown before unfolding the rest. */
const RACES = 2;
/** Teams named one by one in a note. */
const NAMED = 6;

/** The front page of your league: its main story, some more, the strongest teams and the closest races. */
export default function LeagueStories({ franchise, schedule, rows, ovrs, onPower }: {
  franchise: Franchise; schedule: Schedule; /** Your standings today */ rows?: Record<string, Rec>; ovrs: Record<string, number>; onPower: () => void;
}) {
  const page = useMemo(() => leagueStory(franchise, schedule, rows, ovrs), [franchise, schedule, rows, ovrs]);
  const { lead, more, power, races, since, missing } = page;
  const date = franchise.saveStandings?.date;
  const me = myTeam(franchise)?.abbr;
  const series = useMemo(() => {
    const playoffs = myPlayoffs(franchise, rows), team = myTeam(franchise);
    return playoffs && team ? playoffPage(franchise, playoffs, team, rows, schedule) : undefined;
  }, [franchise, schedule, rows]);
  const names = missing.slice(0, NAMED).map(nickname).join(', ') + (missing.length > NAMED ? '…' : '');
  const notes = rows ? [
    missing.length > 0 && t('Faltan equipos por leer: {teams}. Con la clasificación entera salen todas las historias y las carreras.', { teams: names }),
    page.young && t('Las historias de toda la liga empiezan cuando cada equipo lleva {n} partidos.', { n: MIN_GAMES }),
    date && t('Con la clasificación de tu partida del {date}.', { date: shortDate(date) }),
    since ? t('Las flechas comparan con la del {date}.', { date: shortDate(since) }) : t('Las flechas y la progresión de los equipos salen de comparar las clasificaciones que leas: con otra dentro de unos días empezarás a verlas.'),
    !ownCalendar(franchise) && !Object.keys(franchise.leagueResults ?? {}).length && t('Con fotos de Box Scores (Entire League) hay también rachas de los demás equipos.'),
    !leadersRead(franchise).length && t('Con una foto de League Leaders, a la derecha en el inicio del juego, verás aquí a los máximos goleadores y asistentes.'),
  ].filter(Boolean) : [];
  // In the playoffs the news are the series: the standings are already closed.
  if (series) return (
    <div className="stories rt-stack tight">
      {series.lead && <Lead franchise={franchise} story={series.lead} label={t('Los playoffs')} />}
      {series.next && <><RosterHead title={t('Lo que viene')} /><RosterBox><ul><StoryRow franchise={franchise} story={series.next} teams={series.next.teams} /></ul></RosterBox></>}
      {series.more.length > 0 && <><RosterHead title={series.lead?.abbr === me ? t('Las otras series') : t('Más historias')} /><RosterBox><ul>{series.more.map((s) => <StoryRow key={s.abbr} franchise={franchise} story={s} />)}</ul></RosterBox></>}
      <LeagueLeaders franchise={franchise} />
      {page.tracks.length > 0 && <DivisionTracks franchise={franchise} tracks={page.tracks} me={me} />}
      <p className="st-note">{[
        series.waiting.length > 0 && t('Sin partidos apuntados: {list}.', { list: series.waiting.map((x) => x.map((abbr) => { const team = teamByAbbr(franchise, abbr); return team ? nickname(team) : abbr; }).join('-')).join(', ') }),
        t('Las historias de las series salen del cuadro de playoffs: ponlo al día a mano o con una foto.'),
      ].filter(Boolean).join(' ')}</p>
    </div>
  );
  return (
    <div className="stories rt-stack tight">
      {!rows && (
        <RosterBox><div className="rt-body">
          <h2 className="rt-title">{t('Tu liga aún no tiene historias')}</h2>
          <p className="rt-text">{t('Lee una foto de la clasificación de tu partida y aquí verás qué equipos sorprenden, cuáles se hunden y quién pelea por los playoffs.')}</p>
        </div></RosterBox>
      )}
      {lead && <Lead franchise={franchise} story={lead} />}
      {more.length > 0 && <><RosterHead title={t('Más historias')} /><RosterBox><ul>{more.map((s) => <StoryRow key={s.abbr} franchise={franchise} story={s} />)}</ul></RosterBox></>}
      <Strongest franchise={franchise} rows={power} onPower={onPower} />
      <Races franchise={franchise} races={races} />
      <LeagueLeaders franchise={franchise} />
      {page.tracks.length > 0 && <DivisionTracks franchise={franchise} tracks={page.tracks} me={me} />}
      {notes.length > 0 && <p className="st-note">{notes.join(' ')}</p>}
    </div>
  );
}

/** The story that matters most, in the colours of its team. */
export function Lead({ franchise, story, label }: { franchise: Franchise; story: Story; label?: string }) {
  const team = useTableTeam(franchise)(story.abbr);
  return (
    <RosterHero team={team} kicker={label ?? t('La historia de la semana')} name={story.title}>
      <p className="rt-text">{story.text}</p>
      {story.versus && <RosterBars team={team} items={story.versus.map((n, i) => ({ label: i ? t('Vida real') : t('Tu partida'), n, text: t('{n} pts', { n }) }))} />}
    </RosterHero>
  );
}

export function StoryRow({ franchise, story, teams = [story.abbr] }: { franchise: Franchise; story: Story; teams?: string[] }) {
  const art = useTableTeam(franchise);
  return <RosterPlayer say team={art(teams[0])} num={teams.map((abbr) => <Fragment key={abbr}>{crestOf(art(abbr))}</Fragment>)} name={story.title} sub={story.text} />;
}

/** The first teams of the power ranking, with the way to all of them. */
export function Strongest({ franchise, rows, onPower }: { franchise: Franchise; rows: PowerRow[]; onPower: () => void }) {
  const art = useTableTeam(franchise);
  if (!rows.length) return null;
  return (
    <>
      <RosterHead title={t('Los más fuertes')} />
      <RosterBox>
        <ol>{rows.map((r) => <RosterPlayer key={r.abbr} team={art(r.abbr)} num={crestOf(art(r.abbr))} name={art(r.abbr).name} sub={r.why} value={<span className="ls-place"><Move move={r.move} />{r.place}</span>} />)}</ol>
        <RosterMore label={t('Ver el power ranking entero')} onClick={onPower} />
      </RosterBox>
    </>
  );
}

/** The closest races, and the rest behind a button. */
export function Races({ franchise, races }: { franchise: Franchise; races: Race[] }) {
  const [open, setOpen] = useState(false);
  if (!races.length) return null;
  return (
    <>
      <RosterHead title={t('Las carreras')} />
      <div className="ls-races">{(open ? races : races.slice(0, RACES)).map((r) => <RaceRows key={r.id} franchise={franchise} race={r} />)}</div>
      {races.length > RACES && (
        <button className={`rt-more ${open ? 'open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t('Ver solo las más igualadas') : t('Ver las otras carreras')}<ChevronDown size={16} aria-hidden />
        </button>
      )}
    </>
  );
}

function Move({ move }: { move: PowerRow['move'] }) {
  if (move === undefined) return null;
  if (!move) return <span className="ls-same" title={t('Mismo puesto en el power ranking')}><span aria-hidden>=</span><span className="sr-only">{t('Mismo puesto en el power ranking')}</span></span>;
  const n = Math.abs(move);
  const label = t(move > 0 ? 'Sube {n} en el power ranking' : 'Baja {n} en el power ranking', { n });
  const Icon = move > 0 ? ArrowUp : ArrowDown;
  return <span className={`placetag ${move > 0 ? 'up' : 'down'}`} title={label}><Icon size={12} strokeWidth={3} aria-hidden /><span aria-hidden>{n}</span><span className="sr-only">{label}</span></span>;
}

function RaceRows({ franchise, race }: { franchise: Franchise; race: Race }) {
  const art = useTableTeam(franchise);
  const max = Math.max(1, ...race.rows.map((r) => r.pts));
  const firstOut = race.rows.findIndex((r) => r.out);
  return (
    <RosterBox>
      <div className="rt-top wraps block"><h3>{race.title}</h3>{race.text}</div>
      <ul className="ls-rows">
        {race.rows.map((r, i) => (
          <Fragment key={r.abbr}>
            {i === firstOut && <li className="rt-cut">{t('Fuera de los playoffs')}</li>}
            <RosterPlayer team={art(r.abbr)} num={crestOf(art(r.abbr))} name={art(r.abbr).name} bar={r.pts / max} dim={r.out} value={r.pts} />
          </Fragment>
        ))}
      </ul>
    </RosterBox>
  );
}
