import { Ic } from './Icon';
import { CalendarDays, Check, ChevronDown, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Franchise } from '../types';
import { myTeam, teamByAbbr, teamsOf, nickname } from '../league';
import {
  OPENING_DAY, addDays, keyDates, keyText, longDate, played, points, shortDate,
  type KeyDate, seasonName } from '../schedule';
import { isWhole, useSchedule } from '../mySchedule';
import TeamBadge from './TeamBadge';
import SeasonCalendar from './SeasonCalendar';
import { GameDayCard, PlayoffCard } from './GameDay';
import SyncPhotos from './SyncPhotos';
import UploadSchedule from './UploadSchedule';
import PendingTasks from './PendingTasks';
import type { PendingMoves } from '../badges';
import { isKeyMove, moveTitle, undoMove, type MoveIndex, type MovesFile, type MovesSection } from '../moves';
import { Pills } from './FilterBar';
import PageHead from './PageHead';
import TeamHero from './TeamHero';
import { teamLine } from '../teamLine';
import Seasons from './Seasons';
import YourTeam from './YourTeam';
import { byPts, toRecord } from '../realLeague';
import { saveRows } from '../saveStandings';
import { AdvisorCard } from './Advisor';
import { PlayoffPath } from './PlayoffRun';
import Standings from './Standings';
import { linesOf, playoffsEnd } from '../playoffs';
import { myPlayoffs } from '../myPlayoffs';
import { CloseSeasonCard } from './CloseSeason';
import { isFirstSeason, seasonIsOver } from '../season';
import { t } from '../i18n';

export type HomeMode = 'date' | 'team' | 'league' | 'history';

interface Props { franchise: Franchise; onChange: (f: Franchise) => void; /** Which of its options is open */ mode: HomeMode; onModeChange: (m: HomeMode) => void; /** Your league opens in the main column, not here */ wide: boolean; goTo: (tab: 'setup' | 'league') => void; onOpenBracket: () => void; pending: PendingMoves | null; /** Real moves of the season, when your save follows them */ file: MovesFile | null; moveIndex: MoveIndex; onOpenMoves: (section: MovesSection, pendingOnly: boolean) => void; onEvaluateTrade: () => void; onOpenGameDay: () => void; onOpenAdvisor: () => void; calendarSignal?: number }

const NO_MOVES: MovesFile['moves'] = [];

