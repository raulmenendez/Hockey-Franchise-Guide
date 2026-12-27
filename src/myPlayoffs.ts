import type { Franchise, LeagueKey, PlayoffGame, Score } from './types';
import { myTeam, teamsOf } from './league';
import { HOME_PATTERN, SEEDS, WINS, allSeries, gamesBetween, homeIce, leagueKey, nextGameDay, playoffsEnd, playoffsOf, playoffsStart, saveBracket, saveSeeds, seriesOfTeam, type Bracket, type Series } from './playoffs';
import { OPENING_DAY, addDays, gameKey, type Game } from './schedule';
import { t } from './i18n';

/** A game of your playoffs: which one of its series it is and how the series was before it, yours first. */
export interface PlayoffSpot {
  series: Series; n: number; before: [number, number];
  /** A later game than the next one: nobody knows how the series will be, or whether it will be played (maybe). */
  ahead?: 'sure' | 'maybe';
}

/** A game still to come of your current series: a proposed day, not noted yet. */
export interface UpcomingGame {
  n: number;
  date: string;
  /** Not until the rival is known. */
  game?: Game;
  /** It is played whatever happens in the ones before; otherwise only if the series gets there. */
  sure: boolean;
}

/** One of your series, seen from your side. */
export interface SeriesView {
  series: Series;
  rival: string;
  /** Games won, yours first. */
  score: [number, number];
  /** The games you noted, in order. */
  played: PlayoffGame[];
  /** Whether you are at home in each game (undefined when it is not known). */
  home: (boolean | undefined)[];
  /** The game to play now: which one it is and its proposed day. */
  next?: { n: number; game: Game };
  /** The games still to come, `next` included. */
  upcoming: UpcomingGame[];
}

/** Where your team is in its playoffs. */
export interface PlayoffRun {
  /** unknown: the standings do not say who plays whom yet · missed: out of the playoffs · waiting: for your next rival · out: eliminated. */
  stage: 'unknown' | 'missed' | 'playing' | 'waiting' | 'out' | 'champion';
  conf: LeagueKey;
  /** Your series by round (index 0 = first round), up to the current one. */
  path: (Series | undefined)[];
  /** The current series, or the last one you played. */
  series?: Series;
  /** That series from your side, once it has a rival. */
  view?: SeriesView;
  /** Series still going on whose winner will be your next rival (or lead to it). */
  feeders: Series[];
}

/** Your team's playoffs as games, for Game Day: the ones you noted in the bracket and the next one. */
export interface MyPlayoffs {
  games: Game[];
  spots: Record<string, PlayoffSpot>;
  results: Record<string, Score>;
  /** Your next game, while your series is on. */
  next?: Game;
  /** The games still to come of your current series, `next` included; also while you wait for your rival. */
  upcoming: UpcomingGame[];
  /** W-L of a team in these playoffs, every round added up. */
  recordOf: (abbr: string) => [number, number];
  bracket: Bracket;
  run: PlayoffRun;
  viewOf: (s: Series) => SeriesView;
}

type Rows = Parameters<typeof saveSeeds>[1];

/** W-L of a team in this bracket, every round added up. */
export function playoffRecord(b: Bracket, abbr: string): [number, number] {
  const total: [number, number] = [0, 0];
  for (const s of allSeries(b)) {
    if (s.a !== abbr && s.b !== abbr) continue;
    const mine = s.a === abbr;
    total[0] += mine ? s.x : s.y;
    total[1] += mine ? s.y : s.x;
  }
  return total;
}

/** Series going on that decide the teams of this one. */
export function feedersOf(s: Series, b: Bracket): Series[] {
  if (s.round === 1) return [];
  const from = s.round === 4 ? [b.rounds.E[2][0], b.rounds.W[2][0]] : [0, 1].map((k) => b.rounds[s.league!][s.round - 2][Number(s.key.slice(2)) * 2 + k]);
  return from.flatMap((f) => (f.winner ? [] : f.a && f.b ? [f] : feedersOf(f, b)));
}

/** The series the winner of this one goes to. */
export const seriesAfter = (s: Series, b: Bracket): Series | undefined =>
  (s.round === 4 ? undefined : s.round === 3 ? b.final : b.rounds[s.league!][s.round][Number(s.key.slice(2)) >> 1]);

/** The games left of a series from its next one on: every other day. */
function gamesToCome(s: Series, first: string, home: (boolean | undefined)[], rival: string | undefined, season: number): UpcomingGame[] {
  const list: UpcomingGame[] = [];
  let date = first;
  for (let i = s.x + s.y; i < home.length && (!list.length || date <= playoffsEnd(season)); i++) {
    list.push({ n: i + 1, date, game: rival ? { date, rival, away: home[i] === false, goals: null, rivalGoals: null } : undefined, sure: i < WINS + Math.min(s.x, s.y) });
    date = addDays(date, 2);
  }
  return list;
}

function runOf(me: string, conf: LeagueKey, seeds: string[], b: Bracket, viewOf: (s: Series) => SeriesView): PlayoffRun {
  const base = { conf, path: [], feeders: [] };
  const s = seriesOfTeam(b, me);
  if (!s) return { ...base, stage: seeds.filter(Boolean).length < SEEDS ? 'unknown' : 'missed' };
  const path = [1, 2, 3, 4].map((round) => allSeries(b).find((x) => x.round === round && (x.a === me || x.b === me)));
  if (!s.a || !s.b) return { ...base, path, series: s, stage: s.round === 1 ? 'unknown' : 'waiting', feeders: feedersOf(s, b) };
  const shared = { ...base, path, series: s, view: viewOf(s) };
  if (s.winner) return { ...shared, stage: s.winner === me ? 'champion' : 'out' };
  const after = seriesAfter(s, b);
  return { ...shared, stage: 'playing', feeders: after ? feedersOf(after, b).filter((f) => f.key !== s.key) : [] };
}

