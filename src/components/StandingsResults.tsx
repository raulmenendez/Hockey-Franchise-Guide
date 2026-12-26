import { ChevronLeft, ChevronRight, Pencil, Play, PlayCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Franchise, Rec, Score } from '../types';
import { savedResult, scoreText } from '../gameday';
import { myTeam, nickname, teamByAbbr } from '../league';
import { leagueGames, leagueKey, leagueResult } from '../leagueResults';
import { fixturesOn, gameDays, gamesOn, realLines, type Fixture, type RealGame } from '../realLeague';
import { addDays, gameKey, longDate, monthName, realResult, wlo, type Game, type Record3, type Schedule } from '../schedule';
import { getLang, t } from '../i18n';
import { Ic } from './Icon';
import { highlightsUrl } from './RealGamePage';
import ScoreSheet from './ScoreSheet';
import TeamBadge from './TeamBadge';

/** Liga → Resultados: one day at a time, the games played and, further on, those still to play. */

type Rows = Record<string, Rec>;

/** Monday of that day's week. */
const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7));
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * The whole week of the day shown, Monday to Sunday, with arrows to the weeks before and after. Days
 * with no games cannot be picked and days still to play are lighter.
 */
function WeekStrip({ days, day, onPick, isPlayed }: {
  /** Days with games, oldest first */ days: string[]; day: string; onPick: (day: string) => void; isPlayed: (day: string) => boolean;
}) {
  const monday = mondayOf(day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  // The next week with games (it may skip one, as in the All-Star break), on the day nearest to the same weekday.
  const target = (step: 1 | -1) => {
    const near = step > 0 ? days.find((d) => d > week[6]) : days.filter((d) => d < monday).pop();
    if (!near) return undefined;
    const start = mondayOf(near), at = week.indexOf(day);
    const off = (d: string) => Math.abs(daysBetween(start, d) - at);
    return days.filter((d) => mondayOf(d) === start).sort((x, y) => off(x) - off(y))[0];
  };
  const arrow = (step: 1 | -1) => {
    const to = target(step);
    return <button className="arrow" disabled={!to} onClick={() => to && onPick(to)} aria-label={step < 0 ? t('Semana anterior') : t('Semana siguiente')}>{step < 0 ? <ChevronLeft size={20} aria-hidden /> : <ChevronRight size={20} aria-hidden />}</button>;
  };
  return (
    <div className="st-week">
      <div className="st-month">{arrow(-1)}<b>{monthName(Number(day.slice(5, 7)))} {day.slice(0, 4)}</b>{arrow(1)}</div>
      <div className="st-seven">
        {week.map((d) => (
          <button key={d} className={`${d === day ? 'on' : ''} ${isPlayed(d) ? '' : 'todo'}`} disabled={!days.includes(d)} aria-pressed={d === day} aria-label={longDate(d)} onClick={() => onPick(d)}>
            <small>{new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'en' ? 'en-US' : 'es-ES', { weekday: 'narrow' })}</small><b>{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The day shown, what it has and the way back to where you came in. */
function DayHeading({ day, note, back }: { day: string; note: string; back?: { label: string; go: () => void } }) {
  return (
    <div className="st-dayhead">
      <div><b>{longDate(day)}</b><small>{note}</small></div>
      {back && <button className="st-link" onClick={back.go}>{back.label}</button>}
    </div>
  );
}

const nameOf = (f: Franchise, abbr: string) => { const tm = teamByAbbr(f, abbr); return tm ? nickname(tm) : abbr; };

/**
 * A game with both teams side by side and their record. Your save's own game adds the score around the
 * «@» (away and home) and a line below.
 */
function FixtureCard({ franchise, g, mine, records, score, children }: { franchise: Franchise; g: Fixture; mine?: boolean; records?: Rows; score?: [away: number, home: number]; children?: React.ReactNode }) {
  const side = (abbr: string, i: 0 | 1) => (
    <span className={`fx-side ${i ? 'right' : ''} ${score ? (score[i] > score[1 - i] ? 'won' : 'lost') : ''}`}>
      <TeamBadge team={teamByAbbr(franchise, abbr)} size="sm" />
      <span><b>{nameOf(franchise, abbr)}</b><small>{records?.[abbr] ? records[abbr].join('-') : ''}</small></span>
    </span>
  );
  const goals = (i: 0 | 1) => score && <b className={score[i] > score[1 - i] ? 'won' : ''}>{score[i]}</b>;
  return (
    <div className={`rc ${mine ? 'mine' : ''}`}>
      <div className="fx">{side(g.away, 0)}<span className="fx-at">{goals(0)}@{goals(1)}</span>{side(g.home, 1)}</div>
      {children}
    </div>
  );
}

/** Real games of a day: the results up to the day of your save and, from then on, the games still to play. */
export function RealResults({ franchise, schedule, today, lastDay, records, startDay, onOpen }: {
  franchise: Franchise; schedule: Schedule; /** Day your save is on */ today: string; /** Last day with results before it */ lastDay: string | null; records: Rows;
  /** Day to come back to after looking at one of its games */ startDay?: string; onOpen: (g: RealGame) => void;
}) {
  const me = myTeam(franchise)?.abbr;
  const days = useMemo(() => gameDays(schedule), [schedule]);
  const home = lastDay ?? days[0];
  const [day, setDay] = useState(startDay ?? home);
  // A new day in your save shows its last results.
  const [base, setBase] = useState(home);
  if (base !== home) { setBase(home); setDay(home); }
  // Record of each team after that day's games.
  const dayLines = useMemo(() => (day ? Object.fromEntries(realLines(schedule, addDays(day, 1)).map((l) => [l.abbr, l as Record3])) : {}), [schedule, day]);
  if (!day) return <p className="muted">{t('No hay partidos.')}</p>;
  const isMine = (g: Fixture) => g.away === me || g.home === me;
  const mineFirst = <T extends Fixture>(list: T[]) => list.sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const past = day < today;
  const results = past ? mineFirst(gamesOn(schedule, day)) : [];
  const pending = mineFirst(fixturesOn(schedule, day).filter((g) => !past || !g.played));
  const n = results.length + pending.length;
  return (
    <>
      <WeekStrip days={days} day={day} onPick={setDay} isPlayed={(d) => d < today} />
      <DayHeading day={day} note={`${n === 1 ? t('1 partido') : t('{n} partidos', { n })}${past ? '' : ` · ${t('por jugar')}`}`}
        back={day !== home ? { label: lastDay ? t('Últimos resultados') : t('Volver a tu día'), go: () => setDay(home) } : undefined} />
      <div className="st-results">
        {results.map((g) => <ResultCard key={leagueKey(g)} franchise={franchise} g={g} mine={isMine(g)} lines={dayLines} onOpen={() => onOpen(g)} />)}
        {pending.map((g) => <FixtureCard key={leagueKey(g)} franchise={franchise} g={g} mine={isMine(g)} records={records} />)}
      </div>
    </>
  );
}

/** Both teams facing each other, with the score between them and an arrow to the winner. */
function ResultCard({ franchise, g, mine, lines, onOpen }: {
  franchise: Franchise; g: RealGame; mine: boolean; lines: Record<string, Record3>; onOpen: () => void;
}) {
  const me = myTeam(franchise);
  // Your result of the same game, when you noted it.
  let noted: Score | null = null;
  let realWon = false;
  if (mine && me) {
    const key = gameKey({ date: g.date, rival: g.away === me.abbr ? g.home : g.away, away: g.away === me.abbr, goals: null, rivalGoals: null });
    noted = franchise.results?.[key] ?? null;
    realWon = g.away === me.abbr ? g.awayGoals > g.homeGoals : g.homeGoals > g.awayGoals;
  }
  const awayWon = g.awayGoals > g.homeGoals;
  const team = (abbr: string) => (
    <span className="rc-team"><TeamBadge team={teamByAbbr(franchise, abbr)} /><b>{nameOf(franchise, abbr)}</b>{lines[abbr] && <small>{wlo(lines[abbr])}</small>}</span>
  );
  const [away, home] = [nameOf(franchise, g.away), nameOf(franchise, g.home)];
  return (
    <div className={`rc open ${mine ? 'mine' : ''}`}>
      <div className="rc-score">
        {team(g.away)}
        <b className={awayWon ? 'won' : ''}>{g.awayGoals}</b>
        <span className="rc-end">
          {awayWon && <Play size={10} className="back" aria-hidden />}
          {g.ot ? <abbr title={g.ot === 'SO' ? t('Decidido en la tanda de penaltis') : t('Decidido en la prórroga')}>{g.ot === 'SO' ? t('Pen.') : t('Prór.')}</abbr> : <span>{t('Final')}</span>}
          {!awayWon && <Play size={10} aria-hidden />}
        </span>
        <b className={awayWon ? '' : 'won'}>{g.homeGoals}</b>
        {team(g.home)}
      </div>
      {noted && (
        <p className={`rc-mine ${(noted[0] > noted[1]) === realWon ? 'same' : ''}`}>
          {t('En tu partida: {r}', { r: scoreText(noted) })}
          {' · '}{(noted[0] > noted[1]) === realWon ? t('igual que en la realidad') : t('distinto a la realidad')}
        </p>
      )}
      <div className="rc-links">
        <a className="rc-hl" href={highlightsUrl(away, home, g.date)} target="_blank" rel="noopener noreferrer"><PlayCircle size={15} aria-hidden />{t('Resumen')}<span className="sr-only"> ({t('abre una búsqueda de vídeos de Google')})</span></a>
        {/* The whole card opens the game; the video stays on top. */}
        <button onClick={onOpen}>{t('Ver partido')}<span className="sr-only">: {away} - {home}</span><ChevronRight size={15} aria-hidden /></button>
      </div>
    </div>
  );
}

/** The games of your save by day, played or to play: yours and, once read from Box Scores, the results of the others. */
export function MyResults({ franchise, schedule, today, records, onChange }: {
  franchise: Franchise; schedule: Schedule; today: string; /** Record of each team in your save */ records?: Rows; onChange: (f: Franchise) => void;
}) {
  const me = myTeam(franchise)?.abbr;
  const games = useMemo(() => (me ? schedule[me] ?? [] : []), [schedule, me]);
  const read = useMemo(() => leagueGames(franchise), [franchise.leagueResults]); // eslint-disable-line react-hooks/exhaustive-deps
  const readDays = useMemo(() => new Set(read.map((g) => g.date)), [read]);
  // Your days, those you have read and the day of your save, when the others play and you do not.
  const days = useMemo(() => [...new Set([...[...games, ...read].map((g) => g.date), ...(fixturesOn(schedule, today).length ? [today] : [])])].sort(), [games, read, schedule, today]);
  // Where your save is: its day or the last one with games before it. Results read with a later day do not move it;
  // only without a schedule, from the second season on, the last day read stands in when there is none before.
  const home = useMemo(() => days.filter((d) => d <= today).pop() ?? (games.length ? days[0] : days[days.length - 1]), [days, games, today]);
  const [day, setDay] = useState(home);
  useEffect(() => setDay(home), [home]);
  const [scoring, setScoring] = useState<Game | null>(null);
  // Results of a day your save has not reached: most likely a photo whose day was misread.
  const removeDay = () => {
    if (!window.confirm(t('¿Quitar los resultados leídos de este día?'))) return;
    onChange({ ...franchise, leagueResults: Object.fromEntries(Object.entries(franchise.leagueResults ?? {}).filter(([k]) => !k.startsWith(day))) });
  };
  if (!me) return <p className="muted">{t('Elige tu equipo para ver aquí sus partidos.')}</p>;
  if (!day) return <p className="muted">{t('No hay partidos.')}</p>;
  const own = games.filter((g) => g.date === day);
  const fixtures: Fixture[] = fixturesOn(schedule, day);
  const others = [...fixtures, ...read.filter((g) => g.date === day && !fixtures.some((x) => leagueKey(x) === leagueKey(g)))]
    .filter((g) => !games.length || (g.away !== me && g.home !== me));
  const played = (d: string) => readDays.has(d) || games.some((g) => g.date === d && savedResult(franchise, g));
  const n = own.length + others.length;
  const unread = others.some((g) => !leagueResult(franchise, g));
  return (
    <>
      <WeekStrip days={days} day={day} onPick={setDay} isPlayed={played} />
      <DayHeading day={day} note={others.length > 0 ? (n === 1 ? t('1 partido') : t('{n} partidos', { n })) : `${own.length === 1 ? t('Tu partido') : t('Tus {n} partidos', { n: own.length })}${played(day) ? '' : ` · ${t('por jugar')}`}`}
        back={day !== home ? { label: t('Volver a tu día'), go: () => setDay(home) } : undefined} />
      <div className="st-results">
        {own.map((g) => <MyGame key={gameKey(g)} franchise={franchise} g={g} me={me} past={day < today} records={records} onScore={() => setScoring(g)} />)}
        {others.map((g) => {
          const r = leagueResult(franchise, g);
          return (
            <FixtureCard key={leagueKey(g)} franchise={franchise} g={g} mine={g.away === me || g.home === me} records={records} score={r && [r[0], r[1]]}>
              {r?.[2] ? <p className="fx-ot">{t('Decidido en la prórroga o en los penaltis')}</p> : null}
            </FixtureCard>
          );
        })}
      </div>
      {day > today && readDays.has(day) && (
        <p className="st-note">{t('Tu partida aún no ha llegado a este día. Si la fecha se leyó mal en una foto, puedes quitar sus resultados.')} <button className="st-link" onClick={removeDay}>{t('Quitar resultados')}</button></p>
      )}
      {unread && <p className="st-note">{t('Para ver los marcadores de los demás equipos, haz una foto a Box Scores (Entire League) y léela aquí con «Leer foto».')}</p>}
      {scoring && <ScoreSheet franchise={franchise} games={games} game={scoring} onChange={onChange} onClose={() => setScoring(null)} />}
    </>
  );
}

function MyGame({ franchise, g, me, past, records, onScore }: { franchise: Franchise; g: Game; me: string; past: boolean; records?: Rows; onScore: () => void }) {
  const saved = savedResult(franchise, g);
  // The real score shows once the game is behind you, or you have noted yours.
  const real = past || saved ? realResult(g) : null;
  return (
    <FixtureCard franchise={franchise} g={{ away: g.away ? me : g.rival, home: g.away ? g.rival : me, date: g.date }} mine records={records}
      score={saved ? (g.away ? [saved[0], saved[1]] : [saved[1], saved[0]]) : undefined}>
      <div className="rc-foot">
        <span>{real && <>{t('En la realidad')}: {scoreText(real)}</>}</span>
        <button onClick={onScore}><Ic as={Pencil} />{saved ? t('Editar') : t('Apuntar resultado')}</button>
      </div>
    </FixtureCard>
  );
}
