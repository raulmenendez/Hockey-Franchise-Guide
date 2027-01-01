import { useMemo, useState } from 'react';
import type { Franchise, Rec, Score } from '../types';
import { scoreText } from '../gameday';
import { myTeam, nickname, teamByAbbr } from '../league';
import { leagueGames, leagueKey, leagueResult } from '../leagueResults';
import { fixturesOn, gameDays, gamesOn, realLines, resultDays, type Fixture, type RealGame } from '../realLeague';
import { OPENING_DAY, addDays, gameKey, longDate, monthName, wlo, type Record3, type Schedule } from '../schedule';
import { useTableTeam } from '../tableTeam';
import { t } from '../i18n';
import { highlightsUrl } from './RealGamePage';
import { dayLetter, mondayOf } from './SaveWeek';
import { ResultTile, ResultsDay, ResultsGrid, ResultsWeek } from './ResultsArt';
import SyncPhotos from './SyncPhotos';

/** Liga → Resultados: one day at a time, the games played and, further on, those still to play. */

type Rows = Record<string, Rec>;

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * The whole week of the day shown, Monday to Sunday, with arrows to the weeks before and after. Days
 * with no games cannot be picked and days still to play are lighter.
 */
function WeekStrip({ days, day, onPick, isPlayed, count }: {
  /** Days with games, oldest first */ days: string[]; day: string; onPick: (day: string) => void; isPlayed: (day: string) => boolean;
  /** How many games a day has */ count: (day: string) => number;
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
  return (
    <ResultsWeek month={`${monthName(Number(day.slice(5, 7)))} ${day.slice(0, 4)}`} day={day} onPick={onPick} prev={target(-1)} next={target(1)}
      labels={{ prev: t('Semana anterior'), next: t('Semana siguiente') }}
      days={week.map((d) => {
        const n = count(d);
        return { id: d, letter: dayLetter(d), number: Number(d.slice(8)), label: longDate(d), note: n ? (n === 1 ? t('1 part.') : t('{n} part.', { n })) : undefined, off: !n, todo: !isPlayed(d) };
      })} />
  );
}

const nameOf = (f: Franchise, abbr: string) => { const tm = teamByAbbr(f, abbr); return tm ? nickname(tm) : abbr; };

/**
 * Real games of a day, played or still to play, as in the basketball app: every real result there is, also those after
 * the day of your save. It opens on the last ones before that day or, with results you have not seen, on the newest.
 */
export function RealResults({ franchise, schedule, fresh, lastDay, records, startDay, onOpen }: {
  franchise: Franchise; schedule: Schedule; /** There are results you have not seen */ fresh: boolean; /** Last day with results before the one of your save */ lastDay: string | null; records: Rows;
  /** Day to come back to after looking at one of its games */ startDay?: string; onOpen: (g: RealGame) => void;
}) {
  const me = myTeam(franchise)?.abbr;
  const team = useTableTeam(franchise);
  const days = useMemo(() => gameDays(schedule), [schedule]);
  const playedDays = useMemo(() => resultDays(schedule), [schedule]);
  const home = lastDay ?? days[0];
  const latest = playedDays[playedDays.length - 1];
  const [day, setDay] = useState(startDay ?? (fresh && latest ? latest : home));
  // A new day in your save shows its last results.
  const [base, setBase] = useState(home);
  if (base !== home) { setBase(home); setDay(home); }
  // Record of each team after that day's games.
  const dayLines = useMemo(() => (day ? Object.fromEntries(realLines(schedule, addDays(day, 1)).map((l) => [l.abbr, l as Record3])) : {}), [schedule, day]);
  if (!day) return <p className="muted">{t('No hay partidos.')}</p>;
  const isMine = (g: Fixture) => g.away === me || g.home === me;
  const mineFirst = <T extends Fixture>(list: T[]) => list.sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const results = mineFirst(gamesOn(schedule, day));
  const pending = mineFirst(fixturesOn(schedule, day).filter((g) => !g.played));
  const n = results.length + pending.length;
  return (
    <>
      <WeekStrip days={days} day={day} onPick={setDay} isPlayed={(d) => playedDays.includes(d)} count={(d) => fixturesOn(schedule, d).length} />
      <ResultsDay title={longDate(day)} note={`${n === 1 ? t('1 partido') : t('{n} partidos', { n })}${results.length ? '' : ` · ${t('por jugar')}`}`}
        back={day !== home ? { label: lastDay && day < home ? t('Últimos resultados') : t('Volver a tu día'), go: () => setDay(home) } : undefined} />
      <ResultsGrid>
        {results.map((g) => <ResultCard key={leagueKey(g)} franchise={franchise} g={g} mine={isMine(g)} lines={dayLines} onOpen={() => onOpen(g)} />)}
        {pending.map((g) => <ResultTile key={leagueKey(g)} away={{ team: team(g.away), record: records[g.away]?.join('-') }} home={{ team: team(g.home), record: records[g.home]?.join('-') }} me={me} />)}
      </ResultsGrid>
    </>
  );
}

/** Both teams facing each other, with the score between them and an arrow to the winner. */
function ResultCard({ franchise, g, mine, lines, onOpen }: {
  franchise: Franchise; g: RealGame; mine: boolean; lines: Record<string, Record3>; onOpen: () => void;
}) {
  const me = myTeam(franchise);
  const team = useTableTeam(franchise);
  // Your result of the same game, when you noted it.
  let noted: Score | null = null;
  let realWon = false;
  if (mine && me) {
    const key = gameKey({ date: g.date, rival: g.away === me.abbr ? g.home : g.away, away: g.away === me.abbr, goals: null, rivalGoals: null });
    noted = franchise.results?.[key] ?? null;
    realWon = g.away === me.abbr ? g.awayGoals > g.homeGoals : g.homeGoals > g.awayGoals;
  }
  const same = !!noted && (noted[0] > noted[1]) === realWon;
  return (
    <ResultTile me={me?.abbr} status={g.ot === 'SO' ? t('Penaltis') : g.ot ? t('Prórroga') : t('Final')}
      away={{ team: team(g.away), record: lines[g.away] && wlo(lines[g.away]), score: g.awayGoals }}
      home={{ team: team(g.home), record: lines[g.home] && wlo(lines[g.home]), score: g.homeGoals }}
      note={noted ? { same, text: `${t('En tu partida: {r}', { r: scoreText(noted) })} · ${same ? t('igual que en la realidad') : t('distinto a la realidad')}` } : undefined}
      video={{ href: highlightsUrl(nameOf(franchise, g.away), nameOf(franchise, g.home), g.date), label: t('Resumen'), hint: t('abre una búsqueda de vídeos de Google') }}
      open={{ go: onOpen, label: t('Ver partido') }} />
  );
}

/**
 * The rest of the league on one day of your save, played or to play: the scores come from Box Scores photos. Your game
 * has its own card (Agenda).
 */
export function LeagueDay({ franchise, schedule, day, records, onChange, whenEmpty = null, photo = true }: {
  /** Button to read the photo; off where the page already has it */ photo?: boolean;
  /** Shown when nobody else plays */ whenEmpty?: React.ReactNode; franchise: Franchise; schedule: Schedule; /** Day on screen */ day: string; /** Record of each team in your save */ records?: Rows; onChange: (f: Franchise) => void;
}) {
  const me = myTeam(franchise)?.abbr;
  const team = useTableTeam(franchise);
  const today = franchise.currentDate ?? OPENING_DAY;
  const hasCalendar = !!me && !!schedule[me]?.length;
  const read = leagueGames(franchise).filter((g) => g.date === day);
  const fixtures: Fixture[] = fixturesOn(schedule, day);
  const games = [...fixtures, ...read.filter((g) => !fixtures.some((x) => leagueKey(x) === leagueKey(g)))].filter((g) => !hasCalendar || (g.away !== me && g.home !== me));
  if (!games.length) return whenEmpty;
  // Results of a day your save has not reached: most likely a photo whose day was misread.
  const removeDay = () => {
    if (!window.confirm(t('¿Quitar los resultados leídos de este día?'))) return;
    onChange({ ...franchise, leagueResults: Object.fromEntries(Object.entries(franchise.leagueResults ?? {}).filter(([k]) => !k.startsWith(day))) });
  };
  const unread = day <= today && games.some((g) => !leagueResult(franchise, g));
  return (
    <section className="ld" aria-label={t('La liga ese día')}>
      <div className="ld-head"><h2>{day === today ? t('La liga hoy') : t('La liga ese día')}</h2><small>{games.length === 1 ? t('1 partido') : t('{n} partidos', { n: games.length })}</small></div>
      <ResultsGrid compact>
        {games.map((g) => {
          const r = leagueResult(franchise, g);
          const side = (abbr: string, score?: number) => ({ team: team(abbr), score, record: records?.[abbr]?.join('-') });
          return <ResultTile key={leagueKey(g)} away={side(g.away, r?.[0])} home={side(g.home, r?.[1])} me={me} tag={r?.[2] ? { text: t('Prór.'), title: t('Prórroga o penaltis') } : undefined} />;
        })}
      </ResultsGrid>
      {day > today && read.length > 0 && (
        <p className="st-note">{t('Tu partida aún no ha llegado a este día. Si la fecha se leyó mal en una foto, puedes quitar sus resultados.')} <button className="st-link" onClick={removeDay}>{t('Quitar resultados')}</button></p>
      )}
      {unread && (
        <div className="ld-photo">
          <p className="st-note">{t('Los marcadores de los demás equipos salen de una foto a Box Scores (Entire League).')}</p>
          {photo && <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} compact />}
        </div>
      )}
    </section>
  );
}
