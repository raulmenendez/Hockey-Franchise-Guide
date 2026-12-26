/** The team stats of a game of your save, as the last screen of the game shows them. */
import type { GameStats, StatKey } from './types';

type Format = 'count' | 'time' | 'percent' | 'ratio';
/** In the order of the game's screen. `label`: Spanish source text · `screen`: what the game writes. */
export const STATS: { key: StatKey; label: string; screen: string; format: Format; /** The lower, the better */ less?: true }[] = [
  { key: 'shots', label: 'Tiros', screen: 'TOTAL SHOTS', format: 'count' },
  { key: 'hits', label: 'Cargas', screen: 'HITS', format: 'count' },
  { key: 'attack', label: 'Tiempo en ataque', screen: 'TIME ON ATTACK', format: 'time' },
  { key: 'passing', label: 'Pases completados', screen: 'PASSING', format: 'percent' },
  { key: 'faceoffs', label: 'Saques ganados', screen: 'FACEOFFS WON', format: 'count' },
  { key: 'penalties', label: 'Minutos de penalización', screen: 'PENALTY MINUTES', format: 'time', less: true },
  { key: 'powerPlays', label: 'Superioridades', screen: 'POWERPLAYS', format: 'ratio' },
  { key: 'powerPlayTime', label: 'Tiempo en superioridad', screen: 'POWERPLAY MINUTES', format: 'time' },
  { key: 'shorthanded', label: 'Goles en inferioridad', screen: 'SHORTHANDED GOALS', format: 'count' },
];

const SHAPE: Record<Format, RegExp> = { count: /^\d{1,2}$/, time: /^\d{1,2}:[0-5]\d$/, percent: /^(100(\.0)?|\d{1,2}(\.\d)?)%$/, ratio: /^\d{1,2}\/\d{1,2}$/ };
/** Written as the game does, or undefined when it cannot be that stat. */
export function cleanStat(format: Format, text: string): string | undefined {
  let s = text.replace(/\s/g, '').replace(',', '.');
  if (format === 'percent' && s && !s.endsWith('%')) s += '%';
  if (!SHAPE[format].test(s)) return undefined;
  if (format === 'ratio') { const [made, tried] = s.split('/').map(Number); if (made > tried) return undefined; }
  return s;
}

/** A stat as a number, to compare both teams: seconds, goals in power plays or the number itself. */
export function statNumber(format: Format, text: string): number {
  if (format === 'time') { const [m, s] = text.split(':').map(Number); return m * 60 + s; }
  return parseFloat(text);
}

/** Only what is well written; undefined when nothing is. */
export function cleanStats(stats: GameStats): GameStats | undefined {
  const out: GameStats = {};
  for (const { key, format } of STATS) {
    const own = stats[key]?.map((x) => cleanStat(format, x) ?? '') as [string, string] | undefined;
    if (own?.some(Boolean)) out[key] = own;
  }
  return Object.keys(out).length ? out : undefined;
}
