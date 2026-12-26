import type { Franchise, LeagueKey, PlayoffGame, Rec, SavePlayoffs } from './types';
import type { LeagueTeam } from './league';
import { byPts, conferencePlaces, toRecord } from './realLeague';
import { addDays, keyDates, played, type Record3 } from './schedule';

/**
 * Playoff bracket (Liga → Playoffs) with the NHL format: the top three of each division and two wild
 * cards per conference, four rounds to the best of 7 and nobody reseeded. It comes from the standings
 * of your save and the results you note.
 *
 * Series keys: conference (E|W) + round (1-3) + place, and F for the Stanley Cup Final.
 */

export const LEAGUE_KEYS: LeagueKey[] = ['E', 'W'];
export const leagueName = (k: LeagueKey) => (k === 'E' ? 'Conferencia Este' : 'Conferencia Oeste');
export const leagueKey = (league?: string): LeagueKey => (league === 'Conferencia Este' ? 'E' : 'W');
/**
 * Teams of each conference in the playoffs, in this order: the best division winner with the second and
 * third of its division, the other winner with its second and third, and the wild cards (best first).
 */
export const SEEDS = 8;
/** What each seed is called: place in its division, or wild card. */
export const seedLabel = (n: number) => ['1', '2', '3', '1', '2', '3', 'WC1', 'WC2'][n - 1] ?? '';
/** Home ice in the first two rounds goes by place in the division; a wild card never has it. */
const seedRank = (n: number) => [1, 2, 3, 1, 2, 3, 4, 4][n - 1] ?? 9;

/** Wins needed: every round is to the best of 7. */
export const WINS = 4;
/** Who hosts each game: true = the team with home-ice advantage. */
export const HOME_PATTERN = [true, true, false, false, true, false, true];

/* Dates ---------------------------------------------------------------------- */

export const playoffsStart = (season: number) => keyDates(season).find((k) => k.label === 'Playoffs')!.date;
/** Last day a game of the Final can be on (about nine weeks). */
export const playoffsEnd = (season: number) => addDays(playoffsStart(season), 66);
/** Days from the start of the playoffs to the first game of each round (approximate). */
const ROUND_START = [0, 15, 31, 47];

/* Your save ------------------------------------------------------------------ */

const NOTHING: SavePlayoffs = {};
export const playoffsOf = (f: Franchise): SavePlayoffs => f.playoffs ?? NOTHING;

type Line = Record3 & { abbr: string };

/**
 * The eight seeds of a conference. Empty until every team of it has its record. Teams level on points and
 * games keep the order of the standings (the photo's, or the one you set).
 */
export function seedOrder(lines: Line[], teams: LeagueTeam[], k: LeagueKey): string[] {
  const league = teams.filter((x) => x.league === leagueName(k));
  if (lines.filter((r) => played(r) > 0 && league.some((x) => x.abbr === r.abbr)).length < league.length) return [];
  const { divisions, wild } = conferencePlaces(lines, teams, leagueName(k));
  return divisions.length === 2 ? [...divisions.flat(), ...wild] : [];
}

export const linesOf = (rows: Record<string, Rec> | undefined): Line[] =>
  Object.entries(rows ?? {}).map(([abbr, r]) => ({ abbr, ...toRecord(r) }));

