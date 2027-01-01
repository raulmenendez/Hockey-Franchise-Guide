import { Ic } from './Icon';
import { CalendarDays, Check, ChevronDown, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Franchise } from '../types';
import { myTeam, teamByAbbr, teamsOf, nickname } from '../league';
import {
  OPENING_DAY, gameKey, keyDates, keyText, longDate, played, points, seasonName, shortDate } from '../schedule';
import { isWhole, useSchedule } from '../mySchedule';
import TeamBadge from './TeamBadge';
import SaveWeek from './SaveWeek';
import { LeagueDay } from './StandingsResults';
import { DayGameCard, GameDayCard, PlayoffCard } from './GameDay';
import SyncPhotos from './SyncPhotos';
import UploadSchedule from './UploadSchedule';
import PendingTasks from './PendingTasks';
import type { NavBadge, PendingMoves } from '../badges';
import { moveTitle, undoMove, type MoveIndex, type MovesFile, type MovesSection } from '../moves';
import HomeTabs from './HomeTabs';
import PageHead from './PageHead';
import TeamHero from './TeamHero';
import { teamLine } from '../teamLine';
import Seasons from './Seasons';
import YourTeam from './YourTeam';
import { byPts, toRecord } from '../realLeague';
import { saveRows } from '../saveStandings';
import { AdvisorCard } from './Advisor';
import Standings from './Standings';
import LeagueHead from './LeagueHead';
import { linesOf, playoffsEnd } from '../playoffs';
import { myPlayoffs } from '../myPlayoffs';
import { CloseSeasonCard } from './CloseSeason';
import { isFirstSeason, seasonIsOver } from '../season';
import { t } from '../i18n';

export type HomeMode = 'date' | 'team' | 'league' | 'history';

interface Props { franchise: Franchise; onChange: (f: Franchise) => void; /** Which of its options is open */ mode: HomeMode; onModeChange: (m: HomeMode) => void; /** Day on screen, which may not be the one of your save */ shown: string; /** Null goes back to the day of the save */ onShow: (day: string | null) => void; onAdvance: (day: string) => void; onOpenCalendar: (day?: string) => void; /** The week is over both columns, not here */ weekAbove: boolean; /** Your league opens in the main column, not here */ wide: boolean; goTo: (tab: 'setup' | 'league') => void; onOpenBracket: () => void; pending: PendingMoves | null; /** Real moves of the season, when your save follows them */ file: MovesFile | null; moveIndex: MoveIndex; onOpenMoves: (section: MovesSection, pendingOnly: boolean) => void; onEvaluateTrade: () => void; /** A game of yours, or the next one */ onOpenGameDay: (key?: string) => void; onOpenAdvisor: () => void; onOpenReal: () => void; /** Real results not seen yet */ realBadge?: NavBadge }

const NO_MOVES: MovesFile['moves'] = [];

