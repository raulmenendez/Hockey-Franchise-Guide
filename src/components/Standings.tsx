import { Ic } from './Icon';
import { ArrowDown, ArrowUp, BellRing, ChevronDown, Gamepad2, Globe, PenLine, Trophy } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Franchise, Rec } from '../types';
import { myTeam, nickname, teamByAbbr, teamsOf, type LeagueTeam } from '../league';
import { OPENING_DAY, longDate, played, points, shortDate, wlo, type Record3, type Schedule, seasonName } from '../schedule';
import { useSchedule } from '../mySchedule';
import { byPts, placesOf, playoffPlaces, realLines, realPower, resultDays, savePower, type PowerLine, type RealGame, type RealLine } from '../realLeague';
import { teamOvrs } from '../advisor';
import TeamBadge from './TeamBadge';
import SectionTabs from './SectionTabs';
import SyncPhotos from './SyncPhotos';
import StandingsEditor from './StandingsEditor';
import { compareWithReal, saveRows, type RealCompare } from '../saveStandings';
import { leaguePlaces, markRealSeen, newResults, placeChanges, readRealSeen } from '../realNews';
import { badgeText } from '../badges';
import { isFirstSeason } from '../season';
import { linesOf, playoffsStart } from '../playoffs';
import { MyPlayoffs, RealPlayoffs } from './Playoffs';
import RealGamePage, { streakText } from './RealGamePage';
import LeagueStories from './LeagueStories';
import YourTeam from './YourTeam';
import { GoalPage } from './Board';
import { StorylinePage } from './Storylines';
import { expectedGoal, rosterRank, verdictOf } from '../board';
import { myOutcome } from '../history';
import { seasonView } from '../seasonView';
import { storylines } from '../storylines';
import { MyResults, RealResults } from './StandingsResults';
import { t } from '../i18n';

/** What the standings show: a conference, the divisions or the power ranking. */
type Mode = 'Conferencia Este' | 'Conferencia Oeste' | 'div' | 'power';
const MODE_LABEL: Record<Mode, string> = { 'Conferencia Este': 'Este', 'Conferencia Oeste': 'Oeste', div: 'Divisiones', power: 'Power' };
/** Your save or the real league: both have the same tabs, and switching keeps the one you are on. */
type World = 'mine' | 'real';
type Tab = 'team' | 'stories' | 'table' | 'results' | 'playoffs';
const TABS: Tab[] = ['team', 'stories', 'table', 'results', 'playoffs'];
const TAB_LABEL: Record<Tab, string> = { team: 'Tu equipo', stories: 'Historias', table: 'Clasificación', results: 'Resultados', playoffs: 'Playoffs' };
const WORLD_KEY = 'hfg-standings-world';
const TAB_KEY = 'hfg-standings-tab';
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } };

/** Chooses what opens next time (from a notice, for example). */
export const showStandings = (world: World, tab: Tab) => { store(WORLD_KEY, world); store(TAB_KEY, tab); };

const OPEN_BRACKET = 'hfg-open-bracket';
/** Your bracket is what the standings show next, also when they are already on screen (beside the agenda on a PC). */
export function showBracket() {
  showStandings('mine', 'playoffs');
  window.dispatchEvent(new Event(OPEN_BRACKET));
}

/** «Liga», like the basketball app: your save or the real league up to your day, each with its standings
 * and power ranking, its games by day, played or to play, and its bracket. Yours has your season and its news too. */