/** Playoff games noted between two teams, in order and seen from `team`. */
export function gamesBetween(p: SavePlayoffs, team: string, rival: string): PlayoffGame[] {
  return (p.games ?? [])
    .filter((g) => (g.team === team && g.rival === rival) || (g.team === rival && g.rival === team))
    .map((g) => (g.team === team ? g : { date: g.date, team, rival, away: !g.away, goals: g.rivalGoals, rivalGoals: g.goals, ot: g.ot }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Wins of each side, up to the game that decides the series. */
export function playedScore(games: { goals: number; rivalGoals: number }[]): [number, number] {
  let w = 0, l = 0;
  for (const g of games) {
    if (w >= WINS || l >= WINS) break;
    if (g.goals > g.rivalGoals) w++; else l++;
  }
  return [w, l];
}

/** Day proposed for the next game of a series: every other day. */
export function nextGameDay(p: SavePlayoffs, season: number, team: string, rival: string, round: number, day?: string): string {
  const mine = (p.games ?? []).filter((g) => g.team === team || g.rival === team).map((g) => g.date).sort();
  const done = gamesBetween(p, team, rival);
  let next = addDays(playoffsStart(season), ROUND_START[round - 1]);
  if (done.length) next = addDays(done[done.length - 1].date, 2);
  else if (mine.length && mine[mine.length - 1] >= next) next = addDays(mine[mine.length - 1], 2);
  const end = playoffsEnd(season);
  if (day && day > next && day <= end) next = day;
  while (mine.includes(next) && next < end) next = addDays(next, 1);
  return next;
}

/* The bracket ---------------------------------------------------------------- */

export interface Series {
  key: string;
  league: LeagueKey | null;
  /** 1 to 4 (the Final). */
  round: number;
  /** Teams by abbreviation; undefined while they are not known. */
  a?: string;
  b?: string;
  /** Games won by each. */
  x: number;
  y: number;
  winner?: string;
}

export interface Bracket {
  /** Rounds 1 to 3 of each conference. */
  rounds: Record<LeagueKey, Series[][]>;
  final: Series;
  /** Seed of each team in its conference (1 to 8, see SEEDS). */
  seedOf: Record<string, number>;
}

/** Puts the bracket together round by round from the seeds and the score of each series. */
export function buildBracket(seeds: Record<LeagueKey, string[]>, scoreOf: (key: string, a: string, b: string) => [number, number] | undefined): Bracket {
  const seedOf: Record<string, number> = {};
  const make = (key: string, league: LeagueKey | null, round: number, a?: string, b?: string): Series => {
    const [x, y] = (a && b && scoreOf(key, a, b)) || [0, 0];
    return { key, league, round, a, b, x, y, winner: x >= WINS ? a : y >= WINS ? b : undefined };
  };
  const half = (k: LeagueKey) => {
    seeds[k].forEach((abbr, i) => { if (abbr) seedOf[abbr] = i + 1; });
    const s = (n: number) => seeds[k][n - 1] || undefined;
    const first = [make(`${k}10`, k, 1, s(1), s(8)), make(`${k}11`, k, 1, s(2), s(3)), make(`${k}12`, k, 1, s(4), s(7)), make(`${k}13`, k, 1, s(5), s(6))];
    const second = [make(`${k}20`, k, 2, first[0].winner, first[1].winner), make(`${k}21`, k, 2, first[2].winner, first[3].winner)];
    return [first, second, [make(`${k}30`, k, 3, second[0].winner, second[1].winner)]];
  };
  const rounds = { E: half('E'), W: half('W') };
  return { rounds, seedOf, final: make('F', null, 4, rounds.E[2][0].winner, rounds.W[2][0].winner) };
}

type Rows = Record<string, Rec> | undefined;
type Seeds = Record<LeagueKey, string[]>;

/** The seeds the standings give now; the noted ones where the standings do not have the whole conference. */
export function standingsSeeds(p: SavePlayoffs, rows: Rows, teams: LeagueTeam[]): Seeds {
  const of = (k: LeagueKey) => {
    const now = seedOrder(linesOf(rows), teams, k);
    const noted = p.seeds?.[k];
    return noted && now.length < noted.filter(Boolean).length ? noted : now;
  };
  return { E: of('E'), W: of('W') };
}

/** The seeds of your save: the ones you corrected by hand, else those of its standings. */
export function saveSeeds(p: SavePlayoffs, rows: Rows, teams: LeagueTeam[]): Seeds {
  const now = standingsSeeds(p, rows, teams);
  return p.auto || !p.seeds ? now : { E: p.seeds.E ?? now.E, W: p.seeds.W ?? now.W };
}

const sameSeeds = (a: string[], b: string[]) => Array.from({ length: SEEDS }, (_, i) => (a[i] ?? '') === (b[i] ?? '')).every(Boolean);

/** Conferences where the seeds you have are not the ones of the standings, and you have not said to keep them. */
export function seedsBehind(p: SavePlayoffs, rows: Rows, teams: LeagueTeam[]): LeagueKey[] {
  const mine = saveSeeds(p, rows, teams), now = standingsSeeds(p, rows, teams);
  return LEAGUE_KEYS.filter((k) => !sameSeeds(mine[k], now[k]) && !(p.seen?.[k] && sameSeeds(p.seen[k], now[k])));
}

/** Your save's bracket. A typed score counts while the same two teams meet there and your games do not go further. */
export function saveBracket(p: SavePlayoffs, seeds: Record<LeagueKey, string[]>): Bracket {
  return buildBracket(seeds, (key, a, b) => {
    const v = p.series?.[key];
    const typed: [number, number] | undefined = !v ? undefined : v.a === a && v.b === b ? [v.x, v.y] : v.a === b && v.b === a ? [v.y, v.x] : undefined;
    const played = playedScore(gamesBetween(p, a, b));
    return typed && typed[0] + typed[1] > played[0] + played[1] ? typed : played;
  });
}

export const allSeries = (b: Bracket) => [...b.rounds.E.flat(), ...b.rounds.W.flat(), b.final];

const pairIs = (s: { a?: string; b?: string }, x: string, y: string) => (s.a === x && s.b === y) || (s.a === y && s.b === x);

/** Your playoff games between teams that meet in this bracket: the others are kept, but do not count. */
export const countedGames = (b: Bracket, p: SavePlayoffs): PlayoffGame[] => {
  const list = allSeries(b);
  return (p.games ?? []).filter((g) => list.some((s) => pairIs(s, g.team, g.rival)));
};

/** Scores you noted, typed or game by game, for two teams that do not meet in this bracket. */
export function strayScores(b: Bracket, p: SavePlayoffs): { a: string; b: string; x: number; y: number }[] {
  const list = allSeries(b);
  const out = Object.entries(p.series ?? {}).filter(([key, v]) => !list.some((s) => s.key === key && pairIs(s, v.a, v.b))).map(([, v]) => v);
  const counted = countedGames(b, p);
  for (const g of p.games ?? []) {
    if (counted.includes(g) || out.some((v) => pairIs(v, g.team, g.rival))) continue;
    const games = gamesBetween(p, g.team, g.rival);
    const x = games.filter((r) => r.goals > r.rivalGoals).length;
    out.push({ a: g.team, b: g.rival, x, y: games.length - x });
  }
  return out;
}

/** The latest series with that team in it. */
export function seriesOfTeam(b: Bracket, team?: string): Series | undefined {
  if (!team) return undefined;
  return allSeries(b).filter((s) => s.a === team || s.b === team).sort((s, r) => r.round - s.round)[0];
}

/** The team with home-ice advantage: the higher place in the first two rounds, then the better record (undefined when not known). */
export function homeIce(s: Series, b: Bracket, rows: Record<string, Rec> | undefined): string | undefined {
  if (!s.a || !s.b) return undefined;
  if (s.round < 3) {
    const [x, y] = [seedRank(b.seedOf[s.a]), seedRank(b.seedOf[s.b])];
    if (x !== y) return x < y ? s.a : s.b;
  }
  const [ra, rb] = [rows?.[s.a], rows?.[s.b]];
  if (!ra || !rb) return undefined;
  // Level: in the conference the order of the standings says it; in the Final, the wins.
  const abbrs = Object.keys(rows ?? {});
  const order = byPts(toRecord(ra), toRecord(rb)) || (s.league ? abbrs.indexOf(s.a) - abbrs.indexOf(s.b) : rb[0] - ra[0]);
  return order === 0 ? undefined : order < 0 ? s.a : s.b;
}

/**
 * What to save when the whole bracket is read from a photo. The conferences whose seeds are already the ones
 * of your bracket go on following the standings; others are kept as corrected by hand. A score only counts
 * for your own series when your games of Game Day do not say it already.
 */
export function withPhoto(p: SavePlayoffs, rows: Rows, teams: LeagueTeam[], read: Seeds, scores: NonNullable<SavePlayoffs['series']>, me?: string): SavePlayoffs {
  const mine = saveSeeds(p, rows, teams);
  const seeds = { E: [...mine.E], W: [...mine.W] };
  for (const k of LEAGUE_KEYS) seeds[k] = Array.from({ length: SEEDS }, (_, i) => read[k][i] || mine[k][i] || '');
  const corrected = LEAGUE_KEYS.some((k) => !sameSeeds(seeds[k], mine[k]));
  const series = { ...p.series };
  for (const [key, v] of Object.entries(scores)) {
    const old = series[key];
    // Another pairing now: that score was of a series that is not played.
    if (old && !pairIs(old, v.a, v.b)) delete series[key];
    if (v.x + v.y === 0) continue;
    if (me === v.a || me === v.b) {
      const [x, y] = playedScore(gamesBetween(p, v.a, v.b));
      if (x + y >= v.x + v.y) continue;
    }
    series[key] = v;
  }
  return { ...p, seeds, ...(corrected ? { auto: false, seen: standingsSeeds(p, rows, teams) } : { auto: p.seeds ? p.auto : true }), series };
}
