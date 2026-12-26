/** What the game says about both teams before one of your games: «Matchup» and «Grudge Match», in the hub. */
import { getLang, t } from './i18n';
import type { Key } from './gameday';
import type { Game } from './schedule';
import type { GamePreview, PreviewStat, TeamNumber } from './types';

/** In the order of the game's screen. `label`: Spanish source text · `screen`: what the game writes. */
export const PREVIEW_STATS: { key: PreviewStat; label: string; screen: string; percent?: true; /** The lower, the better */ less?: true }[] = [
  { key: 'goalsFor', label: 'Goles a favor por partido', screen: 'GOALS FOR PER GAME' },
  { key: 'goalsAgainst', label: 'Goles en contra por partido', screen: 'GOALS AGAINST PER GAME', less: true },
  { key: 'powerPlay', label: 'Acierto en superioridad', screen: 'POWERPLAY %', percent: true },
  { key: 'penaltyKill', label: 'Acierto en inferioridad', screen: 'PENALTY KILL %', percent: true },
];

/** «2.75» or «15.3%», as the game writes it, or undefined when it cannot be that number. */
export function cleanNumber(percent: boolean | undefined, text: string): string | undefined {
  const s = text.replace(/\s/g, '').replace(',', '.').replace(/%$/, '');
  if (percent) return /^(100(\.0)?|\d{1,2}(\.\d)?)$/.test(s) ? `${s}%` : undefined;
  return /^\d{1,2}\.\d{1,2}$/.test(s) ? s : undefined;
}
/** Place in the league, 1 to 32. */
export function cleanRank(text: string): number | undefined {
  const n = Number(/^\d{1,2}$/.test(text.trim()) ? text : NaN);
  return n >= 1 && n <= 32 ? n : undefined;
}
/** «ST» of «1ST», as the game writes it. */
export const ordinalEnding = (n: number) => (n > 10 && n < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] ?? 'TH');
/** «25.º» / «25th» */
export const placeText = (n: number) => (getLang() === 'en' ? `${n}${ordinalEnding(n).toLowerCase()}` : `${n}.º`);

/* The review of a photo ------------------------------------------------------------ */

export type CellId = PreviewStat | `${PreviewStat}-rank` | 'points' | 'record' | 'last';
/** Every number of both panels, in the order they are reviewed. */
export const CELLS: { id: CellId; label: string }[] = [
  ...PREVIEW_STATS.flatMap(({ key, label }) => [{ id: key, label }, { id: `${key}-rank` as const, label: 'Puesto en la liga' }]),
  { id: 'points', label: 'Puntos del líder' },
  { id: 'record', label: 'Ganados entre los dos' },
  { id: 'last', label: 'Último partido entre los dos' },
];
type Pair = [string, string];
/** What was read about a game, as text and yours first. */
export interface PreviewDraft {
  game?: Game;
  rival: string;
  cells: Partial<Record<CellId, Pair>>;
  leaders?: Pair;
  star?: NonNullable<GamePreview['star']>;
  /** What to look at: «goalsFor-0» (0: yours), «leader-1», «star» */
  doubts: string[];
  /** Nothing in the photo says which side is yours */
  guess?: true;
}

export function cellOk(id: CellId, text: string): boolean {
  const stat = PREVIEW_STATS.find((s) => s.key === id);
  if (stat) return !!cleanNumber(stat.percent, text);
  if (id.endsWith('-rank')) return !!cleanRank(text);
  return (id === 'points' ? /^\d{1,3}$/ : /^\d{1,2}$/).test(text.trim());
}

const turn = <T,>(x: [T, T]): [T, T] => [x[1], x[0]];
/** The same reading with the sides changed over. */
export const swapSides = (d: PreviewDraft): PreviewDraft => ({
  ...d, guess: undefined,
  cells: Object.fromEntries(Object.entries(d.cells).map(([k, v]) => [k, turn(v)])),
  leaders: d.leaders && turn(d.leaders),
  doubts: d.doubts.map((x) => x.replace(/-([01])$/, (_, n) => `-${1 - Number(n)}`)),
});

