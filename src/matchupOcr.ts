/**
 * «Matchup» and «Grudge Match» of NHL 27: the panels of the hub about the next game. They carry only the
 * logos of the teams, so a photo of one alone does not name them: the players in it do. The names of the
 * rows say where they are, and each number is then read on its own by the shape of its figures.
 */
import type { LineBox, OcrWord } from './ocr';
import type { Figure } from './gameDigits';
import { distance, pieces } from './linesOcr';
import { CLEAR, type Reader } from './nhlScreens';
import { PREVIEW_STATS, cleanNumber, cleanRank, ordinalEnding } from './preview';
import type { Player, PreviewStat, TeamNumber } from './types';
import { linesOfWords } from './xfactorOcr';

/** Left and right, as on the screen. `player`: who of the save he is, when his name says it. */
export interface ReadLeader { name: string; player?: Player; points?: number }
export interface MatchupRead {
  stats: Partial<Record<PreviewStat, [TeamNumber, TeamNumber]>>;
  leaders: [ReadLeader, ReadLeader];
  /** What to look at: «goalsFor-0», «goalsFor-0-rank», «leader-0», «points-0» (0: on the left) */
  doubts: string[];
}
export interface GrudgeRead {
  record?: [number, number];
  last?: [number, number];
  star?: { name: string; player?: Player; stats: { label: string; value: string }[] };
  /** «record», «last», «star» or «star-0», its first number */
  doubts: string[];
}

const letters = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
function ranked<T>(list: T[]): { value: T; n: number }[] {
  const votes = new Map<T, number>();
  for (const x of list) votes.set(x, (votes.get(x) ?? 0) + 1);
  return [...votes].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n);
}

const ROWS = [...PREVIEW_STATS.map((s) => letters(s.screen)), 'TEAMLEADERS'];
const GRUDGE = ['SEASONRECORD', 'LASTGAMESCORE', 'FIRSTSTAROFLASTGAME'];
const slack = (s: string) => (s.length >= 13 ? 3 : 2);

interface Row { x: number; y: number; h: number }
/** Where each of some titles is, if it was read. */
function titles(passes: OcrWord[][], names: string[]): (Row | undefined)[] {
  const lines = passes.flatMap((p) => linesOfWords(p).map((l) => ({ s: letters(l.text), x: (l.x0 + l.x1) / 2, y: l.y0 + l.h / 2, h: l.h })));
  return names.map((n) => {
    const own = lines.filter((l) => Math.abs(l.s.length - n.length) <= slack(n) && distance(l.s, n) <= slack(n));
    return own.length ? { x: median(own.map((l) => l.x)), y: median(own.map((l) => l.y)), h: median(own.map((l) => l.h)) } : undefined;
  });
}
/** The ones not read, from the others: they are evenly spaced. Null when there are too few. */
function filled(rows: (Row | undefined)[], least: number): Row[] | null {
  const all = rows.flatMap((r, i) => (r ? [{ ...r, i }] : []));
  // One read together with a text beside it is out of the column: only its height counts.
  const x = median(all.map((r) => r.x));
  const known = all.filter((r) => Math.abs(r.x - x) < r.h * 1.5);
  if (known.length < least) return null;
  if (known.some((r, k) => k > 0 && r.y - known[k - 1].y < r.h * 2 * (r.i - known[k - 1].i))) return null;
  return rows.map((r, i) => {
    if (r && known.some((k) => k.i === i)) return r;
    const b = Math.min(known.length - 1, Math.max(1, known.findIndex((k) => k.i > i) < 0 ? known.length - 1 : known.findIndex((k) => k.i > i)));
    const [p, q] = [known[b - 1], known[b]], at = (i - p.i) / (q.i - p.i);
    return { x: p.x + (q.x - p.x) * at, y: r?.y ?? p.y + (q.y - p.y) * at, h: (p.h + q.h) / 2 };
  });
}

const flat = (texts: string[]) => letters(texts.join(' '));
/** Does it look like «Matchup»? Two of its rows, which no other screen has. */
export const looksLikeMatchup = (texts: string[]) => { const all = flat(texts); return ROWS.filter((r) => all.includes(r)).length >= 2; };
/** Its titles are often missed in the first reading, but not the places in the league under its numbers. */
export const maybeMatchup = (texts: string[]) => texts.some((x) => (x.match(/\b\d{1,2}(ST|ND|RD|TH)\b/g) ?? []).length >= 4);
export const looksLikeGrudge = (texts: string[]) => { const all = flat(texts); return ['GRUDGEMATCH', ...GRUDGE].filter((r) => all.includes(r)).length >= 2; };

