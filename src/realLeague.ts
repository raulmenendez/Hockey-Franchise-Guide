import type { Franchise, Rec } from './types';
import { teamsOf, type LeagueTeam } from './league';
import { played, points, pointsPct, realResult, record, won, type Record3, type Schedule } from './schedule';

/** One team's line in the real league up to a day: like the basketball app's real standings. */
export interface RealLine extends Record3 {
  abbr: string;
  pts: number;
  /** Wins in regulation: the first tiebreaker */
  rw: number;
  gf: number; // goals scored
  ga: number; // goals against
  last10: Record3;
  streak: string; // "W3" / "L2"; any defeat counts as L
  home: Record3;
  away: Record3;
}

/** Results in a row at the end of a list, "W3" / "L2" ('' with none). */
export function streakText(results: Parameters<typeof won>[0][]): string {
  let n = 0;
  const last = results[results.length - 1];
  if (!last) return '';
  for (let i = results.length - 1; i >= 0 && won(results[i]) === won(last); i--) n++;
  return `${won(last) ? 'W' : 'L'}${n}`;
}

/** Real lines of every team with the games played before `before` (the day your save is on). */
export function realLines(s: Schedule, before: string): RealLine[] {
  return Object.entries(s).map(([abbr, games]) => {
    const done = games.filter((g) => g.date < before && realResult(g));
    const rec = record(done, realResult);
    const results = done.map((g) => realResult(g)!);
    return {
      abbr, ...rec, pts: points(rec), rw: results.filter((r) => won(r) && !r[2]).length,
      gf: results.reduce((n, r) => n + r[0], 0), ga: results.reduce((n, r) => n + r[1], 0),
      last10: record(done.slice(-10), realResult), streak: streakText(results),
      home: record(done.filter((g) => !g.away), realResult), away: record(done.filter((g) => g.away), realResult),
    };
  });
}

/**
 * Order of the standings: points, then fewer games played, then wins in regulation and wins. In your save the
 * wins in regulation are not known: 0 there, and level teams keep the order of its rows (see src/saveStandings.ts).
 */
export const byPts = <T extends Record3 & { rw?: number }>(a: T, b: T) =>
  points(b) - points(a) || played(a) - played(b) || (a.rw === undefined || b.rw === undefined ? 0 : b.rw - a.rw || b.w - a.w);

/** Seeds of a conference, best first inside each group (see src/playoffs.ts for the bracket they make). */
export interface Places { /** The first three of each division, best division first */ divisions: string[][]; wild: string[] }

/** Playoff places of a conference: the top three of each of its two divisions and the two best of the rest (wild cards). */
export function conferencePlaces(lines: (Record3 & { abbr: string; rw?: number })[], teams: LeagueTeam[], league: string): Places {
  const inLeague = teams.filter((x) => x.league === league);
  const rows = lines.filter((r) => played(r) > 0 && inLeague.some((x) => x.abbr === r.abbr)).sort(byPts);
  const divisionOf = (abbr: string) => inLeague.find((x) => x.abbr === abbr)?.division;
  const divisions = [...new Set(rows.map((r) => divisionOf(r.abbr)))].map((d) => rows.filter((r) => divisionOf(r.abbr) === d).slice(0, 3).map((r) => r.abbr));
  return { divisions, wild: rows.filter((r) => !divisions.some((d) => d.includes(r.abbr))).slice(0, 2).map((r) => r.abbr) };
}

/** abbr → 'div' (top three of its division) | 'wc' (wild card). */
export function playoffPlaces(lines: (Record3 & { abbr: string; rw?: number })[], teams: LeagueTeam[], league: string): Record<string, 'div' | 'wc'> {
  const { divisions, wild } = conferencePlaces(lines, teams, league);
  return Object.fromEntries([...divisions.flat().map((x) => [x, 'div'] as const), ...wild.map((x) => [x, 'wc'] as const)]);
}

/** The app's own power ranking: goal difference per game plus the form of the last 10 games. */
export function realPower(lines: RealLine[]) {
  return lines
    .map((r) => {
      const g = played(r);
      const diff = g ? (r.gf - r.ga) / g : 0;
      const l10 = played(r.last10) ? pointsPct(r.last10) - 0.5 : 0;
      return { ...r, diff, score: diff + l10 };
    })
    .sort((a, b) => b.score - a.score);
}

/** A team in the power ranking of your save: its record, when read or typed, and the average overall of its regulars. */
export interface PowerLine { abbr: string; wl?: Rec; ovr?: number }

/** How many games its roster counts for next to a team's record: about a third of a season. */
const ROSTER_GAMES = 28;
/** Share of the points that each point of average overall above the league is worth (the app's own estimate). */
const PCT_PER_OVR = 0.03;

/**
 * Power ranking of your save. Its standings have no goals, so it starts from how each roster compares
 * with the league's average and moves to the record as games are played. Best first; teams with neither are left out.
 */
export function savePower(abbrs: string[], rows: Record<string, Rec> | undefined, ovrs: Record<string, number>): PowerLine[] {
  const list = abbrs.map((abbr): PowerLine => ({ abbr, wl: rows?.[abbr], ovr: ovrs[abbr] })).filter((x) => x.wl || x.ovr);
  const rated = list.filter((x) => x.ovr);
  const mean = rated.reduce((n, x) => n + x.ovr!, 0) / (rated.length || 1);
  const score = ({ wl = [0, 0, 0], ovr }: PowerLine) => {
    const r = toRecord(wl);
    return ((pointsPct(r) - 0.5) * played(r) + ROSTER_GAMES * PCT_PER_OVR * (ovr ? ovr - mean : 0)) / (played(r) + ROSTER_GAMES);
  };
  return list.sort((a, b) => score(b) - score(a) || a.abbr.localeCompare(b.abbr));
}

export const toRecord = ([w, l, otl]: Rec): Record3 => ({ w, l, otl });

/** Place of each team in a ranking (1 = best). */
export const placesOf = (ranked: { abbr: string }[]): Record<string, number> => Object.fromEntries(ranked.map((r, i) => [r.abbr, i + 1]));

/** Real games of one day, each once (home team's view). */
export interface RealGame { date: string; away: string; home: string; awayGoals: number; homeGoals: number; ot?: 'OT' | 'SO' }
export function gamesOn(s: Schedule, day: string): RealGame[] {
  const out: RealGame[] = [];
  for (const [abbr, games] of Object.entries(s))
    for (const g of games)
      if (g.date === day && !g.away && realResult(g)) out.push({ date: day, away: g.rival, home: abbr, awayGoals: g.rivalGoals!, homeGoals: g.goals!, ot: g.ot });
  return out;
}
export interface Fixture { date: string; away: string; home: string }
/** Every game of a day, each once; `played`: it has a real result. */
export function fixturesOn(s: Schedule, day: string): (Fixture & { played: boolean })[] {
  return Object.entries(s)
    .flatMap(([abbr, games]) => games.filter((g) => g.date === day && !g.away).map((g) => ({ date: day, away: g.rival, home: abbr, played: !!realResult(g) })))
    .sort((a, b) => a.home.localeCompare(b.home));
}
/** Days with games, played or not, in order. */
export const gameDays = (s: Schedule) => [...new Set(Object.values(s).flatMap((games) => games.map((g) => g.date)))].sort();
/** Days with real results, in order. */
export function resultDays(s: Schedule) {
  const days = new Set<string>();
  for (const games of Object.values(s)) for (const g of games) if (realResult(g)) days.add(g.date);
  return [...days].sort();
}

export const leaguesOf = (f: Franchise) => [...new Set(teamsOf(f).map((x) => x.league))];
