/** What the stats of a game, or of your last ones, say about how it was played: for the preview and the report. */
import { tx } from './i18n';
import { STATS, statNumber } from './gameStats';
import { won } from './schedule';
import type { GameStats, Score, StatKey } from './types';

/** Yours and the rival's. */
export type Pair = [number, number];
/** Both numbers of a stat, or undefined when one is not known. */
export function pairOf(stats: GameStats, key: StatKey): Pair | undefined {
  const own = stats[key];
  const { format } = STATS.find((s) => s.key === key)!;
  return own?.[0] && own[1] ? [statNumber(format, own[0]), statNumber(format, own[1])] : undefined;
}
/** Goals and tries of a side in its power plays. */
export const powerPlay = (stats: GameStats, side: 0 | 1): Pair | undefined => (stats.powerPlays?.[side] ? (stats.powerPlays[side].split('/').map(Number) as Pair) : undefined);

/** Which side has clearly more of something: 0 yours, 1 the rival's, null when it is close. */
export const ahead = (p: Pair | undefined, share = 0.56): 0 | 1 | null => {
  if (!p || p[0] + p[1] === 0) return null;
  const x = p[0] / (p[0] + p[1]);
  return x >= share ? 0 : x <= 1 - share ? 1 : null;
};
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Who carried the game, by shots and time on attack: 0 yours, 1 the rival, 'even', 'split' when each one led in one; undefined when neither is known. */
export type Control = 0 | 1 | 'even' | 'split' | undefined;
export function controlOf(shots?: Pair, attack?: Pair): Control {
  if (!shots && !attack) return undefined;
  const [a, b] = [ahead(shots), ahead(attack)];
  if (a !== null && b !== null) return a === b ? a : 'split';
  return a ?? b ?? 'even';
}

/** How a past game went, in a sentence that follows its result. `names`: yours first. */
export function recall(stats: GameStats | undefined, r: Score, names: string[]): string {
  if (!stats) return '';
  const [shots, attack] = [pairOf(stats, 'shots'), pairOf(stats, 'attack')];
  const loser = won(r) ? 1 : 0;
  const but = (side: 0 | 1) => (side === loser ? tx(', pero no les bastó', ', but it was not enough') : '');
  const s = ahead(shots);
  if (shots && s !== null) return tx(`Ese día los ${names[s]} ganaron en tiros por ${shots[s]} a ${shots[1 - s]}${but(s)}.`, `That day the ${names[s]} led ${shots[s]} to ${shots[1 - s]} in shots${but(s)}.`);
  const a = ahead(attack);
  if (attack && a !== null) return tx(`Ese día los ${names[a]} atacaron durante más tiempo (${clock(attack[a])} por ${clock(attack[1 - a])})${but(a)}.`, `That day the ${names[a]} spent longer on attack (${clock(attack[a])} to ${clock(attack[1 - a])})${but(a)}.`);
  return shots ? tx(`Los tiros estuvieron igualados (${shots[0]} por ${shots[1]}).`, `The shots were even (${shots[0]} to ${shots[1]}).`) : '';
}

/** Games with stats a trend needs, and the ones it looks at. */
const MIN = 3, LAST = 5;
/** What repeats itself in your last games, two things at most. `list`: your games with a result, oldest first. */
export function trends(list: { score: Score; stats?: GameStats }[], word: (n: number) => string): string[] {
  const out: string[] = [];
  const told = list.filter((g) => g.stats).slice(-LAST);
  const n = told.length;
  if (n >= MIN) {
    // Games without stats in between: say which ones it is about.
    const row = list.slice(-n).every((g) => g.stats);
    const [inEs, inEn] = row ? [`en sus ${word(n)} últimos partidos`, `in their last ${word(n)} games`] : [`en sus ${word(n)} últimos partidos con estadísticas`, `in their last ${word(n)} games with stats`];
    const shots = told.map((g) => pairOf(g.stats!, 'shots')).filter((p): p is Pair => !!p);
    if (shots.length === n) {
      const more = shots.filter((p) => p[0] > p[1]).length, less = shots.filter((p) => p[0] < p[1]).length;
      if (more === n) out.push(tx(`Han tirado más que el rival ${inEs}.`, `They have outshot their rival ${inEn}.`));
      else if (less === n) out.push(tx(`El rival ha tirado más que ellos ${inEs}.`, `They have been outshot ${inEn}.`));
      else if (n >= 4 && Math.max(more, less) === n - 1) out.push(more > less ? tx(`Han tirado más que el rival en ${word(more)} de sus ${word(n)} últimos partidos${row ? '' : ' con estadísticas'}.`, `They have outshot their rival in ${word(more)} of their last ${word(n)} games${row ? '' : ' with stats'}.`)
        : tx(`El rival ha tirado más en ${word(less)} de sus ${word(n)} últimos partidos${row ? '' : ' con estadísticas'}.`, `They have been outshot in ${word(less)} of their last ${word(n)} games${row ? '' : ' with stats'}.`));
    }
    const sum = (side: 0 | 1) => told.reduce<Pair>((a, g) => { const p = powerPlay(g.stats!, side); return p ? [a[0] + p[0], a[1] + p[1]] : a; }, [0, 0]);
    const [own, theirs] = [sum(0), sum(1)];
    if (own[1] >= 6) {
      if (own[0] === 0) out.push(tx(`No han marcado en ninguna de las ${word(own[1])} superioridades que han tenido ${inEs}.`, `They have not scored on any of their ${word(own[1])} power plays ${inEn}.`));
      else if (own[0] / own[1] >= 0.3 || own[0] / own[1] <= 0.12) out.push(tx(`Han marcado en ${own[0] === 1 ? 'una' : word(own[0])} de las ${word(own[1])} superioridades que han tenido ${inEs}.`, `They have scored on ${word(own[0])} of their ${word(own[1])} power plays ${inEn}.`));
    }
    if (theirs[1] >= 6) {
      if (theirs[0] === 0) out.push(tx(`No han encajado en ninguna de las ${word(theirs[1])} inferioridades que han jugado ${inEs}.`, `They have killed all ${word(theirs[1])} penalties ${inEn}.`));
      else if (theirs[0] / theirs[1] >= 0.3) out.push(tx(`Han encajado en ${word(theirs[0])} de las ${word(theirs[1])} inferioridades que han jugado ${inEs}.`, `They have allowed goals on ${word(theirs[0])} of the ${word(theirs[1])} penalties they have taken ${inEn}.`));
    }
  }
  const recent = list.slice(-LAST);
  const close = recent.filter((g) => Math.abs(g.score[0] - g.score[1]) === 1).length;
  if (recent.length === LAST && close >= 4) out.push(close === LAST ? tx('Sus cinco últimos partidos se han decidido por un gol.', 'Their last five games have all been decided by one goal.') : tx('Cuatro de sus cinco últimos partidos se han decidido por un gol.', 'Four of their last five games have been decided by one goal.'));
  return out.slice(0, 2);
}
