import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, type CSSProperties } from 'react';
import { myTeam, nickname, teamByAbbr } from '../league';
import { savedResult } from '../gameday';
import { isKeyMove, type MoveIndex, type MovesFile } from '../moves';
import { myPlayoffs } from '../myPlayoffs';
import { playoffsEnd } from '../playoffs';
import { saveRows } from '../saveStandings';
import { OPENING_DAY, addDays, gameKey, keyDates, keyText, longDate, monthShort, seasonName, won, type Game, type Schedule } from '../schedule';
import type { Franchise, Score } from '../types';
import { useLogos } from '../logos';
import { getLang, t } from '../i18n';
import { Ic } from './Icon';
import { playoffSteps } from './PlayoffRun';
import { inkOn, isHex } from './SeasonMonth';

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** Monday of that day's week. */
export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7));
export const dayLetter = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'en' ? 'en-US' : 'es-ES', { weekday: 'narrow' });

/**
 * The one date of the home screen: the week of the day shown, with your games and their results. Picking a day only shows
 * it, here and in your league; the save moves with its own button (Agenda) or from the calendar.
 */
export default function SaveWeek({ franchise, schedule, shown, onShow, onOpenCalendar, onOpenBracket, file, moveIndex }: {
  franchise: Franchise; schedule: Schedule; /** Day on screen */ shown: string; onShow: (day: string) => void; onOpenCalendar: (day?: string) => void; onOpenBracket: () => void;
  /** Real moves of the season, when your save follows them */ file: MovesFile | null; moveIndex: MoveIndex;
}) {
  const me = myTeam(franchise);
  const today = franchise.currentDate ?? OPENING_DAY;
  const logos = useLogos();
  const games = useMemo(() => (me ? schedule[me.abbr] ?? [] : []), [schedule, me]);
  const playoffs = useMemo(() => myPlayoffs(franchise, saveRows(franchise, games)), [franchise, games]);
  const byDay = useMemo(() => {
    const m = new Map<string, { game: Game; result: Score | null }>();
    for (const game of games) m.set(game.date, { game, result: savedResult(franchise, game) });
    for (const game of playoffs?.games ?? []) m.set(game.date, { game, result: playoffs!.results[gameKey(game)] ?? null });
    for (const { game } of playoffs?.upcoming ?? []) if (game && !m.has(game.date)) m.set(game.date, { game, result: null });
    return m;
  }, [franchise, games, playoffs]);
  // The playoff games still to come, on their proposed days
  const coming = useMemo(() => new Map((playoffs?.upcoming ?? []).map((g) => [g.date, g])), [playoffs]);
  const moveDays = useMemo(() => new Set((file?.moves ?? []).filter((m) => isKeyMove(m, moveIndex, me?.abbr)).map((m) => m.d)), [file, moveIndex, me?.abbr]);
  if (!me) return null;

  if (!franchise.currentDate) return (
    <div className="sc-intro">
      <div className="sc-eyebrow">{t('Temporada')} {seasonName(franchise.season)} · {t('División {d}', { d: t(me.division) })}</div>
      <b>{t('¿En qué día está tu partida?')}</b>
      <p>{t('En la primera temporada el juego sigue el calendario real. Pon el día de tu partida y te digo qué toca.')}</p>
      <button className="sc-pick" onClick={() => onOpenCalendar()}><Ic as={CalendarDays} />{t('Elegir el día')}</button>
    </div>
  );

  const monday = mondayOf(shown);
  const [start, end] = [`${franchise.season}-09-01`, `${franchise.season + 1}-07-31`];
  const arrow = (step: 7 | -7) => {
    const to = addDays(shown, step);
    const Icon = step < 0 ? ChevronLeft : ChevronRight;
    return <button className="wk-arrow" disabled={to < start || to > end} onClick={() => onShow(to)} aria-label={step < 0 ? t('Semana anterior') : t('Semana siguiente')}><Icon size={20} aria-hidden /></button>;
  };
  const cell = (d: string) => {
    const mine = byDay.get(d);
    const r = mine?.result;
    const rival = mine && teamByAbbr(franchise, mine.game.rival);
    const place = mine && (mine.game.away ? t('Fuera') : t('Casa'));
    const score = r && `${won(r) ? t('G') : t('P')} ${r[0]}-${r[1]}`;
    const next = coming.get(d);
    // A playoff game with its rival still to be known
    const open = !!next && !mine;
    const maybe = !!next && !next.sure;
    const c1 = isHex(rival?.color) ? rival.color : '#334155';
    const style = (mine || open) && ({ '--c1': c1, '--c2': rival?.color2, '--ink': inkOn(c1) } as CSSProperties);
    const moves = moveDays.has(d);
    const label = [d === today && t('Hoy'), longDate(d), mine && `${place}, ${rival ? nickname(rival) : mine.game.rival}`, score, open && `${t('Playoffs')}, ${t('Por decidir')}`, maybe && t('Si hace falta'), moves && t('Movimientos reales')].filter(Boolean).join(' · ');
    return (
      <button key={d} style={style || undefined} className={`wk-day ${mine || open ? 'game' : ''} ${maybe ? 'maybe' : ''} ${d === shown ? 'on' : ''} ${d === today ? 'today' : ''}`} aria-pressed={d === shown} aria-label={label} onClick={() => onShow(d)}>
        {/* The word only where it fits: on a phone, your day is the one with its number on white */}
        <small>{d === today && <span className="wk-word">{t('Hoy')}</span>}<span className="wk-letter">{dayLetter(d)}</span></small>
        <b>{Number(d.slice(8))}</b>
        {mine && (logos[mine.game.rival] ? <img className="wk-logo" src={logos[mine.game.rival]} alt="" draggable={false} /> : <span className="wk-abbr">{mine.game.rival}</span>)}
        {mine && <span className={`wk-note ${r ? (won(r) ? 'w' : 'l') : ''}`}>{score ?? place}</span>}
        {open && <span className="wk-abbr">?</span>}
        {moves && <i className="wk-moves" title={t('Movimientos reales')} />}
      </button>
    );
  };

  const dates = keyDates(franchise.season);
  const next = dates.find((k) => k.date >= today);
  const run = playoffs?.run;
  const onPath = !!run?.series && run.stage !== 'unknown' && today <= playoffsEnd(franchise.season);
  const left = next ? daysBetween(today, next.date) : 0;
  const name = next && keyText(next).label;
  const steps = onPath ? playoffSteps(franchise, run!) : null;
  const round = steps?.find((s) => s.current);
  return (
    <div className="wk">
      <div className="wk-line">
        <div className="wk-month">
          {arrow(-7)}
          <button className="wk-date" onClick={() => onOpenCalendar(shown)} aria-label={`${t('Calendario de la temporada')}: ${longDate(shown)}`}>{monthShort(shown)} <span className="wk-year">{shown.slice(0, 4)}</span><ChevronDown size={16} aria-hidden /></button>
          {arrow(7)}
        </div>
        {steps && round ? (
          <button className="wk-goal" onClick={onOpenBracket} aria-label={[round.label, round.rival, round.score, t('Cuadro')].filter(Boolean).join(' · ')}>
            <b className={`wk-series ${round.lost ? 'lost' : ''}`}>{round.score}</b>
            <span>{round.label}</span>
            <span className="wk-rounds">{steps.map((s) => <i key={s.label} className={s.reached ? 'on' : ''} />)}</span>
            <ChevronRight size={16} aria-hidden />
          </button>
        ) : next && (
          <button className="wk-goal" onClick={() => onOpenCalendar(next.date)} title={keyText(next).long} aria-label={`${t('Próxima fecha clave')}: ${left === 0 ? t('{name}: hoy', { name: name! }) : left === 1 ? t('{name} mañana', { name: name! }) : t('{name} en {n} días', { name: name!, n: left })}`}>
            <span>{name}</span>
            <b>{left === 0 ? t('Hoy') : `${left} d`}</b>
            <ChevronRight size={16} aria-hidden />
          </button>
        )}
      </div>
      <div className="wk-days">{Array.from({ length: 7 }, (_, i) => cell(addDays(monday, i)))}</div>
    </div>
  );
}
