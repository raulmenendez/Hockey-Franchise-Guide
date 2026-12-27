import { t } from './i18n';
import type { Game } from './schedule';
import { won } from './schedule';
import type { Player, Score } from './types';

/** The story of a game in one line, as in the basketball app. */
interface HeadlineInput {
  /** Team names as shown («Maple Leafs») */
  me: string;
  them: string;
  game: Game;
  /** Your result, once noted */
  result: Score | null;
  /** Your games of the season before this one, oldest first, with your results */
  before: { game: Game; result: Score | null }[];
  /** Probable goalies */
  myGoalie?: Player;
  theirGoalie?: Player;
  /** Places in your standings; left out while a division is half empty or the season is young */
  mine?: Standing;
  theirs?: Standing;
  /** How each team is doing in your save, yours first (see src/gameStory.ts) */
  moods?: ['up' | 'down' | null, 'up' | 'down' | null];
  /** What makes the game special (see src/special.ts) */
  special?: { headline?: string; strong: boolean };
}
export interface Standing { league: string; division: string; rank: number }

/** Games a team needs before its place means something. */
export const MIN_GAMES = 10;

/** Results in a row up to the last game (0 when it has no result noted). */
export function streakOf(list: HeadlineInput['before']): { won: boolean; n: number } {
  const last = list[list.length - 1]?.result;
  if (!last) return { won: false, n: 0 };
  let n = 0;
  for (let i = list.length - 1; i >= 0 && list[i].result && won(list[i].result!) === won(last); i--) n++;
  return { won: won(last), n };
}

const surname = (p: Player) => p.name.split(' ').slice(1).join(' ') || p.name;

/** A game already played: who won, where, and the run it leaves. */
function playedHeadline(x: HeadlineInput): string {
  const { me, them, game, before } = x;
  const run = streakOf(before);
  const win = won(x.result!);
  if (run.n >= 2 && run.won === win) return win ? t('Los {me} ganan a los {them} y suman {n} victorias seguidas', { me, them, n: run.n + 1 }) : t('Los {me} caen ante los {them} y suman {n} derrotas seguidas', { me, them, n: run.n + 1 });
  if (!win && run.won && run.n >= 4) return t('Los {them} cortan la racha de {n} victorias de los {me}', { me, them, n: run.n });
  if (win && !run.won && run.n >= 3) return t('Los {me} ganan a los {them} y cortan una racha de {n} derrotas', { me, them, n: run.n });
  if (x.result![2]) return win ? t('Los {me} ganan a los {them} en la prórroga', { me, them }) : t('Los {me} caen en la prórroga ante los {them}, pero suman un punto', { me, them });
  if (win) return game.away ? t('Los {me} ganan en la pista de los {them}', { me, them }) : t('Los {me} ganan en casa a los {them}', { me, them });
  return game.away ? t('Los {me} caen en la pista de los {them}', { me, them }) : t('Los {me} caen en casa ante los {them}', { me, them });
}

/** The most telling thing your save knows about a game. */
export function gameHeadline(x: HeadlineInput): string {
  const { me, them, game, before, myGoalie, theirGoalie, mine, theirs } = x;
  if (x.special?.strong && x.special.headline) return x.special.headline;
  if (x.result) return playedHeadline(x);
  const run = streakOf(before);
  const place = (s: Standing) => t('División {d}', { d: t(s.division) });
  if (run.won && run.n >= 5) return t('Los {me} buscan ante los {them} su {n}.ª victoria seguida', { me, them, n: run.n + 1 });
  if (mine && theirs) {
    const rivals = mine.league === theirs.league && mine.division === theirs.division;
    if (rivals && mine.rank <= 2 && theirs.rank <= 2) return t('Los {me} y los {them} se juegan el liderato de la {div}', { me, them, div: place(mine) });
    if (!rivals && mine.rank === 1 && theirs.rank === 1) return t('Los {me} contra los {them}: duelo entre líderes de división', { me, them });
  }
  if (x.special?.headline) return x.special.headline;
  const [mood, theirMood] = x.moods ?? [];
  if (mood === 'up' && theirMood === 'down') return t('Los {me} llegan lanzados y los {them}, en caída', { me, them });
  if (mood === 'down' && theirMood === 'up') return t('Los {me} llegan en caída y los {them}, lanzados', { me, them });
  if (!run.won && run.n >= 3) return t('Los {me} quieren cortar ante los {them} una racha de {n} derrotas', { me, them, n: run.n });
  const met = before.filter((b) => b.game.rival === game.rival && b.result);
  if (met.length && !won(met[met.length - 1].result!)) return t('Los {me} buscan la revancha ante los {them}', { me, them });
  if (theirs?.rank === 1) return game.away ? t('Los {me} visitan a los {them}, líderes de la {div}', { me, them, div: place(theirs) }) : t('Los {me} reciben a los {them}, líderes de la {div}', { me, them, div: place(theirs) });
  if (myGoalie && theirGoalie) return game.away ? t('{a} visita a {b} y los {them}', { a: surname(myGoalie), b: surname(theirGoalie), them }) : t('{a} recibe a {b} y los {them}', { a: surname(myGoalie), b: surname(theirGoalie), them });
  return game.away ? t('Los {me} visitan a los {them}', { me, them }) : t('Los {me} reciben a los {them}', { me, them });
}
