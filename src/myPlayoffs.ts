import type { Franchise, Score } from './types';
import { myTeam, teamsOf } from './league';
import { HOME_PATTERN, WINS, allSeries, gamesBetween, homeIce, nextGameDay, playoffsOf, playoffsStart, saveBracket, saveSeeds, type Bracket, type Series } from './playoffs';
import { OPENING_DAY, gameKey, type Game } from './schedule';
import { t } from './i18n';

/** A game of your playoffs: which one of its series it is and how the series was before it, yours first. */
export interface PlayoffSpot { series: Series; n: number; before: [number, number] }

/** Your team's playoffs as games, for Game Day: the ones you noted in the bracket and the next one. */
export interface MyPlayoffs {
  games: Game[];
  spots: Record<string, PlayoffSpot>;
  results: Record<string, Score>;
  /** Your next game, while your series is on. */
  next?: Game;
  /** W-L of a team in these playoffs, every round added up. */
  recordOf: (abbr: string) => [number, number];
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

/** Null until the playoffs begin in your save. */
export function myPlayoffs(f: Franchise, rows: Rows): MyPlayoffs | null {
  const me = myTeam(f)?.abbr;
  const day = f.currentDate ?? OPENING_DAY;
  if (!me || day < playoffsStart(f.season)) return null;
  const saved = playoffsOf(f);
  const bracket = saveBracket(saved, saveSeeds(saved, rows, teamsOf(f)));
  const out: MyPlayoffs = { games: [], spots: {}, results: {}, recordOf: (abbr) => playoffRecord(bracket, abbr) };
  const add = (game: Game, spot: PlayoffSpot) => { out.games.push(game); out.spots[gameKey(game)] = spot; };
  const mine = allSeries(bracket).filter((s) => s.a && s.b && (s.a === me || s.b === me)).sort((a, b) => a.round - b.round);
  for (const s of mine) {
    const rival = s.a === me ? s.b! : s.a!;
    const before: [number, number] = [0, 0];
    for (const g of gamesBetween(saved, me, rival)) {
      const game: Game = { date: g.date, rival, away: g.away, goals: null, rivalGoals: null };
      add(game, { series: s, n: before[0] + before[1] + 1, before: [...before] });
      out.results[gameKey(game)] = [g.goals, g.rivalGoals, ...(g.ot ? [1] : [])] as Score;
      before[g.goals > g.rivalGoals ? 0 : 1]++;
    }
    if (s.winner) continue;
    // Not from the games: the score of the series may be typed.
    const score: [number, number] = s.a === me ? [s.x, s.y] : [s.y, s.x];
    const i = score[0] + score[1];
    const host = homeIce(s, bracket, rows);
    const away = host !== undefined && HOME_PATTERN[i] !== (host === me);
    out.next = { date: nextGameDay(saved, f.season, me, rival, s.round, f.currentDate), rival, away, goals: null, rivalGoals: null };
    add(out.next, { series: s, n: i + 1, before: score });
  }
  return out;
}

/** The story of a playoff game, from how its series stands. */
export function playoffHeadline({ me, them, spot, result, away }: { me: string; them: string; spot: PlayoffSpot; result: Score | null; away: boolean }): string {
  const need = WINS;
  const last = spot.series.round === 4;
  const [w, l] = spot.before;
  if (result) {
    const win = result[0] > result[1];
    const [a, b] = win ? [w + 1, l] : [w, l + 1];
    if (a >= need) return last ? t('Los {me}, campeones: ganan la final a los {them}', { me, them }) : t('Los {me} eliminan a los {them} y pasan de ronda', { me, them });
    if (b >= need) return last ? t('Los {me} pierden la final ante los {them}', { me, them }) : t('Los {me} caen eliminados ante los {them}', { me, them });
    return win ? t('Los {me} ganan a los {them} y dejan la serie {a}-{b}', { me, them, a, b }) : t('Los {me} caen ante los {them} y dejan la serie {a}-{b}', { me, them, a, b });
  }
  if (w === need - 1 && l === need - 1) return t('Los {me} y los {them} se lo juegan todo a un partido', { me, them });
  if (w === need - 1) return last ? t('Los {me}, a una victoria del título', { me }) : t('Los {me}, a una victoria de eliminar a los {them}', { me, them });
  if (l === need - 1) return t('Los {me} ganan o se van a casa ante los {them}', { me, them });
  if (w + l === 0) return last ? t('Los {me} y los {them} se juegan el título', { me, them }) : away ? t('Los {me} abren la serie en la pista de los {them}', { me, them }) : t('Los {me} abren la serie en casa ante los {them}', { me, them });
  if (w === l) return t('Los {me} y los {them}, empatados {w}-{l}', { me, them, w, l });
  return w > l ? t('Los {me} mandan {w}-{l} ante los {them}', { me, them, w, l }) : t('Los {me} van por detrás ({w}-{l}) ante los {them}', { me, them, w, l });
}