export default function Agenda({ franchise, onChange, mode, onModeChange, wide, goTo, onOpenBracket, pending, file, moveIndex, onOpenMoves, onEvaluateTrade, onOpenGameDay, onOpenAdvisor, calendarSignal = 0 }: Props) {
  const schedule = useSchedule(franchise);
  const [calOpen, setCalOpen] = useState(false);
  // The centre button of the bottom bar opens the calendar when you are already on the agenda
  const firstSignal = useRef(calendarSignal);
  useEffect(() => { if (calendarSignal !== firstSignal.current) setCalOpen(true); }, [calendarSignal]);

  const me = myTeam(franchise);
  const day = franchise.currentDate ?? OPENING_DAY;
  const setDay = (d: string) => onChange({ ...franchise, currentDate: d });

  const games = useMemo(() => (schedule && me ? schedule[me.abbr] ?? [] : []), [schedule, me]);
  const next = games.find((g) => g.date >= day);
  const rows = useMemo(() => saveRows(franchise, games), [franchise, games]);
  const playoffs = useMemo(() => myPlayoffs(franchise, rows), [franchise, rows]);
  // Days with real moves for your save, for the arrows of the day.
  const moveDays = useMemo(() => [...new Set((file?.moves ?? []).filter((m) => isKeyMove(m, moveIndex, me?.abbr)).map((m) => m.d))].sort(), [file, moveIndex, me?.abbr]);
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
  // Without moves on that side (there are none after today in the real league), one day at a time.
  const prevMove = [...moveDays].reverse().find((d) => d < day);
  const nextMove = moveDays.find((d) => d > day);
  const nextKey = dates.find((k) => k.date >= day);
  // Stops are evenly spaced; the bar fills between them in proportion to the days passed.
  const progress = (() => {
    const k = dates.map((x) => x.date);
    if (day <= k[0]) return 0;
    if (day >= k[k.length - 1]) return 1;
    const i = k.findIndex((d, j) => day >= d && day < k[j + 1]);
    return (i + daysBetween(k[i], day) / daysBetween(k[i], k[i + 1])) / (k.length - 1);
  })();

  // What you have already decided, latest first, to take it back if needed
  const decided = (file?.moves ?? []).filter((m) => franchise.moves?.[m.id]).reverse();

  const options: [HomeMode, string][] = [['date', t('Por fecha')], ['team', t('Tu equipo')], ['league', t('Liga')], ['history', t('Historia')]];
  const tabs = <Pills className="big ag-tabs" label={t('Agenda de la temporada')} value={mode} onChange={onModeChange} options={options.filter(([x]) => x !== 'league' || !wide)} />;
  if (mode === 'league') return <>{tabs}<Standings world="mine" inHome franchise={franchise} onChange={onChange} /></>;
  if (mode === 'team') return <>{tabs}<YourTeam franchise={franchise} schedule={schedule} rows={rows} games={games} onChange={onChange} onAdd={() => onModeChange('date')} /></>;
  if (mode === 'history') return <>{tabs}<Seasons franchise={franchise} onChange={onChange} moves={file?.moves ?? NO_MOVES} index={moveIndex} onOpenTrades={() => onOpenMoves('trades', false)} /></>;

  const synced = file && <span className="ag-sync"><RefreshCw size={12} aria-hidden />{t('Al día con la liga real · datos del {d} (Wikipedia)', { d: shortDate(file.built) })}</span>;
  // The day of the save: inside the header of your team on phones, on a card of its own beside the sections
  const saveDay = (
    <>
      {(wide || !franchise.currentDate) && <div className="sc-eyebrow">{franchise.currentDate ? t('Tu partida está en') : `${t('Temporada')} ${seasonName(franchise.season)} · ${t('División {d}', { d: t(me.division) })}`}</div>}
      {franchise.currentDate ? (
        <div className="sc-row">
          <button className="sc-arrow" aria-label={prevMove ? t('Día anterior con movimientos') : t('Día anterior')} onClick={() => setDay(prevMove ?? addDays(day, -1))}>‹</button>
          <button className="sc-date" onClick={() => setCalOpen(true)} aria-label={t('Cambiar el día')}>
            <span className="sc-big">{longDay(day)} <i aria-hidden>▾</i></span>
            <small>{longWeekday(day)} · {phaseOf(day, dates)}</small>
          </button>
          <button className="sc-arrow" aria-label={nextMove ? t('Día siguiente con movimientos') : t('Día siguiente')} onClick={() => setDay(nextMove ?? addDays(day, 1))}>›</button>
        </div>
      ) : (
        <div className="sc-intro">
          <b>{t('¿En qué día está tu partida?')}</b>
          <p>{t('En la primera temporada el juego sigue el calendario real. Pon el día de tu partida y te digo qué toca.')}</p>
          <button className="sc-pick" onClick={() => setCalOpen(true)}><Ic as={CalendarDays} />{t('Elegir el día')}</button>
        </div>
      )}
      {onPath ? <PlayoffPath franchise={franchise} run={run!} /> : <div className="rail">
        <div className="rail-track" />
        {day >= dates[0].date && (
          <>
            <div className="rail-fill" style={{ width: `calc(${(100 * (dates.length - 1)) / dates.length}% * ${progress})` }} />
            <div className="rail-dot" style={{ left: `calc(${50 / dates.length}% + ${(100 * (dates.length - 1)) / dates.length}% * ${progress} - 8.5px)` }} />
          </>
        )}
        <div className="rail-stops">
          {dates.map((k) => (
            <button key={k.date} className={k.date <= day ? 'past' : ''} onClick={() => setDay(k.date)} title={keyText(k).long}>
              <span className="rd" /><b>{keyText(k).label}</b><small>{shortDate(k.date)}</small>
            </button>
          ))}
        </div>
      </div>}
    </>
  );

  return (
    <>
      {!wide ? <TeamHero team={me} line={teamLine(franchise, games, rows)}>{saveDay}</TeamHero> : <PageHead icon={CalendarDays} eyebrow={`${t('Temporada')} ${seasonName(franchise.season)}`} title={t('Agenda de la temporada')}
        text={synced} />}
      {tabs}
      {wide && <section className="savecard" aria-label={t('Tu partida está en')}>{saveDay}</section>}

      {first && day <= OPENING_DAY && (
        <section className="card clickable setuplink" onClick={() => goTo('setup')}>
          <h3 className="sectiontitle" style={{ margin: 0 }}><Ic as={SlidersHorizontal} />{t('Antes de empezar: configura tu partida')}</h3>
          <p className="muted" style={{ margin: '0.3rem 0 0' }}>{t('Ajustes y sliders recomendados para que la simulación se parezca a la temporada real.')}</p>
        </section>
      )}

      {/* The game first, and then what is due in your save */}
      {playoffs ? <PlayoffCard franchise={franchise} schedule={schedule} rows={rows} playoffs={playoffs} onChange={onChange} onOpen={onOpenGameDay} onOpenBracket={onOpenBracket} />
        : (first || next || isWhole(games)) && <GameDayCard franchise={franchise} schedule={schedule} onChange={onChange} onOpen={onOpenGameDay} />}
      {seasonIsOver(franchise) && !(onPath && (run!.stage === 'playing' || run!.stage === 'waiting')) && <CloseSeasonCard franchise={franchise} onChange={onChange} />}
      {!first && !playoffs && <UploadSchedule franchise={franchise} schedule={schedule} onChange={onChange} onOpenCalendar={() => setCalOpen(true)} />}
      {nextKey && (
        <div className="nexthint">
          <span className="nh-icon" aria-hidden>▶</span>
          <p>
            <b>{t('Próxima fecha clave')}: {keyText(nextKey).long}, {shortDate(nextKey.date)} ({daysBetween(day, nextKey.date) === 0 ? t('hoy') : t('en {n} días', { n: daysBetween(day, nextKey.date) })})</b>
            {keyText(nextKey).tip && <><br /><span>{keyText(nextKey).tip}</span></>}
            {(nextKey.label === 'Traspasos' || nextKey.label === 'All-Star') && <> <a onClick={onEvaluateTrade}>{t('Evaluar un traspaso')}</a></>}
            {next && next.date !== day && <><br /><a onClick={() => setDay(next.date)}>{t('Ir al próximo partido')} ({shortDate(next.date)})</a></>}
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

      {!first && <section className="card clickable" onClick={() => setCalOpen(true)}>
        <h3 className="sectiontitle" style={{ margin: 0 }}><Ic as={CalendarDays} />{t('Calendario de la temporada')}</h3>
        <p className="muted" style={{ margin: '0.3rem 0 0' }}>{games.length ? t('Tus partidos y los hitos de la temporada. Desde ahí añades o cambias partidos.') : t('Los hitos de la temporada: All-Star, cierre de traspasos, playoffs…')}</p>
      </section>}

      {calOpen && <SeasonCalendar franchise={franchise} schedule={schedule} onChange={onChange} onClose={() => setCalOpen(false)} />}

      {!wide && synced && <p className="ag-foot">{synced}</p>}
    </>
  );
}

/** «12 may 2026» in the condensed headline of the save card. */
const longDay = (d: string) => `${shortDate(d)} ${d.slice(0, 4)}`;
const longWeekday = (d: string) => longDate(d).split(',')[0];

/** Where the season is on a day, between the key dates. */
function phaseOf(day: string, dates: readonly KeyDate[]) {
  const at = (label: string) => dates.find((x) => x.label === label)!.date;
  if (day < dates[0].date) return t('Pretemporada');
  if (day < at('All-Star')) return t('Temporada regular');
  if (day < at('Traspasos')) return t('Tras el All-Star');
  if (day <= at('Fin')) return t('Tras el cierre de traspasos');
  if (day < at('Playoffs')) return t('Fin de la temporada regular');
  return day < at('Libres') ? t('Playoffs') : t('Agencia libre');
}

const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000);
