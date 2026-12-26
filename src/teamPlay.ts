/** How your team plays in your save: what goes with your wins and your losses, and what to try (Agenda → Tu juego). */
import { statNumber } from './gameStats';
import { addDays, gameKey, played, pointsPct, won, type Game, type Record3 } from './schedule';
import type { Franchise, GameStats, Score, StatKey } from './types';

export interface PlayedGame {
  date: string; score: Score;
  /** Missing after the first season, whose schedule the app does not have */
  away?: boolean;
  /** You also played the day before */
  tired: boolean;
  stats?: GameStats;
}

/** The regular season games with a result in your save, oldest first. `games`: the schedule of your team. */
export function playedGames(f: Franchise, games: Game[]): PlayedGame[] {
  const byKey = new Map(games.map((g) => [gameKey(g), g]));
  const results = Object.entries(f.results ?? {}).filter(([, r]) => r[0] !== r[1]);
  const days = new Set([...games.map((g) => g.date), ...results.map(([k]) => k.slice(0, 10))]);
  return results
    .map(([key, score]) => { const date = key.slice(0, 10); return { date, score, away: byKey.get(key)?.away, tired: days.has(addDays(date, -1)), stats: f.gameStats?.[key] }; })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function recordOf(list: PlayedGame[]): Record3 {
  const w = list.filter((g) => won(g.score)).length, otl = list.filter((g) => !won(g.score) && g.score[2]).length;
  return { w, l: list.length - w - otl, otl };
}

export type AdviceId = 'shots' | 'attack' | 'faceoffs' | 'passing' | 'penalties' | 'powerPlay' | 'venue' | 'close' | 'rest';
export interface PlayAdvice {
  id: AdviceId;
  /** The first group is the one that usually does better; `reversed` when yours is the other way round */
  groups: [Record3, Record3];
  reversed: boolean;
  /** Minutes that split the games, in 'penalties' */
  minutes?: number;
}

/** Fewer games than this on one side say nothing. */
const MIN_GROUP = 4;
/** How far apart both groups must be for the games they have: with few games, only a big gap counts. */
const MIN_WEIGHT = 1.2;
const SHOWN = 3;

/** What separates your good games from the bad ones, the clearest first. */
export function playAdvice(list: PlayedGame[]): PlayAdvice[] {
  const out: (PlayAdvice & { weight: number })[] = [];
  /** `side`: whether a game goes in the first group; undefined = in neither. `both`: worth telling also when it is the other way round. */
  const add = (id: AdviceId, side: (g: PlayedGame) => boolean | undefined, both = false, minutes?: number) => {
    const groups: [Record3, Record3] = [recordOf(list.filter((g) => side(g) === true)), recordOf(list.filter((g) => side(g) === false))];
    const [n, m] = groups.map(played);
    if (Math.min(n, m) < MIN_GROUP) return;
    const gap = pointsPct(groups[0]) - pointsPct(groups[1]);
    const weight = Math.abs(gap) / Math.sqrt(0.25 * (1 / n + 1 / m));
    if (weight < MIN_WEIGHT || (gap < 0 && !both)) return;
    out.push({ id, groups, reversed: gap < 0, minutes, weight });
  };
  /** You did better than the rival in a stat; level games are left out. */
  const ahead = (key: StatKey, format: 'count' | 'time' | 'percent') => (g: PlayedGame) => {
    const [a, b] = g.stats?.[key] ?? [];
    if (!a || !b) return undefined;
    const d = statNumber(format, a) - statNumber(format, b);
    return d ? d > 0 : undefined;
  };
  add('shots', ahead('shots', 'count'));
  add('attack', ahead('attack', 'time'));
  add('faceoffs', ahead('faceoffs', 'count'));
  add('passing', ahead('passing', 'percent'));

  // Split by your own average, which does not depend on who won.
  const penalty = (g: PlayedGame) => { const own = g.stats?.penalties?.[0]; return own ? statNumber('time', own) / 60 : undefined; };
  const all = list.map(penalty).filter((x): x is number => x !== undefined);
  if (all.length) {
    const minutes = Math.max(1, Math.ceil(all.reduce((a, b) => a + b, 0) / all.length));
    add('penalties', (g) => { const x = penalty(g); return x === undefined ? undefined : x < minutes; }, false, minutes);
  }
  add('powerPlay', (g) => { const [goals, tries] = (g.stats?.powerPlays?.[0] || '0/0').split('/').map(Number); return tries ? goals > 0 : undefined; });
  add('venue', (g) => (g.away === undefined ? undefined : !g.away), true);
  add('close', (g) => Math.abs(g.score[0] - g.score[1]) > 1);
  add('rest', (g) => !g.tired);
  return out.sort((a, b) => b.weight - a.weight).slice(0, SHOWN).map(({ weight: _weight, ...x }) => x);
}
