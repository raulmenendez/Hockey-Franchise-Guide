/**
 * The last screen of a game of NHL 27: both teams with the score between them and, below, a row for each
 * stat («27  TOTAL SHOTS  8»). The names of the stats say where the rows are, and the numbers found on both
 * sides, where the columns are; then each number is read on its own by the shape of its figures.
 */
import type { LineBox, OcrWord } from './ocr';
import type { Figure } from './gameDigits';
import { STATS, cleanStat } from './gameStats';
import type { LeagueTeam } from './league';
import { distance } from './linesOcr';
import { CLEAR, type Reader } from './nhlScreens';
import type { GameStats, StatKey } from './types';
import { linesOfWords } from './xfactorOcr';

/** Left and right, as on the screen: the side does not say who is at home. */
export interface FinalRead {
  teams: [string | undefined, string | undefined];
  score?: [number, number];
  scoreSure: boolean;
  stats: GameStats;
  /** Numbers to look at («shots-0»: the one on the left) */
  doubts: string[];
}

const LABELS = STATS.map((s) => s.screen.replace(/ /g, ''));
const letters = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '');
/** Which stat a line names, allowing a wrong letter or two when it is long. */
function statAt(text: string): number {
  const s = letters(text);
  const best = LABELS.map((l, i) => ({ i, d: distance(s, l), slack: l.length >= 10 ? 2 : l.length >= 7 ? 1 : 0 })).filter((x) => x.d <= x.slack).sort((a, b) => a.d - b.d)[0];
  return best ? best.i : -1;
}

/** How many of the names of the stats are in some readings. */
const labelsIn = (texts: string[]) => {
  const all = texts.join('\n').replace(/ +/g, ' ').toUpperCase();
  return STATS.filter((s) => s.screen.includes(' ') && all.includes(s.screen)).length;
};
/** Does it look like the end of a game? No other screen names three of these stats. */
export const looksLikeFinal = (texts: string[]) => labelsIn(texts) >= 3;

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
/** The line most of the points follow, whatever the others do. */
function trend(points: { at: number; v: number }[]): (at: number) => number {
  const slopes = points.flatMap((p, i) => points.slice(i + 1).filter((q) => Math.abs(q.at - p.at) > 1).map((q) => (q.v - p.v) / (q.at - p.at)));
  const k = slopes.length ? median(slopes) : 0;
  const base = median(points.map((p) => p.v - k * p.at));
  return (at) => base + k * at;
}
function most<T>(list: T[]): { value: T; n: number } | undefined {
  const votes = new Map<T, number>();
  for (const x of list) votes.set(x, (votes.get(x) ?? 0) + 1);
  const [first] = [...votes].sort((a, b) => b[1] - a[1]);
  return first && { value: first[0], n: first[1] };
}

/** A number from its figures: the format of its row says where the marks, which are not figures, go. */
function fromFigures(format: (typeof STATS)[number]['format'], figures: Figure[], decimals: boolean): { text: string; sure: boolean } | undefined {
  const s = figures.map((f) => (f.text === '-' ? '?' : f.text));
  let text = '', used = figures;
  if (format === 'count') text = s.join('');
  else if (format === 'time') text = s.length === 4 ? `${s[0]}${s[1]}:${s[2]}${s[3]}` : '';
  else if (format === 'ratio') { text = s.length === 3 ? `${s[0]}/${s[2]}` : ''; used = [figures[0], figures[2]]; }
  // What follows the figures is the «%».
  else if (s.slice(0, 3).join('') === '100') { text = '100%'; used = figures.slice(0, 3); }
  else { const n = decimals ? 3 : 2; text = s.length >= n ? `${s[0]}${s[1]}${decimals ? `.${s[2]}` : ''}%` : ''; used = figures.slice(0, n); }
  const clean = cleanStat(format, text);
  return clean ? { text: clean, sure: used.every((f) => f.margin > CLEAR) } : undefined;
}

