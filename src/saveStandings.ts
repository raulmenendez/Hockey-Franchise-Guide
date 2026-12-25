import type { Franchise, Rec, Score } from './types';
import { myTeam } from './league';
import { gameKey, played, points, pointsPct, realResult, record, type Game, type Record3 } from './schedule';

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
  if (!me) return snap.rows;
  const rows: Rows = Object.fromEntries(Object.entries(snap.rows).map(([k, v]) => [k, [v[0], v[1], v[2] ?? 0] as Rec]));
  const add = (rival: string, r: Score | undefined, by: 1 | -1) => {
    if (!r || r[0] === r[1]) return;
    const bump = (abbr: string, i: 0 | 1 | 2) => { if (rows[abbr]) rows[abbr][i] = Math.max(0, rows[abbr][i] + by); };
    bump(me.abbr, slot(r));
    bump(rival, slot(flip(r)));
  };
  const counted = snap.counted;
  if (counted) {
    if (counted.team !== me.abbr) return rows;
    // The rows say exactly which results they hold: undo those that changed and add the new ones.
    for (const g of myGames) {
      const was = counted.results[gameKey(g)];
      const is = f.results?.[gameKey(g)];
      if (was && is && slot(was) === slot(is) && !was[2] === !is[2]) continue;
      add(g.rival, was, -1);
      add(g.rival, is, 1);
    }
    return rows;
  }
  // Which of your games the photo already holds: the games in your row are how many you had played
  // (a photo taken after that day's game already counts it). Without your row, go by its day.
  const mine = snap.rows[me.abbr];
  const held = mine ? mine[0] + mine[1] + (mine[2] ?? 0) : null;
  myGames.forEach((g, i) => {
    if (held !== null ? i < held : snap.date && g.date < snap.date) return;
    add(g.rival, f.results?.[gameKey(g)], 1);
  });
  return rows;
}

/** Replaces your league's records with these rows, as they stand now (they already count every result you noted). */
export function withRows(f: Franchise, rows: Rows): Franchise {
  if (!Object.keys(rows).length) return { ...f, saveStandings: undefined };
  const me = myTeam(f);
  return { ...f, saveStandings: { date: f.currentDate ?? '', rows, ...(me ? { counted: { team: me.abbr, results: { ...(f.results ?? {}) } } } : {}) } };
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
