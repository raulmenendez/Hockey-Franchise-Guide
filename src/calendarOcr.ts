/**
 * The calendar of Franchise Mode in NHL 27: a month from Sunday to Saturday with a big number in each
 * square, the rival's logo and, under it, the result («5-3 L | VS»). The scores are small, so the
 * squares are found first, from the big numbers, and then each score is read on its own.
 */
import type { LineBox, OcrResult, OcrWord } from './ocr';

export interface CalendarGrid {
  /** Year and month (0–11) shown. */
  year: number;
  month: number;
  /** Where the top right corner of a square is (column, row): the big number leans on it. */
  at: (col: number, row: number) => { x: number; y: number };
  /** Big numbers that fall in place. */
  hits: number;
}
export interface CalendarScore { date: string; mine: number; theirs: number; ot: boolean; away?: boolean; raw: string; /** Most of its readings agree */ sure?: boolean }

const COLS = 7, ROWS = 6;
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** The day in a square: the first row holds day 1. */
export function dayAt(g: { year: number; month: number }, col: number, row: number): string {
  const lead = new Date(Date.UTC(g.year, g.month, 1)).getUTCDay();
  return iso(new Date(Date.UTC(g.year, g.month, 1 - lead + row * COLS + col)));
}

/** Does a reading of the photo look like this screen? Its texts, scores with the side of the rink, or games to play («VS OTT»). */
export function looksLikeCalendar(texts: string[]): boolean {
  const all = texts.join('\n').toLowerCase();
  const scores = all.match(/\d\s*[-–—]?\s*\d\s*[wl]\w*\s*\|\s*(vs|@)/g) ?? [];
  const clues = [/mode\s+calendar/, /pro\s*scouts/, /club\s*events/, /pre-?\s*season\s*game/, /franchise\s*overview/, /nhl\s*standings/, /\bsun\b.{0,12}\bmon\b.{0,12}\btue\b/];
  const coming = new Set(all.match(/(\bvs|@) ?[a-z]{3}\b/g));
  return scores.length >= 2 || coming.size >= 4 || clues.filter((c) => c.test(all)).length >= 2;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** The month on show («SEPTEMBER 2026»). The date of the save on the right has a day in the middle («DECEMBER 17, 2026»). */
function shownMonths(passes: OcrWord[][]): Set<number> {
  const out = new Set<number>();
  for (const words of passes) {
    for (const w of words) {
      const m = MONTHS.indexOf(w.text.toLowerCase().replace(/[^a-z]/g, ''));
      if (m < 0) continue;
      const h = w.y1 - w.y0;
      const next = words.filter((x) => x.x0 >= w.x1 - h && Math.abs((x.y0 + x.y1) / 2 - (w.y0 + w.y1) / 2) < h).sort((a, b) => a.x0 - b.x0)[0];
      if (next && /^20\d\d$/.test(next.text)) out.add(m);
    }
  }
  return out;
}

/** Least squares: the values of `f` that best give each `v` from its `row`. */
function solve(rows: number[][], v: number[]): number[] | null {
  const n = rows[0].length;
  const m = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)), rows.reduce((s, r, k) => s + r[i] * v[k], 0)]);
  for (let i = 0; i < n; i++) {
    const p = m.slice(i).reduce((best, r, k) => (Math.abs(r[i]) > Math.abs(m[best][i]) ? i + k : best), i);
    if (Math.abs(m[p][i]) < 1e-9) return null;
    [m[i], m[p]] = [m[p], m[i]];
    for (let k = 0; k < n; k++) if (k !== i) { const f = m[k][i] / m[i][i]; for (let j = i; j <= n; j++) m[k][j] -= f * m[i][j]; }
  }
  return m.map((r, i) => r[n] / r[i]);
}

interface Mark { x: number; y: number; h: number; n: number }
interface Spot { mark: Mark; col: number; row: number }

