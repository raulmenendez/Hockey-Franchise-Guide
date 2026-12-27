import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { MIN_GAMES } from '../headline';
import { t } from '../i18n';
import { myTeam, nickname, teamByAbbr } from '../league';
import { leagueStory, type PowerRow, type Race, type Story } from '../leagueStory';
import { ownCalendar } from '../mySchedule';
import { myPlayoffs } from '../myPlayoffs';
import { playoffPage } from '../seriesStory';
import { shortDate, type Schedule } from '../schedule';
import { teamTheme } from '../teamTheme';
import type { SeasonView } from '../seasonView';
import type { Storyline } from '../storylines';
import type { Verdict } from '../board';
import type { Franchise, GoalId, Rec } from '../types';
import { BoardCard, VerdictCard } from './Board';
import { StorylineCards } from './Storylines';
import DivisionTracks from './DivisionTracks';
import TeamBadge from './TeamBadge';

/** Races shown before unfolding the rest. */
const RACES = 2;
/** Teams named one by one in a note. */
const NAMED = 6;

/** The front page of your league: its main story, yours, some more, the strongest teams and the closest races. */
export default function LeagueStories({ franchise, schedule, rows, ovrs, onPower, view, stories, verdict, expected, onGoal, onStory }: {
  franchise: Franchise; schedule: Schedule; /** Your standings today */ rows?: Record<string, Rec>; ovrs: Record<string, number>; onPower: () => void;
  view?: SeasonView; /** The ones of your season that go on */ stories: Storyline[]; /** What the board says of the season, once it is over */ verdict?: Verdict; /** The goal it expects from the next one */ expected?: GoalId; onGoal: () => void; onStory: (id: string) => void;
}) {
  const page = useMemo(() => leagueStory(franchise, schedule, rows, ovrs), [franchise, schedule, rows, ovrs]);
  const [open, setOpen] = useState(false);
  const { lead, mine, more, power, races, since, missing } = page;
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
  ].filter(Boolean) : [];
  // In the playoffs the news are the series: the standings are already closed.
  if (series) return (
    <div className="ls">
      {verdict && <VerdictCard season={franchise.season} verdict={verdict} next={expected} />}
      {verdict && <StorylineCards list={stories} over onOpen={onStory} />}
      {series.lead && <Lead franchise={franchise} story={series.lead} label={t('Los playoffs')} />}
      {series.next && <section className="st-card ls-mine"><h2 className="sectiontitle">{t('Lo que viene')}</h2><Item franchise={franchise} story={series.next} teams={series.next.teams} /></section>}
      {series.more.length > 0 && <section className="st-card"><h2 className="sectiontitle">{series.lead?.abbr === me ? t('Las otras series') : t('Más historias')}</h2>{series.more.map((s) => <Item key={s.abbr} franchise={franchise} story={s} />)}</section>}
      {page.tracks.length > 0 && <DivisionTracks franchise={franchise} tracks={page.tracks} me={me} />}
      <p className="st-note">{[
        series.waiting.length > 0 && t('Sin partidos apuntados: {list}.', { list: series.waiting.map((x) => x.map((abbr) => { const team = teamByAbbr(franchise, abbr); return team ? nickname(team) : abbr; }).join('-')).join(', ') }),
        t('Las historias de las series salen del cuadro de playoffs: ponlo al día a mano o con una foto.'),
      ].filter(Boolean).join(' ')}</p>
    </div>
  );
  return (
    <div className="ls">
      {verdict ? <VerdictCard season={franchise.season} verdict={verdict} next={expected} /> : view && <BoardCard view={view} onGoal={onGoal} />}
      <StorylineCards list={stories} over={!!verdict} onOpen={onStory} />
      {!rows && (
        <section className="st-card st-empty">
          <h2>{t('Tu liga aún no tiene historias')}</h2>
          <p>{t('Lee una foto de la clasificación de tu partida y aquí verás qué equipos sorprenden, cuáles se hunden y quién pelea por los playoffs.')}</p>
        </section>
      )}
      {lead && <Lead franchise={franchise} story={lead} />}
      {mine && !franchise.goal && <section className="st-card ls-mine"><h2 className="sectiontitle">{t('Tu equipo')}</h2><Item franchise={franchise} story={mine} /></section>}
      {more.length > 0 && (
        <section className="st-card"><h2 className="sectiontitle">{t('Más historias')}</h2>{more.map((s) => <Item key={s.abbr} franchise={franchise} story={s} />)}</section>
      )}
      {power.length > 0 && (
        <section className="st-card">
          <h2 className="sectiontitle">{t('Los más fuertes')}</h2>
          <ol className="ls-power">
            {power.map((r) => {
              const team = teamByAbbr(franchise, r.abbr);
              return (
                <li key={r.abbr} className={r.abbr === me ? 'me' : ''}>
                  <strong>{r.place}</strong><TeamBadge team={team} size="sm" />
                  <div><b>{team ? nickname(team) : r.abbr}</b><small>{r.why}</small></div>
                  <Move move={r.move} />
                </li>
              );
            })}
          </ol>
          <button className="st-fold" onClick={onPower}>{t('Ver el power ranking entero')}</button>
        </section>
      )}
      {races.length > 0 && (
        <section className="st-card">
          <h2 className="sectiontitle">{t('Las carreras')}</h2>
          <div className="ls-races">{(open ? races : races.slice(0, RACES)).map((r) => <RaceRows key={r.id} franchise={franchise} race={r} me={me} />)}</div>
          {races.length > RACES && (
            <button className={`st-fold ${open ? 'open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? t('Ver solo las más igualadas') : t('Ver las otras carreras')}<ChevronDown size={16} aria-hidden />
            </button>
          )}
        </section>
      )}
      {page.tracks.length > 0 && <DivisionTracks franchise={franchise} tracks={page.tracks} me={me} />}
      {notes.length > 0 && <p className="st-note">{notes.join(' ')}</p>}
    </div>
  );
}

function Lead({ franchise, story, label }: { franchise: Franchise; story: Story; label?: string }) {
  const team = teamByAbbr(franchise, story.abbr);
  const theme = teamTheme(team?.color ?? '#0b1f3a', team?.color2 ?? '#c8102e');
  const max = Math.max(1, ...(story.versus ?? []));
  return (
    <article className="ls-lead" style={{ '--c': theme['--team-bg'], '--c2': theme['--team-accent'] } as CSSProperties}>
      <header><div><TeamBadge team={team} size="sm" /><small>{label ?? t('La historia de la semana')}</small></div><h2>{story.title}</h2></header>
      <div className="ls-body">
        <p>{story.text}</p>
        {story.versus && (
          <dl>
            {story.versus.map((n, i) => (
              <div key={i}><dt>{i ? t('Vida real') : t('Tu partida')}</dt><i className={i ? '' : 'mine'} aria-hidden><span style={{ width: `${(n / max) * 100}%` }} /></i><dd>{t('{n} pts', { n })}</dd></div>
            ))}
          </dl>
        )}
      </div>
    </article>
  );
}

function Item({ franchise, story, teams = [story.abbr] }: { franchise: Franchise; story: Story; teams?: string[] }) {
  return (
    <div className="ls-item"><div className="ls-crests">{teams.map((abbr) => <TeamBadge key={abbr} team={teamByAbbr(franchise, abbr)} size="sm" />)}</div><div><h3>{story.title}</h3>{story.text && <p>{story.text}</p>}</div></div>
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

function RaceRows({ franchise, race, me }: { franchise: Franchise; race: Race; me?: string }) {
  const max = Math.max(1, ...race.rows.map((r) => r.pts));
  const firstOut = race.rows.findIndex((r) => r.out);
  return (
    <div className="ls-race">
      <h3>{race.title}</h3>
      <small>{race.text}</small>
      <ul>
        {race.rows.map((r, i) => {
          const team = teamByAbbr(franchise, r.abbr);
          return (
            <li key={r.abbr} className={`${r.out ? 'out' : ''} ${r.abbr === me ? 'me' : ''}`}>
              {i === firstOut && <span className="ls-cut">{t('Fuera de los playoffs')}</span>}
              <TeamBadge team={team} size="sm" /><span className="ls-name">{team ? nickname(team) : r.abbr}</span>
              <i aria-hidden><span style={{ width: `${(r.pts / max) * 100}%` }} /></i><b>{r.pts}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
