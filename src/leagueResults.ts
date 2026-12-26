/** Results of the other teams in your save, read from Box Scores. */
import type { BoxGame } from './nhlScreens';
import type { Fixture } from './realLeague';
import { OPENING_DAY, addDays, type Schedule } from './schedule';
import type { Franchise, Score } from './types';

/** Key of a game of the league: its day, the visitor and the home team. */
export const leagueKey = (g: Fixture) => `${g.date}-${g.away}-${g.home}`;

/** The visitor's goals first; the third value, as in yours, is 1 past regulation. */
export const leagueResult = (f: Franchise, g: Fixture): Score | undefined => f.leagueResults?.[leagueKey(g)];

/** Who a team plays on a day in the calendar of the save. */
export const opponentIn = (s: Schedule) => (day: string, abbr: string) => {
  const g = s[abbr]?.find((x) => x.date === day);
  return g && { abbr: g.rival, home: g.away };
};

/** Results of the league noted for a season, by day. */
export function leagueGames(f: Franchise): Fixture[] {
  return Object.keys(f.leagueResults ?? {}).map((k) => ({ date: k.slice(0, 10), away: k.slice(11).split('-')[0], home: k.slice(11).split('-')[1] }));
}

/**
 * The last day a photo can be about: a month past the day it says or the one of your save, which may lag behind.
 * Undefined when neither says anything yet.
 */
export function lastLikelyDay(f: Franchise, read?: string): string | undefined {
  const at = [read ?? '', f.currentDate ?? ''].sort()[1];
  return at > OPENING_DAY ? addDays(at, 30) : undefined;
}

/** A result to review: goals as typed, '' when they were not read. */
export interface LeagueRow extends Fixture { goals: [string, string]; ot: boolean; include: boolean; /** Not read clearly, not a game of that day in the calendar, or of a day too far ahead */ check: boolean }
export function leagueRow(g: BoxGame, s: Schedule, last?: string): LeagueRow {
  const rival = opponentIn(s)(g.date, g.away);
  // From the second season on the calendar only has your games.
  const known = !(s[g.away] || s[g.home]) || (rival?.abbr === g.home && rival.home);
  const check = !g.sure || !known || (!!last && g.date > last);
  return { date: g.date, away: g.away, home: g.home, goals: [String(g.goals?.[0] ?? ''), String(g.goals?.[1] ?? '')], ot: g.ot, include: !check, check };
}
/** The result of a row, unless it is not one: a goal missing, or a draw. */
export function scoreOf(r: LeagueRow): Score | undefined {
  if (!r.goals.every((x) => /^\d{1,2}$/.test(x))) return undefined;
  const [a, b] = r.goals.map(Number);
  return a === b ? undefined : r.ot && Math.abs(a - b) === 1 ? [a, b, 1] : [a, b];
}