/** The squares of the month: the place and size that put the most big numbers where that month has them. */
function fit(marks: Mark[], year: number, month: number): CalendarGrid | null {
  const places = new Map<number, [number, number][]>();
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const n = Number(dayAt({ year, month }, col, row).slice(8));
    places.set(n, [...(places.get(n) ?? []), [col, row]]);
  }
  const spots = marks.flatMap((mark) => (places.get(mark.n) ?? []).map(([col, row]): Spot => ({ mark, col, row })));
  let best: { spots: Spot[]; hits: number } = { spots: [], hits: 0 };
  // Two numbers in different rows and columns give the size; the screen is wider than tall and nearly straight.
  for (const a of spots) for (const b of spots) {
    if (b.col - a.col < 2 || a.row === b.row) continue;
    const w = (b.mark.x - a.mark.x) / (b.col - a.col), h = (b.mark.y - a.mark.y) / (b.row - a.row);
    if (h < a.mark.h * 1.4 || h > a.mark.h * 4 || w / h < 1.1 || w / h > 2.4) continue;
    const hit = spots.filter((s) => Math.abs(a.mark.x + (s.col - a.col) * w - s.mark.x) < w * 0.22 && Math.abs(a.mark.y + (s.row - a.row) * h - s.mark.y) < h * 0.22);
    const hits = new Set(hit.map((s) => s.row * COLS + s.col)).size;
    if (hits > best.hits) best = { spots: hit, hits };
  }
  if (best.hits < 8) return null;
  // With all of them, the photo may be taken at an angle. A second go leaves out the ones far from their place.
  let kept = best.spots;
  let at: CalendarGrid['at'] | null = null;
  for (let go = 0; go < 2; go++) {
    const rows = kept.map((s) => [1, s.col, s.row, s.col * s.row]);
    const X = solve(rows, kept.map((s) => s.mark.x)), Y = solve(rows, kept.map((s) => s.mark.y));
    if (!X || !Y) return null;
    const place = (col: number, row: number) => ({ x: X[0] + X[1] * col + X[2] * row + X[3] * col * row, y: Y[0] + Y[1] * col + Y[2] * row + Y[3] * col * row });
    at = place;
    const near = spots.filter((s) => { const p = place(s.col, s.row); return Math.hypot(p.x - s.mark.x, p.y - s.mark.y) < s.mark.h * 0.35; });
    if (new Set(near.map((s) => s.row * COLS + s.col)).size >= 8) kept = near;
  }
  return { year, month, at: at!, hits: new Set(kept.map((s) => s.row * COLS + s.col)).size };
}

/**
 * The squares of the month, from the numbers of several readings of the photo. `season` is the year it
 * starts in. Without the title, the month is the one whose numbers fit best: more than one when they fit the
 * same (September and December may start on the same day of the week), for the games to tell.
 */
export function findGrids(passes: OcrWord[][], season: number): CalendarGrid[] {
  const marks: Mark[] = [];
  for (const w of passes.flat()) {
    const n = /^\d{1,2}$/.test(w.text) ? Number(w.text) : 0;
    if (n < 1 || n > 31 || w.x1 - w.x0 < (w.y1 - w.y0) * 0.5) continue;
    // The same number in several readings counts once.
    if (!marks.some((m) => m.n === n && Math.hypot(m.x - w.x1, m.y - w.y0) < m.h * 0.3)) marks.push({ x: w.x1, y: w.y0, h: w.y1 - w.y0, n });
  }
  const shown = shownMonths(passes);
  const months = [8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6].filter((m) => !shown.size || shown.has(m));
  const grids = months.flatMap((m) => fit(marks, m >= 8 ? season : season + 1, m) ?? []).sort((a, b) => b.hits - a.hits);
  return grids.filter((g) => g.hits >= grids[0].hits - 1);
}

/** Where the score of each square is, row by row. */
export function scoreBoxes(g: CalendarGrid): (LineBox & { date: string })[] {
  const out: (LineBox & { date: string })[] = [];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const right = g.at(col, row), left = g.at(col - 1, row), below = g.at(col, row + 1);
    const w = right.x - left.x, h = below.y - right.y;
    const slope = (right.y - left.y) / w;
    out.push({
      date: dayAt(g, col, row), slope, w: w * 0.62, h: h * 0.27,
      x: left.x + w * 0.49 + (below.x - right.x) * 0.72, y: left.y + slope * w * 0.49 + h * 0.72,
    });
  }
  return out;
}

export const SCORE_CHARACTERS = '0123456789-WLOTSV|@ ';
/** «5-3 L | VS»: the winner's goals always go first and the letter says who won. The readings of a square vote. */
export function parseScore(date: string, reads: OcrResult[]): CalendarScore | null {
  const votes = new Map<string, { score: CalendarScore; weight: number; n: number }>();
  for (const r of reads) {
    // The O of «4-3 OTW» and «4-3 SOL» may be read as a zero.
    const m = r.text.replace(/\s+/g, ' ').replace(/0(?=T)/g, 'O').replace(/S0L/g, 'SOL').replace(/S0W/g, 'SOW').match(/(\d{1,2}) ?- ?(\d{1,2}) ?((?:OT|SO)? ?[WL](?:OT|SO)?|OTL|SOL)(.*)$/);
    if (!m) continue;
    const hi = Number(m[1]), lo = Number(m[2]);
    if (hi <= lo || hi > 15) continue;
    const won = m[3].includes('W');
    const away = m[4].includes('@') ? true : m[4].includes('V') ? false : undefined;
    const score = { date, mine: won ? hi : lo, theirs: won ? lo : hi, ot: hi - lo === 1 && /OT|SO/.test(m[3]), away, raw: r.text };
    const key = `${score.mine}-${score.theirs}`;
    const was = votes.get(key);
    votes.set(key, { score: { ...score, ot: score.ot || !!was?.score.ot, away: was?.score.away ?? away }, weight: (was?.weight ?? 0) + r.confidence + 20, n: (was?.n ?? 0) + 1 });
  }
  const [first, second] = [...votes.values()].sort((a, b) => b.weight - a.weight);
  return first ? { ...first.score, sure: first.n >= 2 && first.weight > 2 * (second?.weight ?? 0) } : null;
}