export default function Standings({ franchise, onChange, landed = false }: {
  franchise: Franchise; onChange: (f: Franchise) => void; /** The app opened here on its own: on the results of your save, whatever you looked at last */ landed?: boolean;
}) {
  const schedule = useSchedule(franchise);
  const me = myTeam(franchise);
  const teams = teamsOf(franchise);
  const day = franchise.currentDate ?? OPENING_DAY;
  const save = useMemo(() => (schedule && me ? saveRows(franchise, schedule[me.abbr] ?? []) : franchise.saveStandings?.rows), [franchise, schedule, me]);
  // From the second season on there is no real league to look at: only yours, with the calendar you upload.
  const first = isFirstSeason(franchise);
  const [world, setWorld] = useState<World>(() => (!landed && stored(WORLD_KEY) === 'real' ? 'real' : 'mine'));
  const inReal = first && world === 'real';
  const [picked, setTab] = useState<Tab>(() => {
    // Your save opens on the bracket once it is in the playoffs.
    if (!inReal && day >= playoffsStart(franchise.season)) return 'playoffs';
    return landed ? 'results' : TABS.find((x) => x === stored(TAB_KEY)) ?? 'table';
  });
  const hasResults = first || !!(me && schedule?.[me.abbr]?.length) || Object.keys(franchise.leagueResults ?? {}).length > 0;
  // Your team and the stories are your save's: real life has its own newspapers.
  const tabs = TABS.filter((x) => (x !== 'results' || hasResults) && (x !== 'stories' || !inReal) && (x !== 'team' || (!inReal && !!me)));
  const tab = tabs.includes(picked) ? picked : 'table';
  // A real game opens in place of this screen; going back returns to its day, where you were.
  const [realGame, setRealGame] = useState<RealGame | null>(null);
  const [lastOpened, setLastOpened] = useState<RealGame | null>(null);
  const listScroll = useRef(0);
  const openGame = (g: RealGame) => { listScroll.current = window.scrollY; setLastOpened(g); setRealGame(g); };
  useLayoutEffect(() => { if (lastOpened) window.scrollTo(0, realGame ? 0 : listScroll.current); }, [realGame, lastOpened]);
  /** Editor open: every team, or just one. */
  const [editing, setEditing] = useState<{ only?: string } | null>(null);
  // The goal of the season and each story open in place of this screen too.
  const [page, setPage] = useState<{ goal: true } | { story: string } | null>(null);
  const openPage = (p: NonNullable<typeof page>) => { listScroll.current = window.scrollY; setPage(p); };
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (page) window.scrollTo(0, 0); else if (wasOpen.current) window.scrollTo(0, listScroll.current);
    wasOpen.current = !!page;
  }, [page]);
  const pickWorld = (w: World) => { setWorld(w); store(WORLD_KEY, w); };
  const pickTab = (x: Tab) => { setTab(x); store(TAB_KEY, x); };
  const [mode, setMode] = useState<Mode>(() => (stored(TAB_KEY) === 'power' ? 'power' : (me?.league as Mode) ?? 'Conferencia Este')); // 'power' was a tab of its own
  useEffect(() => {
    const open = () => { setRealGame(null); setPage(null); setWorld('mine'); setTab('playoffs'); };
    window.addEventListener(OPEN_BRACKET, open);
    return () => window.removeEventListener(OPEN_BRACKET, open);
  }, []);
  const lines = useMemo(() => (schedule ? realLines(schedule, day) : []), [schedule, day]);
  const lastDay = useMemo(() => {
    if (!schedule) return null;
    const days = resultDays(schedule).filter((d) => d < day);
    return days[days.length - 1] ?? null;
  }, [schedule, day]);

  // What is new since your last look: opening this screen marks it as seen (the cup's badge clears),
  // but the strip, the counter and the arrows stay for this visit. When the app opens here on its own,
  // only the real league counts as looking at it.
  const [seenBefore] = useState(() => readRealSeen(franchise.id));
  const places = useMemo(() => (schedule ? leaguePlaces(franchise, schedule, day) : {}), [franchise.teams, schedule, day]);
  const looked = !landed || inReal;
  useEffect(() => { if (schedule && looked) markRealSeen(franchise.id, { day, places }); }, [franchise.id, schedule, day, places, looked]);
  const fresh = useMemo(() => (schedule ? newResults(schedule, day, seenBefore) : 0), [schedule, day, seenBefore]);
  const changes = useMemo(() => placeChanges(places, seenBefore), [places, seenBefore]);

  // Both power rankings, each showing the place in the other one.
  const ovrs = useMemo(() => teamOvrs(franchise), [franchise]);
  const ranked = useMemo(() => savePower(teams.map((x) => x.abbr), save, ovrs), [franchise, save, ovrs]);
  const realRanked = useMemo(() => (lastDay ? realPower(lines) : []), [lines, lastDay]);

  const view = useMemo(() => (schedule ? seasonView(franchise, schedule, save) : undefined), [franchise, schedule, save]);
  const stories = useMemo(() => (view ? storylines(view) : []), [view]);
  const verdict = useMemo(() => {
    if (!view || !schedule || !franchise.goal || day < playoffsStart(franchise.season)) return undefined;
    const outcome = myOutcome(franchise, schedule), rival = outcome.rival && teamByAbbr(franchise, outcome.rival);
    return verdictOf(view, franchise.goal, outcome, rival ? nickname(rival) : undefined);
  }, [view, schedule, franchise, day]);

  const head = (
    <header className="pagehead hwhead st-head">
      <div>
        <small><Ic as={Trophy} />{t('Temporada')} {seasonName(franchise.season)}</small>
        <h1>{t('Liga')}</h1>
      </div>
      {/* Both change your save only. */}
      {schedule && !inReal && (
        <div className="st-tools">
          {save && <button className="tool" onClick={() => setEditing({})}><Ic as={PenLine} />{t('Editar')}</button>}
          <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} compact />
        </div>
      )}
    </header>
  );
  if (!schedule) return <div className="hw">{head}<p className="muted">{t('Cargando calendario…')}</p></div>;

  if (realGame) return <RealGamePage franchise={franchise} schedule={schedule} game={realGame} onChange={onChange} onBack={() => setRealGame(null)} />;

  if (page && view) {
    const story = 'story' in page ? stories.find((x) => x.id === page.story) : undefined;
    if (story) return <StorylinePage view={view} story={story} onBack={() => setPage(null)} />;
    if ('goal' in page) return <GoalPage view={view} ovrs={ovrs} onChange={onChange} onBack={() => setPage(null)} />;
  }

  const modeTabs = (
    <div className="st-modes" role="tablist">
      {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
        <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
          {t(MODE_LABEL[m])}
        </button>
      ))}
    </div>
  );

  const table = (abbrs: string[], league: string) => {
    const rows = lines.filter((x) => abbrs.includes(x.abbr)).sort(byPts);
    return <StandingsTable franchise={franchise} rows={rows} places={playoffPlaces(lines, teams, league)} cut={mode !== 'div'} changes={mode !== 'div' ? changes : {}} mine={save} />;
  };
  const leagues = ['Conferencia Este', 'Conferencia Oeste'];
  const divisions = leagues.flatMap((lg) => [...new Set(teams.filter((x) => x.league === lg).map((x) => x.division))].map((d) => ({ lg, d })));

  const newBadge = fresh > 0 && (
    <span className="nbadge"><span aria-hidden>{badgeText(fresh)}</span><span className="sr-only"> {fresh === 1 ? t('1 resultado nuevo') : t('{n} resultados nuevos', { n: fresh })}</span></span>
  );
  // Your save (your team's colour) or the real league (always blue): everything below belongs to the one picked.
  const worldSwitch = (
    <div className="st-worlds" role="group" aria-label={t('Tu partida o la liga real')}>
      <button className={inReal ? '' : 'on'} aria-pressed={!inReal} onClick={() => pickWorld('mine')}>
        <Gamepad2 size={20} aria-hidden /><span><b>{t('Tu partida')}</b><small>{t('Simulada')}</small></span>
      </button>
      <button className={`real ${inReal ? 'on' : ''}`} aria-pressed={inReal} onClick={() => pickWorld('real')}>
        <Globe size={20} aria-hidden /><span><span className="lbl"><b>{t('Liga real')}</b>{!inReal && newBadge}</span><small>{lastDay ? t('Hasta el {date}', { date: shortDate(lastDay) }) : t('Sin empezar')}</small></span>
      </button>
    </div>
  );
  const tabBar = (
    <SectionTabs active={`${world}-${tab}`}><div className="st-views" role="tablist">
      {tabs.map((v) => (
        <button key={v} role="tab" aria-selected={tab === v} className={tab === v ? 'on' : ''} onClick={() => pickTab(v)}>
          {t(TAB_LABEL[v])}{inReal && v === 'results' && tab !== 'results' && newBadge}
        </button>
      ))}
    </div></SectionTabs>
  );
  const source = first && (tab === 'table' || tab === 'results') && (
    <p className="st-note">
      {lastDay ? t('Liga real hasta el {date}', { date: longDate(lastDay) }) : t('La temporada real aún no ha empezado en tu día.')}
      {' · '}{t('Fuente: Wikipedia')}
    </p>
  );

  return (
    <div className={`hw standings-page ${tab === 'playoffs' ? 'po-wide' : ''}`}>
      {head}
      {first && worldSwitch}
      <div className={inReal ? 'st-real' : ''}>
        {tabBar}
        {tab === 'team' && view && <YourTeam franchise={franchise} schedule={schedule} rows={save} ovrs={ovrs} view={view} stories={stories}
          verdict={verdict} expected={verdict && expectedGoal(rosterRank(franchise, ovrs))} onGoal={() => openPage({ goal: true })} onStory={(id) => openPage({ story: id })} />}
        {tab === 'stories' && <LeagueStories franchise={franchise} schedule={schedule} rows={save} ovrs={ovrs} onPower={() => { setMode('power'); pickTab('table'); window.scrollTo(0, 0); }} />}
        {tab === 'table' && inReal && <NewsStrip franchise={franchise} changes={changes} />}
        {tab === 'table' && modeTabs}
        {tab === 'table' && mode !== 'power' && !inReal && (
          <MyLeague franchise={franchise} schedule={schedule} save={save} mode={mode} divisions={divisions} onEdit={(only) => setEditing({ only })} />
        )}
        {tab === 'table' && mode !== 'power' && inReal && (mode !== 'div' ? (
          <section className="st-card">{table(teams.filter((x) => x.league === mode).map((x) => x.abbr), mode)}</section>
        ) : (
          divisions.map(({ lg, d }) => (
            <section key={lg + d} className="st-card">
              <h2 className="st-div">{t(lg)} · {t(d)}</h2>
              {table(teams.filter((x) => x.league === lg && x.division === d).map((x) => x.abbr), lg)}
            </section>
          ))
        ))}
        {tab === 'table' && mode !== 'power' && inReal && <PlaceLegend />}
        {tab === 'playoffs' && (inReal ? <RealPlayoffs franchise={franchise} lines={lines} /> : <MyPlayoffs franchise={franchise} rows={save} onChange={onChange} />)}
        {tab === 'table' && mode === 'power' && (
          <section className="st-card">
            {inReal ? <RealPower franchise={franchise} ranked={realRanked} places={save ? placesOf(ranked) : {}} /> : <MyPower franchise={franchise} ranked={ranked} places={placesOf(realRanked)} />}
          </section>
        )}
        {tab === 'results' && (
          <section className="st-card">
            {inReal
              ? <RealResults franchise={franchise} schedule={schedule} today={day} lastDay={lastDay} records={Object.fromEntries(lines.map((r) => [r.abbr, [r.w, r.l, r.otl] as Rec]))} startDay={lastOpened?.date} onOpen={openGame} />
              : <MyResults franchise={franchise} schedule={schedule} today={day} records={save} onChange={onChange} />}
          </section>
        )}
        {source}
      </div>
      {editing && <StandingsEditor franchise={franchise} rows={save ?? {}} only={editing.only} onChange={onChange} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Your league, as the basketball app shows it: the record of your save next to the real team after the same games. */
function MyLeague({ franchise, schedule, save, mode, divisions, onEdit }: {
  franchise: Franchise; schedule: Schedule; save?: Record<string, Rec>; mode: Mode;
  divisions: { lg: string; d: string }[]; onEdit: (only?: string) => void;
}) {
  if (!save) {
    return (
      <section className="st-card st-empty">
        <h2>{t('Rellena la clasificación de tu partida con una foto')}</h2>
        <ol>
          <li>{t('En tu partida, abre la clasificación (Standings).')}</li>
          <li>{t('Haz una foto a la tele. Si no caben todos los equipos, haz una foto por cada división o conferencia.')}</li>
          <li>{t('Toca «Leer foto», elige las fotos y revisa lo leído antes de guardar.')}</li>
        </ol>
        <p>{t('La foto se lee en tu dispositivo y no se guarda ni se envía. Después, cada resultado que apuntes se suma solo.')}</p>
        <button className="tool" onClick={() => onEdit()}><Ic as={PenLine} />{t('Escribirla a mano')}</button>
      </section>
    );
  }
  const teams = teamsOf(franchise);
  const compared = teams.filter((x) => save[x.abbr]).map((x) => compareWithReal(save[x.abbr], schedule[x.abbr])).filter((c): c is RealCompare => !!c);
  const close = compared.filter((c) => Math.abs(c.diff) <= 10).length;
  const card = (list: LeagueTeam[], league: string) => {
    // From the save's rows, not the list of teams: their order settles the ties, as in the bracket.
    const rows = linesOf(save).filter((r) => list.some((x) => x.abbr === r.abbr)).map((r) => ({ ...r, cmp: compareWithReal(save[r.abbr], schedule[r.abbr]) })).sort(byPts);
    const missing = list.filter((x) => !save[x.abbr]);
    // Playoff places only when the whole league is there (a photo may show one division).
    const whole = teams.filter((x) => x.league === league);
    const places = whole.every((x) => save[x.abbr]) ? playoffPlaces(linesOf(save), teams, league) : {};
    return (
      <>
        {rows.length > 0 && <MyTable franchise={franchise} rows={rows} places={places} cut={mode !== 'div'} onEdit={onEdit} />}
        {missing.length > 0 && (
          <p className="st-missing">
            {rows.length ? t('Sin leer todavía: {teams}.', { teams: missing.map(nickname).join(', ') }) : t('Sin datos todavía: lee una foto de esta tabla.')}
          </p>
        )}
      </>
    );
  };
  const inDiv = ({ lg, d }: { lg: string; d: string }) => teams.filter((x) => x.league === lg && x.division === d);
  const hasData = (x: { lg: string; d: string }) => inDiv(x).some((y) => save[y.abbr]);
  const date = franchise.saveStandings?.date;
  return (
    <>
      {mode !== 'div' ? (
        <section className="st-card">{card(teams.filter((x) => x.league === mode), mode)}</section>
      ) : (
        // Divisions you have read come first.
        [...divisions].sort((x, y) => Number(hasData(y)) - Number(hasData(x))).map((x) => (
          <section key={x.lg + x.d} className="st-card">
            <h2 className="st-div">{t(x.lg)} · {t(x.d)}</h2>
            {card(inDiv(x), x.lg)}
          </section>
        ))
      )}
      <PlaceLegend />
      <p className="st-note">
        {compared.length > 0 && `${compared.some((c) => c.partial)
          ? t('«Real»: el equipo real tras los mismos partidos; si lleva menos, el ± se ajusta a los tuyos.')
          : t('«Real»: el equipo real tras el mismo número de partidos. ±: puntos por encima o por debajo.')} `}
        {t('¿Algún dato mal, o empatados en otro orden? Toca el equipo para corregirlo.')}
      </p>
      {compared.length > 0 && (
        <section className="st-card st-alike">
          <div>
            <b>{t('Parecido con la realidad')}</b>
            <small>{t('{n} de {total} equipos a 10 puntos o menos de los reales', { n: close, total: compared.length })}</small>
          </div>
          <strong>{Math.round((close / compared.length) * 100)}%</strong>
        </section>
      )}
      <p className="st-note">
        {date && `${t('Actualizada el {date} de tu partida', { date: shortDate(date) })} · `}
        <button className="st-link" onClick={() => onEdit()}>{t('Editar a mano')}</button>
      </p>
    </>
  );
}

function MyTable({ franchise, rows, places, cut, onEdit }: {
  franchise: Franchise; rows: (Record3 & { abbr: string; cmp: RealCompare | null })[]; places: Places; /** Line under the last playoff place */ cut: boolean; onEdit: (abbr: string) => void;
}) {
  const me = myTeam(franchise);
  const hasReal = rows.some((r) => r.cmp);
  return (
    <table className="st-table st-edit">
      <thead>
        <tr>
          <th className="c">#</th><th className="l">{t('Equipo')}</th><th className="wide">{t('PJ')}</th><th>{t('G-P-OTL')}</th><th>{t('Pts')}</th>
          {hasReal && <><th>{t('Real')}</th><th title={t('Puntos respecto al equipo real tras los mismos partidos')}>±</th></>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const p = places[r.abbr];
          const d = r.cmp?.diff ?? 0;
          const tm = teamByAbbr(franchise, r.abbr);
          return (
            <tr key={r.abbr} className={`${r.abbr === me?.abbr ? 'me' : ''} ${cut && i > 0 && !p && places[rows[i - 1].abbr] ? 'cut' : ''}`} onClick={() => onEdit(r.abbr)} title={t('Toca para corregir')}>
              <Place n={i + 1} place={p} />
              <td className="st-team"><TeamBadge team={tm} size="sm" /><button>{tm ? nickname(tm) : r.abbr}</button></td>
              <td className="wide">{played(r)}</td>
              <td>{wlo(r)}</td>
              <td className="b">{points(r)}</td>
              {hasReal && (
                <>
                  <td className="m">{r.cmp ? wlo(r.cmp.real) : '–'}</td>
                  <td className={d > 0 ? 'up' : d < 0 ? 'down' : 'm'}>{!r.cmp ? '' : d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '='}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

type Places = Record<string, 'div' | 'wc'>;
const PLACE = { div: 'Entre los 3 primeros de su división', wc: 'Wild card' } as const;

/** The place column: green in the top three of its division, amber in a wild card, plain when out of the playoffs. */
function Place({ n, place }: { n: number; place?: 'div' | 'wc' }) {
  const label = place && t(PLACE[place]);
  return <td className="c pl"><span className={`spot ${place ?? ''}`} title={label}>{n}{label && <span className="sr-only"> · {label}</span>}</span></td>;
}

/** What the marks of the place column mean. */
function PlaceLegend() {
  return (
    <p className="st-legend">
      <span><i className="spot div" aria-hidden />{t(PLACE.div)}</span>
      <span><i className="spot wc" aria-hidden />{t(PLACE.wc)}</span>
      <span>{t('Entran 8 por conferencia en los playoffs')}</span>
    </p>
  );
}


/** «↑2» green / «↓1» red: places moved in the league since your last look. */
function PlaceTag({ move }: { move: number }) {
  const n = Math.abs(move);
  const label = t(move > 0 ? 'Sube {n} desde tu última visita' : 'Baja {n} desde tu última visita', { n });
  const Icon = move > 0 ? ArrowUp : ArrowDown;
  return <span className={`placetag ${move > 0 ? 'up' : 'down'}`} title={label}><Icon size={12} strokeWidth={3} aria-hidden />{n}<span className="sr-only"> {label}</span></span>;
}

/** Teams that moved in their real league since your last look; the new results are counted on the «Liga real» button and tab. */
function NewsStrip({ franchise, changes }: { franchise: Franchise; changes: Record<string, number> }) {
  const me = myTeam(franchise)?.abbr;
  const moved = Object.entries(changes).sort(([a, x], [b, y]) => Number(b === me) - Number(a === me) || Math.abs(y) - Math.abs(x) || y - x);
  if (!moved.length) return null;
  return (
    <section className="st-news">
      <BellRing size={16} aria-hidden />
      <div>
        <b>{t('La liga real desde tu última visita')}</b>
        <p>{moved.length === 1 ? t('1 equipo cambia de puesto') : t('{n} equipos cambian de puesto', { n: moved.length })}</p>
        <ul>
          {moved.slice(0, 6).map(([abbr, move]) => {
            const tm = teamByAbbr(franchise, abbr);
            return <li key={abbr} className={abbr === me ? 'me' : ''}><TeamBadge team={tm} size="sm" />{tm ? nickname(tm) : abbr}<PlaceTag move={move} /></li>;
          })}
          {moved.length > 6 && <li className="more">+{moved.length - 6}</li>}
        </ul>
      </div>
    </section>
  );
}

function TeamCell({ franchise, abbr, move }: { franchise: Franchise; abbr: string; move?: number }) {
  const tm = teamByAbbr(franchise, abbr);
  return <td className="st-team"><TeamBadge team={tm} size="sm" /><span>{tm ? nickname(tm) : abbr}</span>{!!move && <PlaceTag move={move} />}</td>;
}

function StandingsTable({ franchise, rows, places, cut, changes, mine }: {
  franchise: Franchise; rows: RealLine[]; places: Places; /** Line under the last playoff place */ cut: boolean; changes: Record<string, number>;
  /** Your league's records next to the real one. */ mine?: Record<string, Rec>;
}) {
  const me = myTeam(franchise);
  const showMine = !!mine && Object.keys(mine).length > 0;
  return (
    <table className="st-table">
      <thead>
        <tr>
          <th className="c">#</th><th className="l">{t('Equipo')}</th><th className="wide">{t('PJ')}</th><th>{t('G-P-OTL')}</th><th>{t('Pts')}</th>
          <th className={showMine ? 'xsoff' : ''} title={t('Últimos 10')}>{t('Últ. 10')}</th><th className="wide">{t('Racha')}</th>
          {showMine && <th>{t('Tu liga')}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const p = places[r.abbr];
          return (
            <tr key={r.abbr} className={`${r.abbr === me?.abbr ? 'me' : ''} ${cut && i > 0 && !p && places[rows[i - 1].abbr] ? 'cut' : ''}`}>
              <Place n={i + 1} place={p} />
              <TeamCell franchise={franchise} abbr={r.abbr} move={changes[r.abbr]} />
              <td className="wide">{played(r)}</td>
              <td>{wlo(r)}</td>
              <td className="b">{r.pts}</td>
              <td className={showMine ? 'xsoff' : ''}>{wlo(r.last10)}</td>
              <td className="wide">{streakText(r.streak)}</td>
              {showMine && <td className="m">{mine![r.abbr] ? mine![r.abbr].join('-') : '–'}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Place in the other ranking and how many places better (+) or worse (−) your league has the team. */
function OtherPlace({ place, d }: { place?: number; d: number }) {
  return (
    <>
      <td className="m">{place ? `${place}º` : '–'}</td>
      <td className={!place ? '' : d > 0 ? 'up' : d < 0 ? 'down' : 'm'} title={t('Puestos mejor (+) o peor (−) en tu liga que en el power ranking real')}>{!place ? '' : d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '='}</td>
    </>
  );
}

/** Teams a power ranking shows before unfolding it. */
const TOP = 10;

/** Rows of a power ranking: the top 10 plus your team, wherever it is, and the rest folded. */
function usePowerFold<T extends { abbr: string }>(ranked: T[], me?: string) {
  const [open, setOpen] = useState(false);
  const rows = ranked.map((r, i) => ({ r, place: i + 1 }));
  const top = rows.filter(({ r, place }) => place <= TOP || r.abbr === me);
  const folded = rows.length - top.length;
  const button: ReactNode = folded > 0 && (
    <button className={`st-fold ${open ? 'open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? t('Ver solo los 10 primeros') : t('Ver los otros {n} equipos', { n: folded })}<ChevronDown size={16} aria-hidden />
    </button>
  );
  return { rows: open ? rows : top, button };
}

/** Power ranking of the real league, with each team's place in the one of your save. */
function RealPower({ franchise, ranked, places }: { franchise: Franchise; ranked: ReturnType<typeof realPower>; places: Record<string, number> }) {
  const me = myTeam(franchise);
  const showMine = Object.keys(places).length > 0;
  const fold = usePowerFold(ranked, me?.abbr);
  if (!ranked.length) return <p className="muted">{t('Aún no hay partidos reales jugados antes de tu día.')}</p>;
  return (
    <>
      <table className="st-table st-power">
        <thead>
          <tr>
            <th className="c">#</th><th className="l">{t('Equipo')}</th><th className={showMine ? 'xsoff' : ''}>{t('G-P-OTL')}</th>
            <th title={t('Goles de diferencia por partido')}>{t('Dif. goles')}</th><th className="wide">{t('Últ. 10')}</th>
            {showMine && <><th>{t('Tu liga')}</th><th>±</th></>}
          </tr>
        </thead>
        <tbody>
          {fold.rows.map(({ r, place }) => (
            <tr key={r.abbr} className={r.abbr === me?.abbr ? 'me' : ''}>
              <td className="c pl">{place}</td>
              <TeamCell franchise={franchise} abbr={r.abbr} />
              <td className={showMine ? 'xsoff' : ''}>{wlo(r)}</td>
              <td className="b">{r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}{Math.abs(r.diff).toFixed(2)}</td>
              <td className="wide">{wlo(r.last10)}</td>
              {showMine && <OtherPlace place={places[r.abbr]} d={places[r.abbr] ? place - places[r.abbr] : 0} />}
            </tr>
          ))}
        </tbody>
      </table>
      {fold.button}
      <p className="st-note">
        {t('Ranking propio de la app: goles de diferencia por partido más la forma de los últimos 10.')}{' '}
        {showMine ? t('«Tu liga»: puesto en el power ranking de tu partida.') : t('Lee una foto de la clasificación de tu partida para ver tu puesto junto a cada equipo.')}
      </p>
    </>
  );
}

/** Power ranking of your save, with each team's place in the real one. */
function MyPower({ franchise, ranked, places }: { franchise: Franchise; ranked: PowerLine[]; places: Record<string, number> }) {
  const me = myTeam(franchise);
  const fold = usePowerFold(ranked, me?.abbr);
  const hasOvr = ranked.some((r) => r.ovr);
  const hasWl = ranked.some((r) => r.wl);
  const showReal = Object.keys(places).length > 0;
  // On the narrowest phones the record gives way (the table has it).
  const wlClass = hasOvr && showReal ? 'xsoff' : '';
  if (!ranked.length) return <p className="muted">{t('Lee una foto de tu clasificación para ver el power ranking de tu partida.')}</p>;
  return (
    <>
      <table className="st-table st-power">
        <thead>
          <tr>
            <th className="c">#</th><th className="l">{t('Equipo')}</th>{hasWl && <th className={wlClass}>{t('G-P-OTL')}</th>}
            {hasOvr && <th title={t('Media (OVR) de las líneas, con más peso para las primeras y el portero')}>{t('Media')}</th>}
            {showReal && <><th>{t('Real')}</th><th>±</th></>}
          </tr>
        </thead>
        <tbody>
          {fold.rows.map(({ r, place }) => (
            <tr key={r.abbr} className={r.abbr === me?.abbr ? 'me' : ''}>
              <td className="c pl">{place}</td>
              <TeamCell franchise={franchise} abbr={r.abbr} />
              {hasWl && <td className={wlClass}>{r.wl ? r.wl.join('-') : '–'}</td>}
              {hasOvr && <td className="b">{r.ovr ? r.ovr.toFixed(1) : '–'}</td>}
              {showReal && <OtherPlace place={places[r.abbr]} d={places[r.abbr] ? places[r.abbr] - place : 0} />}
            </tr>
          ))}
        </tbody>
      </table>
      {fold.button}
      <p className="st-note">
        {hasOvr && hasWl ? t('Ranking propio de la app: la media de sus líneas y su portero, y el balance de tu clasificación, que pesa más cuantos más partidos llevas.')
          : hasWl ? t('Ranking propio de la app: el balance de tu clasificación.')
            : t('Ranking propio de la app: la media de sus líneas y su portero, hasta que leas tu clasificación.')}
        {showReal && ` ${t('«Real»: puesto en el power ranking real.')}`}
      </p>
    </>
  );
}