/** Who a line names, among some players: «J. EICHEL» or «SPENCER KNIGHT». Undefined when nobody, or more than one. */
function playerIn(text: string, players: Player[]): Player | undefined {
  const [first = '', ...rest] = pieces(text);
  const last = rest.join('');
  if (last.length < 2) return undefined;
  const near = players.flatMap((p) => {
    const [f = '', ...l] = pieces(p.name.replace(/\(.*\)/, ''));
    const own = l.join('');
    const d = distance(last, own) + (first.length === 1 ? Number(first !== f[0]) * 2 : distance(first, f));
    return d <= (own.length >= 6 ? 2 : own.length >= 4 ? 1 : 0) ? [{ p, d }] : [];
  }).sort((a, b) => a.d - b.d);
  return near.length && (near.length === 1 || near[0].d < near[1].d) ? near[0].p : undefined;
}
const title = (s: string) => s.toLowerCase().replace(/(^|[\s.'-])\p{L}/gu, (c) => c.toUpperCase());
function named(texts: string[], players: Player[]): { name: string; player?: Player } {
  const clean = texts.map((x) => x.replace(/[^\p{L}.' -]/gu, '').replace(/\.(?=\S)/g, '. ').trim()).filter((x) => /\p{L}{2}/u.test(x));
  const found = ranked(clean.flatMap((x) => playerIn(x, players)?.id ?? []))[0];
  const player = found && players.find((p) => p.id === found.value);
  return { name: player?.name ?? title(ranked(clean)[0]?.value ?? ''), player };
}

const near = (words: OcrWord[], x: number, y: number, dx: number, dy: number) => words.filter((w) => Math.abs((w.x0 + w.x1) / 2 - x) < dx && Math.abs((w.y0 + w.y1) / 2 - y) < dy);
const digitsOf = (figures: Figure[]) => figures.filter((f) => f.text !== '-').map((f) => f.text).join('');

/** A number by the shape of its figures and, when they are not clear, with what the general reader saw. */
function settle(shape: string, clear: boolean, seen: string[]): { text: string; sure: boolean } {
  const votes = ranked(seen);
  if (shape && (clear || votes.some((v) => v.value === shape))) return { text: shape, sure: true };
  if (votes.length && votes[0].n >= 2 && (votes.length === 1 || votes[0].n > votes[1].n * 2)) return { text: votes[0].value, sure: !shape };
  return { text: shape || votes[0]?.value || '', sure: false };
}

export async function readMatchup(passes: OcrWord[][], players: Player[], read: Reader): Promise<MatchupRead | null> {
  const rows = filled(titles(passes, ROWS), 3);
  if (!rows) return null;
  const words = passes.flat();
  const pitch = (rows[4].y - rows[0].y) / 4;
  // How much the photo leans: from the places of the league, which are read well on both sides.
  const isPlace = (w: OcrWord) => /^\d{1,2}(ST|ND|RD|TH)$/i.test(w.text);
  const leans = rows.slice(0, 4).flatMap((r) => passes.flatMap((p) => {
    const [a, b] = [-0.4, 0.4].map((k) => near(p.filter(isPlace), r.x + k * pitch, r.y + pitch * 0.64, pitch * 0.3, pitch * 0.12)[0]);
    return a && b ? [((b.y0 + b.y1) - (a.y0 + a.y1)) / ((b.x0 + b.x1) - (a.x0 + a.x1))] : [];
  }));
  const slope = leans.length ? median(leans) : 0;
  /** A line beside the middle one: `down` from its title and `w` wide, in rows. */
  const cell = (r: Row, side: number, down: number, w: number, h: number): LineBox => {
    const x = r.x + (side ? 1 : -1) * pitch * (0.2 + w / 2);
    return { x, y: r.y + pitch * down + slope * (x - r.x), w: pitch * w, h: pitch * h, slope };
  };
  const sides = [0, 1] as const;
  const cells = PREVIEW_STATS.flatMap((s, i) => sides.map((side) => ({ s, side, value: cell(rows[i], side, 0.395, 0.62, 0.21), rank: cell(rows[i], side, 0.64, 0.46, 0.17) })));
  const values = read.figures(cells.map((c) => c.value));
  const ranks = read.figures(cells.map((c) => c.rank));
  const rankLines = await read.lines(cells.map((c) => ({ ...c.rank, narrow: true })), '0123456789DHNRST');
  const stats: MatchupRead['stats'] = {};
  const doubts: string[] = [];
  const seenIn = (b: LineBox) => near(words, b.x, b.y, b.w * 0.5, b.h * 0.5).map((w) => w.text.replace(/[|\s]/g, ''));
  cells.forEach(({ s, side, value, rank }, i) => {
    // Three figures and the point always in the same place; after them, the «%».
    const f = values[i], full = s.percent && digitsOf(f.slice(0, 4)) === '1000';
    const used = f.slice(0, full ? 4 : 3), d = digitsOf(used);
    const shape = full ? '100.0%' : /^\d{3}$/.test(d) ? cleanNumber(s.percent, s.percent ? `${d.slice(0, 2)}.${d[2]}` : `${d[0]}.${d.slice(1)}`) ?? '' : '';
    const got = settle(shape, used.every((x) => x.margin > CLEAR), seenIn(value).filter((x) => x.includes('.')).flatMap((x) => cleanNumber(s.percent, x) ?? []));
    // The ending says which one it is: «1ST» is not «7TH».
    const fits = (x: string) => { const m = x.match(/^(\d{1,2})(ST|ND|RD|TH)$/i), n = m && cleanRank(m[1]); return n && m![2].toUpperCase() === ordinalEnding(n) ? [n] : []; };
    const own = ranked([...seenIn(rank), ...rankLines[i].map((r) => r.text.replace(/\s/g, ''))].flatMap(fits));
    const first = digitsOf(ranks[i].slice(0, 2));
    const agrees = own.filter((o) => first.startsWith(String(o.value)))[0];
    const at = agrees ?? own[0];
    if (!got.text || !got.sure) doubts.push(`${s.key}-${side}`);
    if (!at || !(agrees || (own.length === 1 && at.n >= 2))) doubts.push(`${s.key}-${side}-rank`);
    const pair = stats[s.key] ?? [{ value: '' }, { value: '' }];
    pair[side] = { value: got.text, ...(at ? { rank: at.value } : {}) };
    stats[s.key] = pair;
  });

  // The leaders of both teams and their points.
  const last = rows[4];
  const names = sides.map((side) => cell(last, side, 0.325, 0.95, 0.19));
  const points = sides.map((side) => cell(last, side, 0.92, 0.36, 0.21));
  const nameLines = await read.lines(names.map((b) => ({ ...b, narrow: true })), '');
  const figures = read.figures(points);
  const leaders = sides.map((side) => {
    const b = names[side];
    const lines = passes.flatMap((p) => linesOfWords(p)).filter((l) => Math.abs((l.x0 + l.x1) / 2 - b.x) < b.w / 2 && Math.abs(l.y0 + l.h / 2 - b.y) < b.h / 2).map((l) => l.text);
    const who = named([...lines, ...nameLines[side].map((r) => r.text)], players);
    const d = digitsOf(figures[side]);
    const n = settle(/^\d{1,3}$/.test(d) ? d : '', figures[side].every((x) => x.margin > CLEAR), seenIn(points[side]).filter((x) => /^\d{1,3}$/.test(x)));
    if (!who.player) doubts.push(`leader-${side}`);
    if (!n.text || !n.sure) doubts.push(`points-${side}`);
    return { ...who, ...(n.text ? { points: Number(n.text) } : {}) };
  });
  return { stats, leaders: [leaders[0], leaders[1]], doubts };
}

/** The games between both teams this season, the last one and its first star. */
export async function readGrudge(passes: OcrWord[][], players: Player[], read: Reader): Promise<GrudgeRead | null> {
  const found = titles(passes, GRUDGE);
  const [season, score, star] = found;
  // The step from the first title to the second one measures the rest.
  const step = season && score ? score.y - season.y : score && star ? (star.y - score.y) * 0.745 : 0;
  if (!score || step < score.h * 2) return null;
  const words = passes.flat();
  const doubts: string[] = [];
  const pairs = [season ?? { ...score, y: score.y - step }, score].map((r): LineBox => ({ x: r.x, y: r.y + step * 0.41, w: step * 1.3, h: step * 0.46 }));
  const shapes = read.figures(pairs), wide = read.figures(pairs, 'wide');
  const lines = await read.lines(pairs, '0123456789-');
  const [record, last] = pairs.map((b, i) => {
    const pair = (s: string) => s.match(/^(\d{1,2})-(\d{1,2})$/)?.[0];
    const seen = [...near(words, b.x, b.y, b.w * 0.3, b.h * 0.5).map((w) => w.text), ...lines[i].map((r) => r.text.replace(/\s/g, ''))].flatMap((x) => pair(x) ?? []);
    const own = [shapes[i], wide[i]].map((f) => ({ s: pair(f.map((x) => x.text).join('').replace(/-+/g, '-')) ?? '', clear: f.every((x) => x.margin > CLEAR) }));
    // Both letterings are tried: the one the general reader agrees with.
    const best = own.find((o) => o.s && seen.includes(o.s)) ?? own.find((o) => o.s && o.clear) ?? own[0];
    const got = settle(best.s, best.clear && !seen.length, seen);
    if (!got.text || !got.sure) doubts.push(i ? 'last' : 'record');
    return got.text ? (got.text.split('-').map(Number) as [number, number]) : undefined;
  });

  const base = star ?? { ...score, y: score.y + step / 0.745 };
  const tidy = passes.flatMap((p) => linesOfWords(p));
  const nameAt = { x: base.x + step * 1.02, y: base.y + step * 1.1, w: step * 1.6, h: step * 0.3 };
  const [nameLine] = await read.lines([{ ...nameAt, narrow: true }], '');
  const who = named([...tidy.filter((l) => Math.abs(l.y0 + l.h / 2 - nameAt.y) < step * 0.15 && l.x0 > base.x - step * 0.3).map((l) => l.text), ...nameLine.map((r) => r.text)], players);
  if (!who.player) doubts.push('star');
  // Three numbers, each under its name. Which ones depends on the player: a goalie's are not a skater's.
  const columns = [-1.33, -0.04, 1.24].map((k) => base.x + k * step);
  const labelLines = await read.lines(columns.map((x) => ({ x, y: base.y + step * 1.7, w: step * 0.8, h: step * 0.22, narrow: true })), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ%/+-');
  const boxes = columns.map((x): LineBox => ({ x, y: base.y + step * 2.05, w: step * 0.95, h: step * 0.42 }));
  const valueLines = await read.lines(boxes, '0123456789.-+:%');
  const stats = columns.flatMap((x, i) => {
    const label = ranked([...tidy.filter((l) => Math.abs((l.x0 + l.x1) / 2 - x) < step * 0.4 && Math.abs(l.y0 + l.h / 2 - base.y - step * 1.7) < step * 0.12).map((l) => l.text), ...labelLines[i].map((r) => r.text)]
      .map((s) => s.toUpperCase().replace(/[^A-Z%/+ -]/g, '').trim()).filter((s) => s.length >= 1))[0];
    const votes = ranked([...near(words, x, boxes[i].y, step * 0.4, step * 0.2).map((w) => w.text), ...valueLines[i].map((r) => r.text)].map((s) => s.replace(/\s/g, '')).filter((s) => /^[-+]?(\d+|\d*\.\d+|\d+:\d\d)%?$/.test(s)));
    // «.974» loses its point easily.
    const bare = (v: string) => v.replace(/^0?\./, '');
    const best = votes.length ? votes.find((v) => /^0?\./.test(v.value) && bare(v.value) === bare(votes[0].value)) ?? votes[0] : undefined;
    if (!label || label.n < 2 || !best) return [];
    if (votes.filter((v) => bare(v.value) === bare(best.value)).reduce((n, v) => n + v.n, 0) < 2) doubts.push(`star-${i}`);
    return [{ label: label.value, value: best.value }];
  });
  if (!record && !last && !who.player) return null;
  return { record, last, ...(who.name ? { star: { ...who, stats } } : {}), doubts };
}