/** The scores of a month. The ones whose readings do not agree are read again, a little higher and lower. */
export async function readScores(grid: CalendarGrid, read: (boxes: LineBox[]) => Promise<OcrResult[][]>): Promise<CalendarScore[]> {
  const boxes = scoreBoxes(grid);
  const reads = await read(boxes);
  const doubts = boxes.map((_, i) => i).filter((i) => parseScore(boxes[i].date, reads[i])?.sure === false);
  for (const [dy, size] of doubts.length ? [[0, 1.25], [-0.08, 1.1], [0.08, 1.1]] : []) {
    const again = await read(doubts.map((i) => ({ ...boxes[i], y: boxes[i].y + dy * boxes[i].h, h: boxes[i].h * size })));
    doubts.forEach((i, k) => reads[i].push(...again[k]));
  }
  return boxes.flatMap((b, i) => parseScore(b.date, reads[i]) ?? []);
}

/** A game still to play, as its square says it: «VS OTT» or «@ OTT». */
export interface CalendarGame { date: string; rival: string; /** Undefined when the side was not clear */ away?: boolean; /** Its readings agree */ sure: boolean; raw: string }
export const RIVAL_CHARACTERS = '@ABCDEFGHIJKLMNOPQRSTUVWXYZ ';

/** Other ways the abbreviation of a team may be written. */
const ALIASES: Record<string, string> = { NJ: 'NJD', TB: 'TBL', LA: 'LAK', SJ: 'SJS', WAS: 'WSH', UTH: 'UTA', VEG: 'VGK', CLB: 'CBJ', MON: 'MTL', NAS: 'NSH', CAL: 'CGY' };
const apart = (a: string, b: string) => [...a].filter((c, i) => c !== b[i]).length;

/** The rival of a square with no score. The readings vote: a team one letter away from what was read counts for less. */
export function parseRival(date: string, reads: OcrResult[], abbrs: string[]): CalendarGame | null {
  const votes = new Map<string, { weight: number; exact: number }>();
  let home = 0, away = 0;
  for (const r of reads) {
    const s = r.text.toUpperCase().replace(/[^A-Z@]/g, '');
    const known = [...abbrs, ...Object.keys(ALIASES)].filter((x) => s.length > x.length && s.endsWith(x)).sort((a, b) => b.length - a.length)[0];
    const near = known || s.length < 4 ? [] : abbrs.filter((x) => apart(x, s.slice(-3)) === 1);
    const team = known ? ALIASES[known] && !abbrs.includes(known) ? ALIASES[known] : known : near.length === 1 ? near[0] : undefined;
    if (!team || !abbrs.includes(team)) continue;
    const before = s.slice(0, -(known ?? team).length);
    if (/[VS]/.test(before)) home++; else away++;
    const was = votes.get(team);
    votes.set(team, { weight: (was?.weight ?? 0) + (r.confidence + 20) * (known ? 1 : 0.4), exact: (was?.exact ?? 0) + (known ? 1 : 0) });
  }
  const [first, second] = [...votes].sort((a, b) => b[1].weight - a[1].weight);
  if (!first) return null;
  const side = home === away ? undefined : away > home;
  return { date, rival: first[0], away: side, sure: side !== undefined && first[1].exact >= 2 && first[1].weight > 2 * (second?.[1].weight ?? 0), raw: reads[0].text };
}

/** The games still to play of a month: the squares with something written that is not a score. */
export async function readRivals(grid: CalendarGrid, scores: CalendarScore[], abbrs: string[], read: (boxes: LineBox[]) => Promise<OcrResult[][]>): Promise<CalendarGame[]> {
  const boxes = scoreBoxes(grid).filter((b) => !scores.some((s) => s.date === b.date));
  const reads = await read(boxes);
  return boxes.flatMap((b, i) => parseRival(b.date, reads[i], abbrs) ?? []);
}
