import { playsPosition, type Slot } from './analysis';
import { toPosition } from './rosterOcr';
import { isDefense, isGoalie, type Player, type Position } from './types';
import type { LineBox, OcrResult, OcrWord } from './ocr';

/** Slot → player id, as the lines of a team are kept. */
export type Picks = Record<string, string>;

/** Letters that NFD does not take apart, which the photo reader gives as plain ones. */
const plain = (s: string) => s.replace(/[øØ]/g, 'o').replace(/[æÆ]/g, 'ae').replace(/[łŁ]/g, 'l').replace(/[đĐ]/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const pieces = (s: string) => plain(s).replace(/['’]/g, '').split(/[^a-z]+/).filter(Boolean);

export function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** Typos allowed in a surname: none in the short ones, which would pass for each other. */
const slack = (n: number) => (n >= 9 ? 2 : n >= 5 ? 1 : 0);

const rank = (p: Player) => (p.level === 'NHL' ? 100 : 0) + p.overall;
interface Found { p: Player; x: number; y: number; h: number; score: number }
interface Token { s: string; x: number; y: number; h: number }

export const tokensOf = (words: OcrWord[]): Token[] =>
  words.flatMap((w) => pieces(w.text).map((s) => ({ s, x: (w.x0 + w.x1) / 2, y: (w.y0 + w.y1) / 2, h: w.y1 - w.y0 })));

/**
 * The «OVR» of the cards of «Edit Lines», in NHL 27: each player's name has «LW | 82 OVR» under it. The other
 * names on that screen (the one chosen, at the top and on the right) do not.
 */
function cardsOf(words: OcrWord[]): Token[] {
  const cards = words.filter((w) => /[O0]V[R8]$/i.test(w.text)).map((w) => ({ s: 'ovr', x: (w.x0 + w.x1) / 2, y: (w.y0 + w.y1) / 2, h: w.y1 - w.y0 }));
  return cards.length >= 4 ? cards : [];
}
const under = (f: { x: number; y: number; h: number }, c: Token) => c.y - f.y > f.h * 0.7 && c.y - f.y < f.h * 2.4 && Math.abs(c.x - f.x) < f.h * 4;

/**
 * Players of a team whose name is somewhere in the photo ("McDavid", "C. McDavid", "Connor McDavid",
 * also with the first name on the line above), each one once and where he appears first.
 */
export function findPlayers(tokens: Token[], team: Player[], cards: Token[]): Found[] {
  const seen: Found[] = [];
  const names = team.map((p) => { const [first = '', ...last] = pieces(p.name.replace(/\(.*\)/, '')); return { p, first, last: last.join(''), n: last.length }; }).filter((x) => x.last.length >= 2);
  for (let i = 0; i < tokens.length; i++) {
    let best: Found | undefined;
    for (const { p, first, last, n } of names) {
      const run = tokens.slice(i, i + n);
      if (run.length < n || run.some((x) => Math.abs(x.y - run[0].y) > run[0].h)) continue;
      const text = run.map((x) => x.s).join('');
      if (Math.abs(text.length - last.length) > 2) continue;
      const d = distance(text, last);
      if (d > slack(last.length)) continue;
      // What comes before, on the line or just above: his first name or its initial tells two of a surname apart
      const { x, y, h } = tokens[i];
      const before = tokens.filter((o, k) => k !== i && ((Math.abs(o.y - y) < h * 0.7 && o.x < x && x - o.x < h * 12) || (y - o.y > h * 0.5 && y - o.y < h * 2.2 && Math.abs(o.x - x) < h * 6)));
      const whole = before.some((o) => o.s === first), initial = before.some((o) => o.s.length === 1 && o.s === first[0]);
      // Two letters are too little without his first name beside them
      if (last.length <= 3 && !whole && !initial) continue;
      const score = 10 - d * 2 + (whole ? 5 : initial ? 3 : 0);
      const f = { p, x: run.reduce((s, o) => s + o.x, 0) / n, y, h, score };
      // Same surname and nothing to tell them apart: the one who plays more
      if (!best || score > best.score || (score === best.score && rank(p) > rank(best.p))) best = f;
    }
    if (best && (!cards.length || cards.some((c) => under(best!, c)))) seen.push(best);
  }
  const out = new Map<string, Found>();
  for (const f of seen) {
    const old = out.get(f.p.id);
    // The best reading, and the first one on the screen among equals
    if (!old || f.score > old.score || (f.score === old.score && f.y < old.y - f.h)) out.set(f.p.id, f);
  }
  return [...out.values()];
}

/** Players at the same height, from left to right. */
function rowsOf(list: Found[]): Found[][] {
  const rows: Found[][] = [];
  for (const f of [...list].sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(f.y - row[0].y) < Math.max(f.h, row[0].h) * 1.2) row.push(f); else rows.push([f]);
  }
  return rows.map((r) => r.sort((a, b) => a.x - b.x));
}

/** Undoes the tilt of a photo that is not straight: of the small turns, the one that leaves the names in the fewest and flattest rows. */
function level(list: Found[]): Found[] {
  let best = { list, cost: Infinity };
  for (let k = 0; k <= 32; k++) {
    // 0, 0.004, -0.004, 0.008… up to some 4 degrees
    const slope = Math.ceil(k / 2) * 0.004 * (k % 2 ? 1 : -1);
    const turned = list.map((f) => ({ ...f, y: f.y - f.x * slope }));
    const rows = rowsOf(turned);
    const spread = rows.reduce((n, r) => n + r.reduce((m, f) => m + Math.abs(f.y - r[0].y) / f.h, 0), 0) / list.length;
    const cost = rows.length + spread;
    if (cost < best.cost - 0.02) best = { list: turned, cost };
  }
  return best.list;
}

/** The line a photo says it shows, when it shows only one: "Line 2", "2nd pair". */
function lineNumber(words: OcrWord[]): number | undefined {
  const text = words.map((w) => w.text).join(' ').toLowerCase();
  const all = new Set([...text.matchAll(/\b(?:line|pair|pairing)\s*([1-4])\b|\b([1-4])(?:st|nd|rd|th)\s+(?:line|pair)/g)].map((m) => Number(m[1] ?? m[2])));
  return all.size === 1 ? [...all][0] : undefined;
}

const SHAPES = [
  { kind: 'forward', positions: ['LW', 'C', 'RW'] as Position[], lines: 4 },
  { kind: 'defense', positions: ['LD', 'RD'] as Position[], lines: 3 },
  { kind: 'goalie', positions: ['G'] as Position[], lines: 2 },
] as const;
const kindOf = (p: Position) => (isGoalie(p) ? 'goalie' : isDefense(p) ? 'defense' : 'forward');

/**
 * Each player of a line in a spot of it: from left to right when it is whole; when a name is missing, by the
 * columns of the whole lines (`columns`: where each one is), and without them, where he plays.
 */
function placeLine(row: Found[], positions: Position[], columns?: number[]): [Position, Found][] {
  if (row.length === positions.length) return row.map((f, i) => [positions[i], f]);
  if (columns) {
    const at = row.map((f) => columns.reduce((b, x, i) => (Math.abs(x - f.x) < Math.abs(columns[b] - f.x) ? i : b), 0));
    if (new Set(at).size === row.length) return row.map((f, i) => [positions[at[i]], f]);
  }
  const free = [...positions];
  const out: [Position, Found][] = [];
  const take = (f: Found, pos?: Position) => { if (pos) { free.splice(free.indexOf(pos), 1); out.push([pos, f]); } };
  const rest = row.filter((f) => { if (!free.includes(f.p.primaryPosition)) return true; take(f, f.p.primaryPosition); return false; });
  for (const f of rest) take(f, free.find((x) => playsPosition(f.p, x)) ?? free[0]);
  return out;
}

function placeKind(all: Found[], shape: (typeof SHAPES)[number], tokensPos: { pos: Position; x: number; y: number }[], only?: number): Picks {
  const size = shape.positions.length;
  const list = all.filter((f) => kindOf(f.p.primaryPosition) === shape.kind);
  const picks: Picks = {};
  const put = (pos: Position, n: number, f: Found) => { const slot: Slot = `${pos}${n}`; if (n <= shape.lines && !picks[slot]) picks[slot] = f.p.id; };
  const rows = rowsOf(list);
  if (size > 1 && rows.length > 1 && rows.every((r) => r.length === 1)) {
    // A list with one player a row. Its position beside him, when it is there, counts the lines by itself.
    const label = (f: Found) => tokensPos.find((x) => shape.positions.includes(x.pos) && Math.abs(x.y - f.y) < f.h)?.pos;
    if (rows.every(([f]) => label(f))) {
      const n: Partial<Record<Position, number>> = {};
      for (const [f] of rows) { const pos = label(f)!; n[pos] = (n[pos] ?? 0) + 1; put(pos, only && rows.length <= size ? only : n[pos]!, f); }
      return picks;
    }
    for (let i = 0; i * size < rows.length; i++) placeLine(rows.slice(i * size, (i + 1) * size).flat(), shape.positions).forEach(([pos, f]) => put(pos, only && rows.length <= size ? only : i + 1, f));
    return picks;
  }
  if (size === 1) { rows.flat().forEach((f, i) => put('G', i + 1, f)); return picks; }
  // More than a line at the same height: lines side by side
  const lines = rows.flatMap((r) => Array.from({ length: Math.ceil(r.length / size) }, (_, i) => r.slice(i * size, (i + 1) * size)));
  const whole = rows.every((r) => r.length <= size) ? lines.filter((r) => r.length === size) : [];
  const columns = whole.length ? shape.positions.map((_, i) => whole.reduce((s, r) => s + r[i].x, 0) / whole.length) : undefined;
  lines.forEach((r, i) => placeLine(r, shape.positions, columns).forEach(([pos, f]) => put(pos, only && lines.length === 1 ? only : i + 1, f)));
  return picks;
}

export interface LinesRead {
  mine: Picks; theirs: Picks;
  /** Where the overall of each player is, on the screens that show it */
  overalls: { id: string; box: LineBox }[];
}
/** Characters of «LW | 82 OVR». */
export const OVERALL_CHARACTERS = '0123456789CDGLORVW| ';
/** The overall that most readings of a card agree on. */
export function overallOf(reads: OcrResult[]): number | undefined {
  const votes = new Map<number, number>();
  for (const r of reads) {
    const m = r.text.replace(/\s/g, '').match(/(\d\d)[O0]VR?$/);
    if (m && Number(m[1]) >= 40) votes.set(Number(m[1]), (votes.get(Number(m[1])) ?? 0) + 1);
  }
  const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
  return first && first[1] >= 2 && first[1] > (second?.[1] ?? 0) ? first[0] : undefined;
}

/** The lines of either team, or both, that a photo shows. A side with only a loose name or two is a coincidence. */
export function parseLines(words: OcrWord[], mine: Player[], theirs: Player[]): LinesRead {
  const tokens = tokensOf(words);
  const cards = cardsOf(words);
  let a = findPlayers(tokens, mine, cards), b = findPlayers(tokens, theirs, cards);
  // One name that is on both teams goes to the team with more names in the photo
  const same = (f: Found, g: Found) => Math.abs(f.x - g.x) < f.h && Math.abs(f.y - g.y) < f.h;
  const [more, less] = a.length >= b.length ? [a, b] : [b, a];
  const own = less.filter((f) => !more.some((g) => same(f, g) && g.score >= f.score));
  const loose = more.length >= 3 && own.length < 3 ? [] : own;
  if (more === a) b = loose; else a = loose;
  const codes = words.flatMap((w) => { const pos = toPosition(w.text); return pos ? [{ pos, x: (w.x0 + w.x1) / 2, y: (w.y0 + w.y1) / 2 }] : []; });
  const only = lineNumber(words);
  const place = (found: Found[]) => { const list = found.length > 3 ? level(found) : found; return Object.assign({}, ...SHAPES.map((s) => placeKind(list, s, codes, only))) as Picks; };
  const overalls = cards.length ? [...a, ...b].map((f) => {
    // The height of the name varies with the reading; the cards' own text is steadier.
    const below = cards.filter((c) => under(f, c)), y = below.map((c) => c.y).sort((p, q) => p - q)[Math.floor(below.length / 2)];
    return { id: f.p.id, box: { x: f.x, y, w: f.h * 8, h: f.h * 1.05 } };
  }) : [];
  return { mine: place(a), theirs: place(b), overalls };
}

/** What a new photo adds: its spots win, and nobody is in two. */
export function mergePicks(old: Picks, add: Picks): Picks {
  const ids = new Set(Object.values(add));
  return { ...Object.fromEntries(Object.entries(old).filter(([, id]) => !ids.has(id))), ...add };
}
