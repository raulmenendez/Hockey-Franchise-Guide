import { useEffect, useMemo, useState } from 'react';
import { myTeam } from './league';
import { LIVE_RESULTS_EVENT, refreshLiveResults } from './liveResults';
import { GAMES, SEASON, addDays, keyDates, loadSchedule, type Game, type Schedule } from './schedule';
import type { Franchise } from './types';

/**
 * Your games from the second season of the save on. The first one plays the real schedule; the later ones
 * are made up by the game, so you upload them (photos of its calendar) or add them by hand. They are kept
 * in `franchise.schedule`, by team and day: «DET» at home, «@DET» away.
 */

/** The rival of a game and whether it is away. */
export interface Matchup { rival: string; away: boolean }
const write = (g: Matchup) => (g.away ? '@' : '') + g.rival;
const read = (s: string): Matchup => ({ rival: s.replace('@', ''), away: s.startsWith('@') });

/** From this season on the calendar is the one of your save. */
export const ownCalendar = (f: Franchise) => f.season > SEASON;

/** The games you have uploaded for this season; only yours, because the calendar of the game shows no others. */
export function scheduleOf(f: Franchise): Schedule {
  const me = myTeam(f)?.abbr;
  const days = Object.entries((me && f.schedule?.[me]) || {}).sort(([a], [b]) => a.localeCompare(b));
  if (!me || !days.length) return {};
  return { [me]: days.map(([date, s]): Game => ({ date, ...read(s), goals: null, rivalGoals: null })) };
}

/** The schedule of the season being played: the real one in the first, yours in the later ones. Null while it loads. */
export function useSchedule(f: Franchise): Schedule | null {
  const own = ownCalendar(f);
  const [real, setReal] = useState<Schedule | null>(null);
  useEffect(() => {
    if (own) return;
    let on = true;
    const load = () => { loadSchedule().then((s) => on && setReal(s)); };
    load();
    // Real results newer than the app arrive on their own, now and when it comes back to the foreground.
    window.addEventListener(LIVE_RESULTS_EVENT, load);
    const check = () => { if (document.visibilityState === 'visible') void refreshLiveResults(); };
    check();
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, 30 * 60 * 1000);
    return () => {
      on = false;
      window.removeEventListener(LIVE_RESULTS_EVENT, load);
      document.removeEventListener('visibilitychange', check);
      clearInterval(timer);
    };
  }, [own]);
  const mine = useMemo(() => scheduleOf(f), [f.schedule, f.myTeamId, f.teams]); // eslint-disable-line react-hooks/exhaustive-deps
  return own ? mine : real;
}

/** All the games of the season are there. */
export const isWhole = (games: Game[]) => games.length >= GAMES;

/** Adds, changes or removes (null) games of your calendar. What you noted for a day goes with its game. */
export function putGames(f: Franchise, changes: Record<string, Matchup | null>): Franchise {
  const me = myTeam(f)?.abbr;
  if (!me) return f;
  const days = { ...f.schedule?.[me] };
  const results = { ...f.results }, stats = { ...f.gameStats };
  for (const [date, now] of Object.entries(changes)) {
    const was = days[date] && read(days[date]);
    if (now) days[date] = write(now); else delete days[date];
    if (!was || was.rival === now?.rival) continue;
    for (const kept of [results, stats] as Record<string, unknown>[]) {
      const old = `${date}-${was.rival}`;
      if (now && old in kept) kept[`${date}-${now.rival}`] = kept[old];
      delete kept[old];
    }
  }
  return { ...f, schedule: { ...f.schedule, [me]: days }, results, gameStats: stats };
}

/** Is this day in the regular season? Its dates are approximate after the first one, so a week around it is a maybe (null). */
export function inSeason(season: number, date: string): boolean | null {
  const at = (label: string) => keyDates(season).find((k) => k.label === label)!.date;
  if (date >= at('Inicio') && date <= at('Fin')) return true;
  return date >= addDays(at('Inicio'), -7) && date <= addDays(at('Fin'), 7) ? null : false;
}

/** Months of the regular season («2027-10») with how many of your games each one has. */
export function monthsOf(season: number, games: Game[]): { month: string; games: number }[] {
  return [10, 11, 12, 1, 2, 3, 4].map((m) => {
    const month = `${m >= 9 ? season : season + 1}-${String(m).padStart(2, '0')}`;
    return { month, games: games.filter((g) => g.date.startsWith(month)).length };
  });
}