export async function readFinal(passes: OcrWord[][], teams: LeagueTeam[], read: Reader): Promise<FinalRead | null> {
  // The rows.
  const named = passes.flatMap((p) => linesOfWords(p).flatMap((l) => { const i = statAt(l.text); return i < 0 ? [] : [{ i, x: (l.x0 + l.x1) / 2, y: l.y0 + l.h / 2, h: l.h }]; }));
  const found = STATS.flatMap((_, i) => { const own = named.filter((n) => n.i === i); return own.length ? [{ i, x: median(own.map((n) => n.x)), y: median(own.map((n) => n.y)) }] : []; });
  if (found.length < 4) return null;
  const small = median(named.map((n) => n.h));
  /** Height of a row, also of the ones whose name was not read: between its neighbours, or following them. */
  const rowY = (i: number) => {
    const b = Math.min(found.length - 1, Math.max(1, found.findIndex((f) => f.i >= i) < 0 ? found.length - 1 : found.findIndex((f) => f.i >= i)));
    const [p, q] = [found[b - 1], found[b]];
    return p.y + ((q.y - p.y) * (i - p.i)) / (q.i - p.i);
  };
  const centre = trend(found.map((f) => ({ at: f.y, v: f.x })));
  const rows = STATS.map((_, i) => rowY(i));
  const pitch = (rows[rows.length - 1] - rows[0]) / (rows.length - 1);
  if (pitch < small) return null;

  // The columns: big numbers on both sides, the ones on the left lined up by their left and the others by their right.
  const numbers = passes.flat().filter((w) => /^[\d:.,/%]+$/.test(w.text) && w.y1 - w.y0 > small * 1.6 && w.y1 - w.y0 < pitch).flatMap((w) => {
    const y = (w.y0 + w.y1) / 2;
    const i = rows.reduce((best, r, k) => (Math.abs(r - y) < Math.abs(rows[best] - y) ? k : best), 0);
    return Math.abs(rows[i] - y) < pitch * 0.45 ? [{ i, text: w.text, x0: w.x0, x1: w.x1, y, side: (w.x0 + w.x1) / 2 < centre(y) ? 0 : 1 }] : [];
  });
  const columns = [0, 1].map((side) => numbers.filter((n) => n.side === side));
  if (columns.some((c) => new Set(c.map((n) => n.i)).size < 3)) return null;
  const big = median(passes.flat().filter((w) => /^\d[\d:.,/%]*$/.test(w.text) && w.y1 - w.y0 > small * 1.6 && w.y1 - w.y0 < pitch).map((w) => w.y1 - w.y0));
  const edge = columns.map((c, side) => trend(c.map((n) => ({ at: rows[n.i], v: side ? n.x1 : n.x0 }))));
  const drop = columns.map((c) => trend(c.map((n) => ({ at: rows[n.i], v: n.y - rows[n.i] }))));
  const slopeAt = (y: number) => (drop[1](y) - drop[0](y)) / (edge[1](y) - edge[0](y));

  const cells = STATS.flatMap((s, i) => [0, 1].map((side) => {
    const w = big * (s.format === 'count' ? 2.2 : 3.6), y = rows[i];
    const box: LineBox = { x: edge[side](y) + (side ? 1 : -1) * (big * 0.3 - w / 2), y: y + drop[side](y), w, h: big * 1.25, slope: slopeAt(y) };
    return { s, i, side, box };
  }));
  const figures = read.figures(cells.map((c) => c.box));
  const stats: GameStats = {};
  const doubts: string[] = [];
  cells.forEach(({ s, i, side }, k) => {
    const others = columns[side].filter((n) => n.i === i).flatMap((n) => cleanStat(s.format, n.text) ?? []);
    const own = fromFigures(s.format, figures[k], !others.length || others.some((t) => t.includes('.')));
    const vote = most(others);
    const text = own?.text ?? vote?.value ?? '';
    if (!(own ? own.sure || others.includes(own.text) : vote && vote.n >= 2)) doubts.push(`${s.key}-${side}`);
    const pair: [string, string] = stats[s.key as StatKey] ?? ['', ''];
    pair[side] = text;
    stats[s.key] = pair;
  });

  // The score and both names, above the first row: always in the same place.
  const top = rows[0] - pitch * 1.25;
  const [x0, x1] = [edge[0](top), edge[1](top)];
  const width = x1 - x0, slope = slopeAt(top);
  const at = (share: number) => { const x = x0 + width * share; return { x, y: top + drop[0](top) + slope * (x - x0) }; };
  const nearTop = (w: OcrWord, share: number) => { const p = at(share); return Math.abs((w.y0 + w.y1) / 2 - p.y) < pitch * 0.5 && Math.abs((w.x0 + w.x1) / 2 - p.x) < width * 0.13; };
  const scoreOf = (text: string) => { const m = text.match(/^(\d{1,2})-(\d{1,2})$/); return m ? ([Number(m[1]), Number(m[2])] as [number, number]) : undefined; };
  const seen = passes.flat().filter((w) => scoreOf(w.text) && nearTop(w, 0.5));
  const place = seen.length ? { x: median(seen.map((w) => (w.x0 + w.x1) / 2)), y: median(seen.map((w) => (w.y0 + w.y1) / 2)) } : at(0.5);
  const [line] = read.figures([{ ...place, w: width * 0.28, h: pitch * 0.95, slope }]);
  const shape = line.map((f) => f.text).join('');
  const vote = most(seen.map((w) => w.text));
  const score = scoreOf(shape) ?? (vote && scoreOf(vote.value));
  const scoreSure = scoreOf(shape) ? line.every((f) => f.margin > CLEAR) || seen.some((w) => w.text === shape) : (vote?.n ?? 0) >= 2;

  const abbrs = new Set(teams.map((t) => t.abbr));
  // «OTT» is often read as «01T».
  const abbrOf = (text: string) => { const s = text.toUpperCase().replace(/0/g, 'O').replace(/[^A-Z1]/g, ''); return [s, s.replace(/1/g, 'T'), s.replace(/1/g, 'I')].find((x) => abbrs.has(x)); };
  const spots = [0.205, 0.805];
  const names = await read.lines(spots.map((s) => ({ ...at(s), w: width * 0.17, h: pitch * 0.85, slope, narrow: true })), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  const pair = spots.map((s, side) => most([...passes.flat().filter((w) => nearTop(w, s)).map((w) => w.text), ...names[side].map((r) => r.text)].flatMap((x) => abbrOf(x) ?? []))?.value);
  return { teams: [pair[0], pair[1]], score, scoreSure, stats, doubts };
}