export default function Agenda({ franchise, onChange, mode, onModeChange, shown, onShow, onAdvance, onOpenCalendar, weekAbove, wide, goTo, onOpenBracket, pending, file, moveIndex, onOpenMoves, onEvaluateTrade, onOpenGameDay, onOpenAdvisor, onOpenReal, realBadge }: Props) {
  const schedule = useSchedule(franchise);
  const me = myTeam(franchise);
  const day = franchise.currentDate ?? OPENING_DAY;

  const games = useMemo(() => (schedule && me ? schedule[me.abbr] ?? [] : []), [schedule, me]);
  const next = games.find((g) => g.date >= day);
  const rows = useMemo(() => saveRows(franchise, games), [franchise, games]);
  const playoffs = useMemo(() => myPlayoffs(franchise, rows), [franchise, rows]);
  const [showDone, setShowDone] = useState(false);

  if (!me) return <p className="muted">{t('Elige tu equipo en el menú para ver tu agenda.')}</p>;
  if (!schedule) return <p className="muted">{t('Cargando calendario…')}</p>;

  const division = teamsOf(franchise).filter((t) => t.league === me.league && t.division === me.division);
  const saveTable = rows ?? {};
  const hasSave = division.some((x) => saveTable[x.abbr]);
  // In the order of the rows, which settles the ties; the teams without a record go last.
  const unread = division.filter((x) => !saveTable[x.abbr]).map((x) => ({ abbr: x.abbr, ...toRecord([0, 0, 0]) }));
  const table = [...linesOf(saveTable).filter((r) => division.some((x) => x.abbr === r.abbr)), ...unread].sort(byPts);
  const first = isFirstSeason(franchise);
  const dates = keyDates(franchise.season);
  const run = playoffs?.run;
  const onPath = !!run?.series && run.stage !== 'unknown' && day <= playoffsEnd(franchise.season);
  // The week says how long is left to the next key date; what to do about it shows when it is close.
  const nextKey = dates.find((k) => k.date >= day && daysBetween(day, k.date) <= KEY_NEAR);
  // What you have already decided, latest first, to take it back if needed
  const decided = (file?.moves ?? []).filter((m) => franchise.moves?.[m.id]).reverse();

  // On phones only the home screen has them, so the other pages do not pile up bars: the Agenda button comes back here.
  const tabs = (wide || mode === 'date') && <HomeTabs key="options" franchise={franchise} mode={mode} wide={wide} onMode={onModeChange} onReal={onOpenReal} badge={realBadge} />;
  if (mode === 'league') return <><LeagueHead franchise={franchise} world="mine" /><Standings world="mine" inHome franchise={franchise} onChange={onChange} /></>;
  if (mode === 'team') return <>{tabs || <h1 className="ui-title ag-title">{t('Tu equipo')}</h1>}<YourTeam franchise={franchise} schedule={schedule} rows={rows} games={games} onChange={onChange} onAdd={() => onModeChange('date')} /></>;
  if (mode === 'history') return <>{tabs}<Seasons franchise={franchise} onChange={onChange} moves={file?.moves ?? NO_MOVES} index={moveIndex} onOpenTrades={() => onOpenMoves('trades', false)} /></>;

  const synced = file && <span className="ag-sync"><RefreshCw size={12} aria-hidden />{t('Al día con la liga real · datos del {d} (Wikipedia)', { d: shortDate(file.built) })}</span>;
  const week = <SaveWeek franchise={franchise} schedule={schedule} shown={shown} onShow={onShow} onOpenCalendar={onOpenCalendar} onOpenBracket={onOpenBracket} file={file} moveIndex={moveIndex} />;
  const league = !wide && <LeagueDay franchise={franchise} schedule={schedule} day={shown} records={rows} onChange={onChange} />;
  // The week goes inside the header of your team on phones, on a card of its own beside the sections and, next to your league, over both columns
  const top = (
    <>
      {!wide ? <TeamHero team={me} line={teamLine(franchise, games, rows)}>{week}</TeamHero>
        : !weekAbove && <PageHead icon={CalendarDays} eyebrow={`${t('Temporada')} ${seasonName(franchise.season)}`} title={t('Agenda de la temporada')} text={synced} />}
      {tabs}
      {wide && !weekAbove && <section className="savecard" aria-label={t('Tu partida está en')}>{week}</section>}
    </>
  );

  // Another day: what you and the league did or will do then, without moving the save
  if (shown !== day) {
    const planned = games.find((g) => g.date === shown);
    const coming = planned ? undefined : playoffs?.upcoming.find((g) => g.date === shown);
    const own = playoffs?.games.find((g) => g.date === shown) ?? coming?.game;
    const game = own ?? planned;
    const idle = !game && !coming && (first || isWhole(games));
    return (
      <>
        {top}
        <section className="ag-look">
          <div>
            <b>{longDate(shown)}</b>
            <small>{idle && `${t('No juegas.')} `}{t('Tu partida: {d}', { d: shortDate(day) })}{shown > day && <> · <button className="st-link" onClick={() => onShow(null)}>{t('Volver')}</button></>}</small>
          </div>
          {shown > day ? <button className="ag-go" onClick={() => onAdvance(shown)}>{t('Avanzar aquí')}</button> : <button onClick={() => onShow(null)}>{t('Volver a hoy')}</button>}
        </section>
        {game && <DayGameCard key={shown} franchise={franchise} schedule={schedule} rows={rows} playoffs={own && playoffs} game={game} onChange={onChange} onOpen={() => onOpenGameDay(gameKey(game))} />}
        {coming && !coming.game && <p className="ag-coming"><b>{t('Playoffs')}</b> · {t('Por decidir')}{!coming.sure && ` · ${t('Si hace falta')}`}</p>}
        {league}
      </>
    );
  }

  return (
    <>
      {top}

      {first && day <= OPENING_DAY && (
        <section className="card clickable setuplink" onClick={() => goTo('setup')}>
          <h3 className="sectiontitle" style={{ margin: 0 }}><Ic as={SlidersHorizontal} />{t('Antes de empezar: configura tu partida')}</h3>
          <p className="muted" style={{ margin: '0.3rem 0 0' }}>{t('Ajustes y sliders recomendados para que la simulación se parezca a la temporada real.')}</p>
        </section>
      )}

      {/* The game first, and then what is due in your save */}
      {playoffs ? <PlayoffCard franchise={franchise} schedule={schedule} rows={rows} playoffs={playoffs} onChange={onChange} onOpen={() => onOpenGameDay()} onOpenBracket={onOpenBracket} />
        : (first || next || isWhole(games)) && <GameDayCard franchise={franchise} schedule={schedule} onChange={onChange} onOpen={() => onOpenGameDay()} onAdvance={onAdvance} between={league} />}
      {(playoffs || !(first || next || isWhole(games))) && league}
      {seasonIsOver(franchise) && !(onPath && (run!.stage === 'playing' || run!.stage === 'waiting')) && <CloseSeasonCard franchise={franchise} onChange={onChange} />}
      {!first && !playoffs && <UploadSchedule franchise={franchise} schedule={schedule} onChange={onChange} onOpenCalendar={() => onOpenCalendar()} />}
      {nextKey && (
        <div className="nexthint">
          <span className="nh-icon" aria-hidden>▶</span>
          <p>
            <b>{t('Próxima fecha clave')}: {keyText(nextKey).long}, {shortDate(nextKey.date)} ({daysBetween(day, nextKey.date) === 0 ? t('hoy') : t('en {n} días', { n: daysBetween(day, nextKey.date) })})</b>
            {keyText(nextKey).tip && <><br /><span>{keyText(nextKey).tip}</span></>}
            {(nextKey.label === 'Traspasos' || nextKey.label === 'All-Star') && <> <a onClick={onEvaluateTrade}>{t('Evaluar un traspaso')}</a></>}
          </p>
        </div>
      )}
      <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} />
      {pending && <PendingTasks franchise={franchise} onChange={onChange} day={day} pending={pending} index={moveIndex} hasGame={!!next} onOpen={onOpenMoves} />}
      <AdvisorCard franchise={franchise} onOpen={onOpenAdvisor} />

      {decided.length > 0 && (
        <section className="ag-done">
          <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone}><Check size={16} aria-hidden />{decided.length === 1 ? t('1 hecho u omitido esta temporada') : t('{n} hechos u omitidos esta temporada', { n: decided.length })}<ChevronDown size={16} className={showDone ? 'flip' : ''} aria-hidden /></button>
          {showDone && (
            <ul>
              {decided.map((m) => (
                <li key={m.id}><small>{shortDate(m.d)}</small><span><b>{moveTitle(franchise, m, moveIndex)}</b><small>{franchise.moves![m.id].s === 'done' ? t('Hecho') : t('Omitido')}</small></span>
                  <button onClick={() => onChange(undoMove(franchise, m.id, m))} aria-label={`${t('Volver a pendiente')}: ${moveTitle(franchise, m, moveIndex)}`} title={t('Volver a pendiente')}><RotateCcw size={16} aria-hidden /></button></li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* The first season has all this in Game Day and in Liga */}
      {!first && hasSave && <section className="card">
        <h3 className="sectiontitle">{t('División {d}', { d: t(me.division) })} · {t('clasificación de tu partida')}</h3>
        <table className="standings">
          <thead><tr><th>{t('Equipo')}</th><th>{t('PJ')}</th><th>{t('G')}</th><th>{t('P')}</th><th>OTL</th><th>{t('Pts')}</th></tr></thead>
          <tbody>
            {table.map((r) => {
              const tm = teamByAbbr(franchise, r.abbr);
              return (
                <tr key={r.abbr} className={r.abbr === me.abbr ? 'me' : ''}>
                  <td><TeamBadge team={tm} size="sm" /> {tm ? nickname(tm) : r.abbr}</td>
                  <td>{played(r)}</td><td>{r.w}</td><td>{r.l}</td><td>{r.otl}</td><td><b>{points(r)}</b></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button className="st-more" onClick={() => goTo('league')}>{t('Clasificación completa')} ›</button>
      </section>}

      {!first && <section className="card clickable" onClick={() => onOpenCalendar()}>
        <h3 className="sectiontitle" style={{ margin: 0 }}><Ic as={CalendarDays} />{t('Calendario de la temporada')}</h3>
        <p className="muted" style={{ margin: '0.3rem 0 0' }}>{games.length ? t('Tus partidos y los hitos de la temporada. Desde ahí añades o cambias partidos.') : t('Los hitos de la temporada: All-Star, cierre de traspasos, playoffs…')}</p>
      </section>}

      {(!wide || weekAbove) && synced && <p className="ag-foot">{synced}</p>}
    </>
  );
}

/** Days before a key date when the agenda says what to do about it. */
const KEY_NEAR = 14;
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000);
