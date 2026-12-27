import type { Franchise, Rec, Score } from './types';
import { myTeam, teamsOf, type LeagueTeam } from './league';
import { byPts } from './realLeague';
import { isWhole, ownCalendar } from './mySchedule';
import { addDays, gameKey, played, points, pointsPct, realResult, record, type Game, type Record3 } from './schedule';

type Rows = Record<string, Rec>;

/** Where a result goes in the record of the team it is seen from: 0 = win, 1 = loss, 2 = loss after regulation. */
const slot = (r: Score): 0 | 1 | 2 => (r[0] > r[1] ? 0 : r[2] ? 2 : 1);
const flip = (r: Score): Score => [r[1], r[0], r[2]];

/**
 * Your league's records: the last standings read from a photo or typed, plus the results you noted since
 * (each of your games counts for you and for the rival). Undefined while there are no standings.
 */
export function saveRows(f: Franchise, myGames: Game[]): Rows | undefined {
  const snap = f.saveStandings;
  if (!snap || !Object.keys(snap.rows).length) return undefined;
  const me = myTeam(f);
  const before = snap.sorted ? snap.rows : undefined;
  if (!me) return inOrder(snap.rows, before);
  const rows: Rows = Object.fromEntries(Object.entries(snap.rows).map(([k, v]) => [k, [v[0], v[1], v[2] ?? 0] as Rec]));
  const add = (rival: string, r: Score | undefined, by: 1 | -1) => {
    if (!r || r[0] === r[1]) return;
    const bump = (abbr: string, i: 0 | 1 | 2) => { if (rows[abbr]) rows[abbr][i] = Math.max(0, rows[abbr][i] + by); };
    bump(me.abbr, slot(r));
    bump(rival, slot(flip(r)));
  };
  const counted = snap.counted;
  if (counted) {
    if (counted.team !== me.abbr) return inOrder(rows, before);
    // The rows say exactly which results they hold: undo those that changed and add the new ones.
    for (const g of myGames) {
      const was = counted.results[gameKey(g)];
      const is = f.results?.[gameKey(g)];
      if (was && is && slot(was) === slot(is) && !was[2] === !is[2]) continue;
      add(g.rival, was, -1);
      add(g.rival, is, 1);
    }
    return inOrder(rows, before);
  }
  // Which of your games the photo already holds: the games in your row are how many you had played
  // (a photo taken after that day's game already counts it). Without your row, go by its day.
  // With games missing in your calendar there is no counting them: by its day too.
  const mine = !ownCalendar(f) || isWhole(myGames) ? snap.rows[me.abbr] : undefined;
  const held = mine ? mine[0] + mine[1] + (mine[2] ?? 0) : null;
  myGames.forEach((g, i) => {
    if (held !== null ? i < held : snap.date && g.date < snap.date) return;
    add(g.rival, f.results?.[gameKey(g)], 1);
  });
  return inOrder(rows, before);
}

/* The order of level teams ----------------------------------------------------- */

const lineOf = (rows: Rows, abbr: string) => ({ abbr, w: rows[abbr][0], l: rows[abbr][1], otl: rows[abbr][2] ?? 0 });
/** Order of the standings between two teams: 0 when they are level on points and games. */
const compare = (rows: Rows, a: string, b: string) => byPts(lineOf(rows, a), lineOf(rows, b));

/**
 * The rows in the order of the table. The game breaks ties with wins in regulation, which the app does
 * not know: teams that were already level in `before` keep their order (the photo's, or the one you set)
 * and the ones that draw level now go by wins.
 */
function inOrder(rows: Rows, before?: Rows): Rows {
  const order = Object.keys(rows).sort((a, b) => compare(rows, a, b));
  const out: string[] = [];
  for (let i = 0; i < order.length;) {
    let end = i + 1;
    while (end < order.length && compare(rows, order[i], order[end]) === 0) end++;
    const level = order.slice(i, end);
    i = end;
    const together = level.map((x) => level.filter((y) => before?.[x] && before[y] && compare(before, x, y) === 0));
    const kept = together.reduce((best, x) => (x.length > best.length ? x : best), [] as string[]);
    for (const x of level.filter((y) => !kept.includes(y))) {
      const at = kept.findIndex((y) => rows[y][0] < rows[x][0]);
      kept.splice(at < 0 ? kept.length : at, 0, x);
    }
    out.push(...kept);
  }
  return Object.fromEntries(out.map((x) => [x, rows[x]]));
}

const tableOf = (rows: Rows, teams: LeagueTeam[], league: string) =>
  Object.keys(rows).filter((abbr) => teams.some((x) => x.abbr === abbr && x.league === league)).sort((a, b) => compare(rows, a, b));

/** Teams of the same conference level with this one on points and games, itself included, in the order of the table. */
export function tiedWith(rows: Rows, teams: LeagueTeam[], abbr: string): { abbrs: string[]; first: number } {
  const league = teams.find((x) => x.abbr === abbr)?.league;
  if (!league || !rows[abbr]) return { abbrs: [], first: 0 };
  const table = tableOf(rows, teams, league);
  const level = table.filter((x) => compare(rows, x, abbr) === 0);
  return { abbrs: level, first: table.indexOf(level[0]) + 1 };
}