/** Two photos of the same game: each panel brings its own part, and the last one read counts. */
export const mergeDrafts = (a: PreviewDraft | undefined, b: PreviewDraft): PreviewDraft => (!a ? b : {
  ...a, ...b, cells: { ...a.cells, ...b.cells }, leaders: b.leaders ?? a.leaders, star: b.star ?? a.star, guess: a.guess && b.guess,
  doubts: [...a.doubts.filter((x) => (x === 'star' ? !b.star : x.startsWith('leader') ? !b.leaders : !b.cells[x.replace(/-[01]$/, '') as CellId])), ...b.doubts],
});

/** Only what is well written; undefined when nothing is. */
export function previewOf(d: PreviewDraft): GamePreview | undefined {
  const { cells } = d;
  const stats: GamePreview['stats'] = {};
  for (const { key, percent } of PREVIEW_STATS) {
    const own = [0, 1].map((i): TeamNumber => { const rank = cleanRank(cells[`${key}-rank`]?.[i] ?? ''); return { value: cleanNumber(percent, cells[key]?.[i] ?? '') ?? '', ...(rank ? { rank } : {}) }; }) as [TeamNumber, TeamNumber];
    if (own.some((x) => x.value)) stats[key] = own;
  }
  const pair = (id: 'record' | 'last') => (cells[id]?.every((x) => cellOk(id, x)) ? (cells[id]!.map(Number) as [number, number]) : undefined);
  const [record, last] = [pair('record'), pair('last')];
  const leaders = d.leaders?.map((name, i) => { const n = cells.points?.[i] ?? ''; return { name: name.trim(), ...(cellOk('points', n) ? { points: Number(n) } : {}) }; }) as GamePreview['leaders'];
  const out: GamePreview = {
    ...(Object.keys(stats).length ? { stats } : {}), ...(leaders?.some((x) => x.name) ? { leaders } : {}),
    ...(record ? { record } : {}), ...(last ? { last } : {}), ...(d.star?.name.trim() ? { star: d.star } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/* Game Day --------------------------------------------------------------------------- */

/** From this many places apart, one side of a duel is clearly better. */
const GAP = 10;
/** Where an attack meets a defence much better or much worse than it is, the widest gap first. */
export function previewKeys(p: GamePreview | undefined): Key[] {
  const at = (key: PreviewStat, side: 0 | 1) => p?.stats?.[key]?.[side].rank;
  const duels = [
    { a: at('powerPlay', 0), b: at('penaltyKill', 1), good: 'Ventaja en tus superioridades: eres el n.º {a} de la liga y su inferioridad, la n.º {b}. Provoca penalizaciones.', bad: 'Su inferioridad es la n.º {b} de la liga y tu superioridad, la n.º {a}: no cuentes solo con ella para marcar.' },
    { a: at('penaltyKill', 0), b: at('powerPlay', 1), good: 'Tu inferioridad es la n.º {a} de la liga y su superioridad, la n.º {b}: puedes jugar duro.', bad: 'Evita las penalizaciones: su superioridad es la n.º {b} de la liga y tu inferioridad, la n.º {a}.' },
    { a: at('goalsFor', 0), b: at('goalsAgainst', 1), good: 'Tu ataque es el n.º {a} de la liga y su defensa, la n.º {b}: tira a puerta siempre que puedas.', bad: 'Costará marcar: su defensa es la n.º {b} de la liga y tu ataque, el n.º {a}.' },
    { a: at('goalsAgainst', 0), b: at('goalsFor', 1), good: 'Tu defensa es la n.º {a} de la liga y su ataque, el n.º {b}: un marcador corto te favorece.', bad: 'Protege la portería: su ataque es el n.º {b} de la liga y tu defensa, la n.º {a}.' },
  ];
  return duels.flatMap(({ a, b, good, bad }) => (a && b && Math.abs(a - b) >= GAP ? [{ gap: Math.abs(a - b), key: { tone: a < b ? 'good' : 'bad', text: t(a < b ? good : bad, { a, b }) } as Key }] : []))
    .sort((x, y) => y.gap - x.gap).slice(0, 2).map((x) => x.key);
}
