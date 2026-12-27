/** Your season as it was after any number of games: its results, its record and the standings you had read by then. */
import { ownCalendar, isWhole } from './mySchedule';
import { myTeam, teamsOf, type LeagueTeam } from './league';
import { snapshots } from './progress';
import { byPts, conferencePlaces, toRecord } from './realLeague';
import { MIN_GAMES } from './headline';
import { OPENING_DAY, addDays, gameKey, lostInOt, played, points, won, type Game, type Record3, type Schedule } from './schedule';
import type { Franchise, Rec, Score } from './types';

type Rows = Record<string, Rec>;
export interface Table { date: string; rows: Rows }
export interface SeasonView {
  f: Franchise;
  me: LeagueTeam;
  teams: LeagueTeam[];
  /** Your games of the season, oldest first */
  games: Game[];
  resultOf: (g: Game) => Score | null;
  /** Games behind you: played, or before today with no result noted */
  done: number;
  /** The place of a game in the list is its number in the season */
  whole: boolean;
  /** Every standings you have read, oldest first; the last ones count the results you noted since */
  tables: Table[];
}

/** `rows`: your standings today (see saveRows). */
export function seasonView(f: Franchise, s: Schedule, rows: Rows | undefined): SeasonView | undefined {
  const me = myTeam(f);
  if (!me) return undefined;
  const games = s[me.abbr] ?? [];
  const resultOf = (g: Game) => { const r = f.results?.[gameKey(g)]; return r && r[0] !== r[1] ? r : null; };
  const day = f.currentDate ?? OPENING_DAY;
  let done = 0;
  games.forEach((g, i) => { if (g.date < day || resultOf(g)) done = i + 1; });
  const tables: Table[] = snapshots(f, '9999').map((x) => ({ date: x.date, rows: x.rows }));
  if (rows && f.saveStandings) {
    const noted = games.filter(resultOf).pop()?.date ?? '';
    const last = tables[tables.length - 1];
    // Old standings with only your results on top would compare you with teams that have not played since.
    if (last && noted > last.date && noted > addDays(last.date, FRESH)) tables.push({ date: noted, rows: { [me.abbr]: rows[me.abbr] } });
    else if (last && rows[me.abbr] && last.rows[me.abbr]?.join() !== rows[me.abbr].join()) tables.push({ date: noted > last.date ? noted : last.date, rows });
  }
  return { f, me, teams: teamsOf(f), games, resultOf, done, whole: !ownCalendar(f) || isWhole(games), tables: tables.filter((x) => x.rows[me.abbr]) };
}

/** Days after which standings no longer say how things are. */
const FRESH = 10;

/** The standings read when you had played at most `n` games. */
export const tablesAt = (v: SeasonView, n: number): Table[] =>
  v.tables.filter((x) => (v.whole ? played(toRecord(x.rows[v.me.abbr])) <= n : n >= v.done || x.date <= (v.games[n]?.date ?? '9999')));

export interface Standing {
  date: string;
  inside: boolean;
  /** Inside: points over the first team left out. Outside: points to the last place */
  gap: number;
  /** Place in the conference, by points */
  rank: number;
  /** First of its division */
  leader: boolean;
}

/** Your place in some standings, once the whole conference is there and has played enough. */
export function standingIn(v: SeasonView, { date, rows }: Table): Standing | undefined {
  const own = v.teams.filter((x) => x.league === v.me.league);
  if (!own.every((x) => rows[x.abbr] && played(toRecord(rows[x.abbr])) >= MIN_GAMES)) return undefined;
  const list = Object.entries(rows).filter(([abbr]) => own.some((x) => x.abbr === abbr)).map(([abbr, r]) => ({ abbr, ...toRecord(r) })).sort(byPts);
  const { divisions, wild } = conferencePlaces(list, v.teams, v.me.league);
  const places = [...divisions.flat(), ...wild];
  const inside = places.includes(v.me.abbr);
  const mine = points(list.find((r) => r.abbr === v.me.abbr)!);
  const others = list.filter((r) => (inside ? !places.includes(r.abbr) : wild.includes(r.abbr))).map(points);
  const gap = inside ? mine - Math.max(...others, 0) : Math.min(...others) - mine;
  return { date, inside, gap: Math.max(0, gap), rank: list.findIndex((r) => r.abbr === v.me.abbr) + 1, leader: divisions.some((d) => d[0] === v.me.abbr) };
}

/** Your place after `n` games, if you read the standings around then. */
export function standingAt(v: SeasonView, n: number): Standing | undefined {
  const last = tablesAt(v, n).pop();
  const game = v.games[n - 1];
  return last && game && last.date >= addDays(game.date, -FRESH) ? standingIn(v, last) : undefined;
}

export function addResult(r: Record3, x: Score): Record3 {
  return won(x) ? { ...r, w: r.w + 1 } : lostInOt(x) ? { ...r, otl: r.otl + 1 } : { ...r, l: r.l + 1 };
}

/** Your record after `n` games: from your results when they are all there, and if not from the last standings read by then. */
export function recordAt(v: SeasonView, n: number): Record3 {
  const list = v.games.slice(0, n).map(v.resultOf);
  const zero: Record3 = { w: 0, l: 0, otl: 0 };
  if (list.every(Boolean) && v.whole) return list.reduce<Record3>((r, x) => addResult(r, x!), zero);
  const table = tablesAt(v, n).pop();
  if (!table) return list.reduce<Record3>((r, x) => (x ? addResult(r, x) : r), zero);
  const base = toRecord(table.rows[v.me.abbr]);
  return v.whole ? list.slice(played(base)).reduce<Record3>((r, x) => (x ? addResult(r, x) : r), base) : base;
}

/** The results in a row up to the game number `n`, oldest first: they stop at a game with no result noted. */
export function lastResults(v: SeasonView, n: number): { game: Game; result: Score; i: number }[] {
  const out: { game: Game; result: Score; i: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const result = v.resultOf(v.games[i]);
    if (!result) break;
    out.unshift({ game: v.games[i], result, i });
  }
  return out;
}