/**
 * Joins the lists read from several photos (each from top to bottom) into as few as possible: two photos
 * of the same table share teams, or one starts where the other ends. A list is cut where a team is better
 * than the one above it, because another table starts there (a photo by divisions).
 */
function joinLists(lists: string[][], rows: Rows): string[][] {
  const last = (run: string[]) => run[run.length - 1];
  const runs: string[][] = [];
  for (const list of lists) {
    let run: string[] = [];
    for (const abbr of list) {
      if (run.length && compare(rows, abbr, last(run)) < 0) { runs.push(run); run = []; }
      run.push(abbr);
    }
    if (run.length) runs.push(run);
  }
  runs.sort((a, b) => compare(rows, a[0], b[0]) || compare(rows, last(a), last(b)));
  const out: string[][] = [];
  for (const run of runs) {
    const into = out.find((o) => run.some((x) => o.includes(x)) || compare(rows, last(o), run[0]) <= 0);
    if (!into) { out.push([...run]); continue; }
    // Each new team goes right after the one above it in its photo (or before the first one they share).
    let i = into.indexOf(run.find((x) => into.includes(x)) ?? '');
    if (i < 0) i = into.length;
    for (const x of run) {
      const known = into.indexOf(x);
      if (known < 0) into.splice(i++, 0, x); else i = known + 1;
    }
  }
  return out;
}

/**
 * The rows in the order of the table, with the level teams as in these lists (each from top to bottom: a
 * photo of the table, or the order you set). Teams in no list go as in `before`, the rows until now.
 */
export function placed(rows: Rows, teams: LeagueTeam[], lists: string[][] = [], before?: Rows): Rows {
  const sorted = inOrder(rows, before);
  const out: Rows = {};
  for (const league of new Set(teams.map((x) => x.league))) {
    const order = tableOf(sorted, teams, league);
    for (const list of joinLists(lists.map((l) => l.filter((x) => order.includes(x))), rows)) {
      // Within each group of level teams, those in the list take the places they had among them, in its order.
      const groups: string[][] = [];
      for (const x of list) {
        const group = groups.find((g) => compare(rows, g[0], x) === 0);
        if (group) group.push(x); else groups.push([x]);
      }
      for (const group of groups) {
        const spots = group.map((x) => order.indexOf(x)).sort((a, b) => a - b);
        group.forEach((x, i) => { order[spots[i]] = x; });
      }
    }
    for (const x of order) out[x] = rows[x];
  }
  return { ...out, ...rows };
}

/** Days between two standings to compare them. */
const WEEK = 5;
type Snapshot = { date: string; rows: Rows };
const weekOld = (list: Snapshot[], date: string) => list.filter((x) => x.date <= addDays(date, -WEEK)).pop();

/** The standings of the season before new ones, of this day, take their place: the ones there were join the older ones. */
export function olderStandings(f: Franchise, date: string): Snapshot[] | undefined {
  const snap = f.saveStandings;
  // Read twice on the same day, only the last ones count.
  const list = [...(snap?.before ?? []), ...(snap?.date ? [{ date: snap.date, rows: snap.rows }] : [])].filter((x) => x.date !== date);
  const byDay = new Map(list.map((x) => [x.date, x]));
  return byDay.size ? [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)) : undefined;
}

/** Your standings of about a week before the last ones, if you had noted them. */
export function weekBefore(f: Franchise): Snapshot | undefined {
  const { date, before } = f.saveStandings ?? {};
  return date && before ? weekOld(before, date) : undefined;
}

/** Replaces your league's records with these rows, as they stand now (they already count every result you noted). `lists` and `before`: order of the level teams, see `placed`. */
export function withRows(f: Franchise, rows: Rows, lists: string[][] = [], before?: Rows): Franchise {
  if (!Object.keys(rows).length) return { ...f, saveStandings: undefined };
  const me = myTeam(f);
  return { ...f, saveStandings: { date: f.currentDate ?? '', rows: placed(rows, teamsOf(f), lists, before), sorted: true, before: olderStandings(f, f.currentDate ?? ''), ...(me ? { counted: { team: me.abbr, results: { ...(f.results ?? {}) } } } : {}) } };
}

export interface RealCompare {
  /** Real record after the same number of games (or all real games played, if fewer). */
  real: Record3;
  /** Real life has fewer games than your save: the ± is scaled to your games. */
  partial: boolean;
  /** Your points above (+) or below (−) the real team's. */
  diff: number;
}

/** A team of your league next to the same team in real life, after the same number of games. */
export function compareWithReal([w, l, otl]: Rec, realGames: Game[] | undefined): RealCompare | null {
  const mine = { w, l, otl };
  const n = played(mine);
  const done = (realGames ?? []).filter(realResult).slice(0, n);
  if (!done.length) return null;
  const real = record(done, realResult);
  const partial = done.length < n;
  return { real, partial, diff: points(mine) - (partial ? Math.round(pointsPct(real) * 2 * n) : points(real)) };
}
