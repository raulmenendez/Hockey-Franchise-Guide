import { CalendarDays, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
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
import { PlayoffPath } from './PlayoffRun';
import TeamBadge from './TeamBadge';

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** Monday of that day's week. */
export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7));
export const dayLetter = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'en' ? 'en-US' : 'es-ES', { weekday: 'narrow' });

/**
 * The one date of the home screen: the week of the day shown, with your games and their results. Picking a day only shows
 * it, here and in your league; the save moves with its own button (Agenda) or from the calendar.
 */
export default function SaveWeek({ franchise, schedule, shown, onShow, onOpenCalendar, file, moveIndex }: {
  franchise: Franchise; schedule: Schedule; /** Day on screen */ shown: string; onShow: (day: string) => void; onOpenCalendar: (day?: string) => void;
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
    return m;
  }, [franchise, games, playoffs]);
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
    return <button className="sc-arrow" disabled={to < start || to > end} onClick={() => onShow(to)} aria-label={step < 0 ? t('Semana anterior') : t('Semana siguiente')}>{step < 0 ? '‹' : '›'}</button>;
  };
  const cell = (d: string) => {
    const mine = byDay.get(d);
    const r = mine?.result;
    const rival = mine && teamByAbbr(franchise, mine.game.rival);
    const place = mine && (mine.game.away ? t('Fuera') : t('Casa'));
    const score = r && `${won(r) ? t('G') : t('P')} ${r[0]}-${r[1]}`;
    const moves = moveDays.has(d);
    const label = [d === today && t('Hoy'), longDate(d), mine && `${place}, ${rival ? nickname(rival) : mine.game.rival}`, score, moves && t('Movimientos reales')].filter(Boolean).join(' · ');
    return (
      <button key={d} className={`wk-day ${d === shown ? 'on' : ''} ${d === today ? 'today' : ''}`} aria-pressed={d === shown} aria-label={label} onClick={() => onShow(d)}>
        <small>{d === today ? t('Hoy') : dayLetter(d)}</small>
        <b>{Number(d.slice(8))}</b>
        {mine && <span className={`wk-rival ${logos[mine.game.rival] ? 'logo' : ''}`}><TeamBadge team={rival} size="sm" /></span>}
        {mine && <span className="wk-note">{score ?? place}</span>}
        {moves && <i className="wk-moves" title={t('Movimientos reales')} />}
      </button>
    );
  };

  const dates = keyDates(franchise.season);
  const next = dates.find((k) => k.date >= today);
  const run = playoffs?.run;
  const onPath = !!run?.series && run.stage !== 'unknown' && today <= playoffsEnd(franchise.season);
  const from = next && dates[dates.indexOf(next) - 1];
  const left = next ? daysBetween(today, next.date) : 0;
  const name = next && keyText(next).label;
  return (
    <div className="wk">
      <div className="wk-top">
        <div className="wk-month">
          {arrow(-7)}
          <button className="sc-date" onClick={() => onOpenCalendar(shown)} aria-label={`${t('Calendario de la temporada')}: ${longDate(shown)}`}><span className="sc-big">{monthShort(shown)} {shown.slice(0, 4)} <i aria-hidden>▾</i></span></button>
          {arrow(7)}
        </div>
        <div className="wk-days">{Array.from({ length: 7 }, (_, i) => cell(addDays(monday, i)))}</div>
      </div>
      {onPath ? <PlayoffPath franchise={franchise} run={run!} /> : next && (
        <button className="wk-key" onClick={() => onOpenCalendar(next.date)} title={keyText(next).long}>
          <span>{t('Próxima fecha clave')}</span>
          <span className="wk-bar" aria-hidden><i style={{ width: `${from ? Math.round((100 * daysBetween(from.date, today)) / daysBetween(from.date, next.date)) : 0}%` }} /></span>
          <b>{left === 0 ? t('{name}: hoy', { name: name! }) : left === 1 ? t('{name} mañana', { name: name! }) : t('{name} en {n} días', { name: name!, n: left })}<ChevronRight size={15} aria-hidden /></b>
        </button>
      )}
    </div>
  );
}