/** Null until the playoffs begin in your save. */
export function myPlayoffs(f: Franchise, rows: Rows): MyPlayoffs | null {
  const me = myTeam(f)?.abbr;
  const day = f.currentDate ?? OPENING_DAY;
  if (!me || day < playoffsStart(f.season)) return null;
  const saved = playoffsOf(f);
  const seeds = saveSeeds(saved, rows, teamsOf(f));
  const bracket = saveBracket(saved, seeds);
  const viewOf = (s: Series): SeriesView => {
    const rival = s.a === me ? s.b! : s.a!;
    const score: [number, number] = s.a === me ? [s.x, s.y] : [s.y, s.x];
    // Up to the game that decides it.
    let wins = 0, losses = 0;
    const played = gamesBetween(saved, me, rival).filter((g) => wins < WINS && losses < WINS && (g.goals > g.rivalGoals ? ++wins : ++losses));
    const host = homeIce(s, bracket, rows);
    const home = HOME_PATTERN.map((x, i) => (played[i] ? !played[i].away : host === undefined ? undefined : x === (host === me)));
    const upcoming = s.winner ? [] : gamesToCome(s, nextGameDay(saved, f.season, me, rival, s.round, f.currentDate), home, rival, f.season);
    const first = upcoming[0];
    return { series: s, rival, score, played, home, next: first?.game && { n: first.n, game: first.game }, upcoming };
  };
  const conf = leagueKey(myTeam(f)?.league);
  const run = runOf(me, conf, seeds[conf], bracket, viewOf);
  const out: MyPlayoffs = { games: [], spots: {}, results: {}, upcoming: run.view?.upcoming ?? [], recordOf: (abbr) => playoffRecord(bracket, abbr), bracket, run, viewOf };
  const add = (game: Game, spot: PlayoffSpot) => { out.games.push(game); out.spots[gameKey(game)] = spot; };
  // The days of the next round, before its rival is known
  if (run.stage === 'waiting') out.upcoming = gamesToCome(run.series!, nextGameDay(saved, f.season, me, '', run.series!.round, f.currentDate), HOME_PATTERN.map(() => undefined), undefined, f.season);
  for (const s of run.path) {
    if (!s?.a || !s.b) continue;
    const { rival, score, played, next } = viewOf(s);
    const before: [number, number] = [0, 0];
    for (const g of played) {
      const game: Game = { date: g.date, rival, away: g.away, goals: null, rivalGoals: null };
      add(game, { series: s, n: before[0] + before[1] + 1, before: [...before] });
      out.results[gameKey(game)] = [g.goals, g.rivalGoals, ...(g.ot ? [1] : [])] as Score;
      before[g.goals > g.rivalGoals ? 0 : 1]++;
    }
    if (!next) continue;
    out.next = next.game;
    // Not from the games: the score of the series may be typed.
    add(next.game, { series: s, n: next.n, before: score });
  }
  return out;
}

/** Keeps the score of a series on one line inside a headline. */
export const keepScore = (text: string) => text.replace(/(\d)-(\d)/g, '$1-\u2060$2');

/** The story of a playoff game, from how its series stands. `short`: on the header of the game, where the teams are named right under it. */
export function playoffHeadline({ me, them, spot, result, away, short }: { me: string; them: string; spot: PlayoffSpot; result: Score | null; away: boolean; short?: boolean }): string {
  const need = WINS;
  const last = spot.series.round === 4;
  const [w, l] = spot.before;
  if (spot.ahead) return spot.ahead === 'maybe' ? t('Partido {n}, si hace falta', { n: spot.n }) : t('Partido {n} de la serie', { n: spot.n });
  if (result) {
    const win = result[0] > result[1];
    const [a, b] = win ? [w + 1, l] : [w, l + 1];
    if (a >= need) return last ? t('Los {me}, campeones', { me }) : t('Los {me} pasan de ronda', { me });
    if (b >= need) return last ? t('Los {me} pierden la final', { me }) : t('Los {me}, eliminados', { me });
    return win ? t('Los {me} dejan la serie {a}-{b}', { me, a, b }) : t('Los {me} caen y la serie va {a}-{b}', { me, a, b });
  }
  const say = (long: string, brief: string) => t(short ? brief : long, { me, them, w, l });
  if (w === need - 1 && l === need - 1) return say('Los {me} y los {them} se lo juegan todo a un partido', 'Todo se decide en un partido');
  if (w === need - 1) return last ? say('Los {me}, a una victoria del título', 'A una victoria del título') : say('Los {me}, a una victoria de eliminar a los {them}', 'A una victoria de pasar de ronda');
  if (l === need - 1) return say('Los {me} ganan o se van a casa ante los {them}', 'Ganar o despedirse');
  if (w + l === 0) return last ? say('Los {me} y los {them} se juegan el título', 'El título, en juego') : away ? say('Los {me} abren la serie en la pista de los {them}', 'La serie empieza fuera de casa') : say('Los {me} abren la serie en casa ante los {them}', 'La serie empieza en casa');
  if (w === l) return say('Los {me} y los {them}, empatados {w}-{l}', 'La serie, empatada {w}-{l}');
  return w > l ? say('Los {me} mandan {w}-{l} ante los {them}', 'Los {me} mandan {w}-{l}') : say('Los {me} van por detrás ({w}-{l}) ante los {them}', 'Los {me} pierden {w}-{l}');
}
