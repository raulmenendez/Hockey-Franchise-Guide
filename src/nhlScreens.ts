/**
 * Screens of Franchise Mode in NHL 27 whose texts are too small, or too scattered, to be read in one go:
 * the standings beside the calendar, Box Scores and the hub with the next game. The names found all
 * over the photo say where each number is, and then each number is read on its own.
 */
import type { LineBox, OcrResult, OcrWord } from './ocr';
import type { Figure, Lettering } from './gameDigits';
import { nickname, type LeagueTeam } from './league';

/** How the lines of a photo are read: letters with the general reader, the game's narrow numbers by their shape. */
export interface Reader { lines: (boxes: LineBox[], characters: string) => Promise<OcrResult[][]>; figures: (boxes: LineBox[], lettering?: Lettering) => Figure[][] }
/** Who a team plays on a day, when there is a calendar, and whether that rival is at home. */
export type Opponent = (day: string, abbr: string) => { abbr: string; home: boolean } | undefined;
export interface TeamRecord { abbr: string; w: number; l: number; otl: number; sure: boolean }
/** `goals`: the visitor's and the home team's, missing when they were not read · `sure`: every figure was clear. */
export interface BoxGame { date: string; away: string; home: string; goals?: [number, number]; sure: boolean; ot: boolean }

const mid = (w: OcrWord) => ({ x: (w.x0 + w.x1) / 2, y: (w.y0 + w.y1) / 2, h: w.y1 - w.y0 });
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const total = (r: { w: number; l: number; otl: number }) => r.w + r.l + r.otl;

/** The line that best follows some points, as a function; flat when there are too few. */
function line(points: [number, number][]): (at: number) => number {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n;
  const sxx = points.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  const slope = n > 1 && sxx ? points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx : 0;
  return (at) => my + slope * (at - mx);
}

/** Groups of values with no gap wider than `gap`. */
function groups<T>(list: T[], value: (x: T) => number, gap: number): T[][] {
  const out: T[][] = [];
  for (const x of [...list].sort((a, b) => value(a) - value(b))) {
    const last = out[out.length - 1];
    if (last && value(x) - value(last[last.length - 1]) <= gap) last.push(x);
    else out.push([x]);
  }
  return out;
}

const upper = (s: string) => s.normalize('NFD').replace(/0/g, 'O').replace(/[^A-Za-z]/g, '').toUpperCase();
/** Same word, or with one wrong letter when it is long. */
function alike(a: string, b: string) {
  if (a === b) return true;
  return b.length >= 6 && a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
}
/** Teams by the last word of their nickname («JACKETS», «LEAFS»): no two share it. */
export function nicknames(words: OcrWord[], teams: LeagueTeam[]) {
  const names = teams.map((t) => ({ abbr: t.abbr, name: upper(nickname(t).split(' ').pop()!) }));
  return words.flatMap((w) => {
    const text = upper(w.text);
    const t = text.length >= 4 && names.find((n) => alike(text, n.name));
    return t ? [{ abbr: t.abbr, ...mid(w), x0: w.x0, x1: w.x1 }] : [];
  });
}

const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** The day of the save: «DECEMBER 17, 2026» or «12/17/2026», if most readings of the photo agree. */
export function saveDate(texts: string[], season: number): string | undefined {
  const votes = new Map<string, number>();
  const add = (y: number, m: number, d: number) => {
    if (d < 1 || d > 31 || m < 1 || m > 12 || y !== (m >= 9 ? season : season + 1)) return;
    votes.set(iso(y, m, d), (votes.get(iso(y, m, d)) ?? 0) + 1);
  };
  for (const text of texts) {
    for (const m of text.toLowerCase().matchAll(new RegExp(`(${FULL.join('|')})\\s+(\\d{1,2})\\s*[,.]?\\s*(20\\d\\d)`, 'g'))) add(Number(m[3]), FULL.indexOf(m[1]) + 1, Number(m[2]));
    for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/g)) add(Number(m[3]), Number(m[1]), Number(m[2]));
  }
  const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
  return first && (!second || first[1] > second[1]) ? first[0] : undefined;
}

/** «15-17-2» from its figures: sure when each one is clearly that one, or another reading of the photo says the same. */
function recordOf(figures: Figure[], others: string[] = []): { w: number; l: number; otl: number; sure: boolean } | null {
  // A dash broken in two is still one.
  const text = figures.map((f) => f.text).join('').replace(/-+/g, '-');
  const m = text.match(/^(\d{1,2})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const [w, l, otl] = m.slice(1).map(Number);
  return w + l + otl > 84 ? null : { w, l, otl, sure: figures.every((f) => f.margin > CLEAR) || others.includes(text) };
}
/** From here on, a figure is clearly one and not another. */
export const CLEAR = 0.01;

/**
 * Records under a team's nickname («BLACKHAWKS», and below it «15-17-2»): the hub and the side of the calendar.
 * «LAST 10: 3-6-1» is not one.
 */
export function recordsUnderNames(passes: OcrWord[][], teams: LeagueTeam[], read: Reader): TeamRecord[] {
  const found = new Map<string, { box: LineBox; texts: string[]; far: number }>();
  for (const words of passes) {
    const names = nicknames(words, teams);
    words.forEach((w) => {
      if (!/^\D?\d{1,2}-\d{1,2}-\d{1,2}\D?$/.test(w.text)) return;
      const c = mid(w);
      if (words.some((x) => /^10|last/i.test(x.text) && Math.abs(mid(x).y - c.y) < c.h && x.x1 <= w.x0 + c.h && w.x0 - x.x1 < c.h * 3)) return;
      const above = names.filter((n) => n.y < c.y && c.y - n.y < Math.max(n.h, c.h) * 3 && n.x0 < w.x1 && n.x1 > w.x0).sort((a, b) => b.y - a.y)[0];
      if (!above) return;
      const was = found.get(above.abbr);
      if (was && Math.abs(was.box.y - c.y) > c.h) return;
      const x0 = Math.min(w.x0, was ? was.box.x - was.box.w / 2 + c.h : Infinity), x1 = Math.max(w.x1, was ? was.box.x + was.box.w / 2 - c.h : 0);
      found.set(above.abbr, { box: { x: (x0 + x1) / 2, y: c.y, w: x1 - x0 + 2 * c.h, h: Math.max(c.h * 1.7, was?.box.h ?? 0) }, texts: [...(was?.texts ?? []), w.text], far: 0 });
    });
  }
  const list = [...found];
  const reads = read.figures(list.map(([, f]) => f.box));
  return list.flatMap(([abbr, f], i) => { const r = recordOf(reads[i], f.texts); return r ? [{ abbr, ...r }] : []; });
}

/**
 * The standings beside the calendar: a list of nicknames and, on the right, GP W L OTL PTS. The games and
 * the points must agree with the other three, so each row is the record that most of its readings support.
 */
export function readStandingsList(passes: OcrWord[][], teams: LeagueTeam[], read: Reader): TeamRecord[] {
  const names = passes.flatMap((p) => nicknames(p, teams));
  const rows = [...new Set(names.map((n) => n.abbr))].map((abbr) => {
    const own = names.filter((n) => n.abbr === abbr);
    return { abbr, x: median(own.map((n) => n.x1)), y: median(own.map((n) => n.y)) };
  }).sort((a, b) => a.y - b.y);
  if (rows.length < 4) return [];
  const pitch = median(rows.slice(1).map((r, i) => r.y - rows[i].y));
  const h = median(names.map((n) => n.h));
  const digits = passes.flat().filter((w) => /^\d{1,2}$/.test(w.text) && w.y1 - w.y0 < pitch).map((w) => ({ n: w.text, ...mid(w) }));
  // Each number belongs to the row beside it. A photo taken from one side makes the rows lean, and not all the
  // same: the lean of the first and of the last one that leave the most numbers on a row.
  const y0 = rows[0].y, span = rows[rows.length - 1].y - y0;
  const rowOfDigit = (d: { x: number; y: number }, top: number, bottom: number) => {
    let row = rows[0], off = Infinity;
    for (const r of rows) {
      const o = Math.abs(r.y + (top + (bottom - top) * ((r.y - y0) / span)) * (d.x - r.x) - d.y);
      if (d.x > r.x && o < off) { row = r; off = o; }
    }
    return { row, off };
  };
  let lean = { top: 0, bottom: 0, score: -1 };
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
    const top = i * 0.005, bottom = j * 0.005;
    const near = digits.reduce((sum, d) => sum + Math.max(0, 1 - (rowOfDigit(d, top, bottom).off / (pitch * 0.35)) ** 2), 0);
    const score = near * (1 - (Math.abs(top) + Math.abs(bottom)) * 0.5);
    if (score > lean.score) lean = { top, bottom, score };
  }
  const slopeAt = (y: number) => lean.top + (lean.bottom - lean.top) * ((y - y0) / span);
  const cells = digits.flatMap((d) => { const { row, off } = rowOfDigit(d, lean.top, lean.bottom); return off < pitch * 0.35 ? [{ ...d, row }] : []; });
  if (cells.length < rows.length) return [];
  // The five columns are evenly spaced. The one of a single figure is often missed, so its place comes from the others;
  // a photo that leans moves them a little row by row.
  const middle = median(rows.map((r) => r.y));
  let drift = 0, together = -1;
  for (let i = -24; i <= 24; i++) {
    const k = i * 0.005, xs = cells.map((d) => d.x - k * (d.row.y - middle));
    let close = 0;
    for (let p = 0; p < xs.length; p++) for (let q = p + 1; q < xs.length; q++) close += Math.max(0, 1 - Math.abs(xs[p] - xs[q]) / (h * 0.5));
    if (close * (1 - Math.abs(k)) > together) { together = close * (1 - Math.abs(k)); drift = k; }
  }
  const upright = (d: { x: number; row: { y: number } }) => d.x - drift * (d.row.y - middle);
  const seen = groups(cells, upright, h * 0.5).filter((g) => new Set(g.map((d) => d.row.abbr)).size >= 2).map((g) => ({ n: g.length, x: median(g.map(upright)) }));
  const layouts: { x0: number; step: number; n: number }[] = [];
  for (const a of seen) for (const b of seen) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 5; j++) {
    const step = (b.x - a.x) / (j - i), x0 = a.x - i * step;
    if (step < h * 1.6 || step > h * 2.8) continue;
    const n = seen.filter((g) => [0, 1, 2, 3, 4].some((k) => Math.abs(x0 + k * step - g.x) < step * 0.15)).reduce((sum, g) => sum + g.n, 0);
    if (!layouts.some((l) => Math.abs(l.x0 - x0) < step * 0.2 && Math.abs(l.step - step) < step * 0.05 && l.n >= n)) layouts.push({ x0, step, n });
  }
  const most = Math.max(0, ...layouts.map((l) => l.n));
  const tried = layouts.filter((l) => l.n >= most * 0.85).sort((a, b) => b.n - a.n).slice(0, 6).map(({ x0, step }) => {
    const at = [0, 1, 2, 3, 4].map((k) => (y: number) => x0 + k * step + drift * (y - middle));
    const strips = rows.map((r): LineBox => {
      const from = at[0](r.y) - step * 0.6, to = at[4](r.y) + step * 0.6, x = (from + to) / 2;
      return { x, y: r.y + slopeAt(r.y) * (x - r.x), w: to - from, h: Math.min(h * 1.6, pitch * 0.95), slope: slopeAt(r.y) };
    });
    const columnOf = (x: number, y: number) => { const i = at.findIndex((f) => Math.abs(f(y) - x) < step * 0.4); return i < 0 ? null : i; };
    const votes = rows.map(() => at.map(() => new Map<number, number>()));
    const vote = (row: number, col: number | null, n: number, weight = 1) => { if (col !== null && n <= 168) votes[row][col].set(n, (votes[row][col].get(n) ?? 0) + weight); };
    for (const c of cells) vote(rows.indexOf(c.row), columnOf(c.x, c.row.y), Number(c.n));
    // The figures by their shape count more: the general reader mixes up these narrow ones.
    read.figures(strips).forEach((figures, i) => at.forEach((f, k) => {
      const own = figures.filter((x) => columnOf(x.x, rows[i].y) === k && x.text !== '-').map((x) => x.text).join('');
      if (/^\d{1,2}$/.test(own)) vote(i, k, Number(own), 6);
    }));
    const solve = (v: Map<number, number>[]) => {
      const all = v.map((x) => [...x.values()].reduce((s, n) => s + n, 0));
      let best = { w: 0, l: 0, otl: 0, support: 0, columns: 0 }, second = 0;
      for (let w = 0; w <= 84; w++) for (let l = 0; w + l <= 84; l++) for (let otl = 0; otl <= 30 && w + l + otl <= 84; otl++) {
        const got = [w + l + otl, w, l, otl, 2 * w + otl].map((n, k) => (v[k].get(n) ?? 0) / (all[k] || 1));
        const support = got.reduce((s, x) => s + x, 0);
        if (support > best.support) { second = best.support; best = { w, l, otl, support, columns: got.filter((x) => x > 0.5).length }; } else if (support > second) second = support;
      }
      return { ...best, margin: best.support - second };
    };
    const found = rows.map((r, i) => ({ abbr: r.abbr, ...solve(votes[i]) }));
    return { found, support: found.reduce((s, r) => s + r.support, 0) };
  });
  const best = tried.sort((a, b) => b.support - a.support)[0];
  // Sure when nearly every column says so and no other record comes close.
  return (best?.found ?? []).flatMap((s) => (s.columns < 3 ? [] : [{ abbr: s.abbr, w: s.w, l: s.l, otl: s.otl, sure: s.columns >= 4 && s.margin >= 0.25 }]));
}

/** Does it look like that list, on its own or beside something else? Its title, or the headings of its columns. */
export const looksLikeStandingsList = (texts: string[]) => texts.some((t) => /team\s+standings/i.test(t) || /\bL\s+OTL\s+PTS\b/i.test(t));

/** Does a reading look like Box Scores? Its title or its tab, or many cards: who scored the winner, or records and scores. */
export const looksLikeBoxScores = (texts: string[]) => texts.some((t) => /box\s+scores|entire\s+league/i.test(t) || (t.match(/\bGW[EG]\b/g) ?? []).length >= 3
  || ((t.match(/\b\d{1,2}-\d{1,2}-\d{1,2}\b/g) ?? []).length >= 6 && (t.match(/(?<![\d-])\d{1,2}-\d{1,2}(?![\d-])/g) ?? []).length >= 2));
/** Does it look like the hub, with the next game? */
export const looksLikeHub = (texts: string[]) => {
  const all = texts.join('\n');
  return [/projected\s+goalies/i, /matchup/i, /team\s+leaders/i, /penalty\s+kill/i, /goals\s+(for|against)\s+per/i].filter((c) => c.test(all)).length >= 2;
};

/**
 * Box Scores: a card for each game, the visitor on the left and the home team on the right, each with its
 * record after the game, under the day it was played. The records make the standings and the games, the results of the league.
 */
export async function readBoxScores(passes: OcrWord[][], teams: LeagueTeam[], season: number, read: Reader, opponent?: Opponent, /** Last day it can be about */ last?: string): Promise<{ records: TeamRecord[]; games: BoxGame[] }> {
  const abbrs = new Set(teams.map((t) => t.abbr));
  const seen = passes.flat().filter((w) => abbrs.has(w.text.toUpperCase())).map((w) => ({ abbr: w.text.toUpperCase(), ...mid(w) }));
  if (seen.length < 4) return { records: [], games: [] };
  const h = median(seen.map((s) => s.h));
  // The names stand in rows and columns: where some were read, the rest are known.
  const rows = groups(seen, (s) => s.y, h * 0.6), cols = groups(seen, (s) => s.x, h * 1.2);
  const rowAt = rows.map((g) => line(g.map((s) => [s.x, s.y]))), colAt = cols.map((g) => line(g.map((s) => [s.y, s.x])));
  const places = rowAt.flatMap((fy, row) => colAt.map((fx, col) => {
    const y0 = fy(median(cols[col].map((s) => s.x))), x = fx(y0), y = fy(x);
    return { row, col, x, y };
  }));
  const names = await read.lines(places.map((p) => ({ x: p.x, y: p.y, w: h * 4.4, h: h * 1.5, narrow: true })), '');
  const cells = places.flatMap((p, i) => {
    const votes = new Map<string, number>();
    const near = seen.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) < h).map((s) => s.abbr);
    for (const a of [...near, ...names[i].map((r) => upper(r.text))]) if (abbrs.has(a)) votes.set(a, (votes.get(a) ?? 0) + 1);
    const best = [...votes].sort((a, b) => b[1] - a[1])[0];
    return best ? [{ ...p, abbr: best[0] }] : [];
  });
  // The days: «DEC 15» above the first card of each.
  const days = passes.flatMap((words) => words.flatMap((w) => {
    const month = FULL.findIndex((m) => m.slice(0, 3) === w.text.toLowerCase()) + 1;
    const c = mid(w);
    const next = month && words.find((x) => /^\d{1,2}$/.test(x.text) && x.x0 >= w.x1 - c.h * 0.5 && x.x0 - w.x1 < c.h * 2 && Math.abs(mid(x).y - c.y) < c.h);
    return next ? [{ date: iso(month >= 9 ? season : season + 1, month, Number(next.text)), x: w.x0 }] : [];
  }));
  const allDays = groups(days, (d) => d.x, h * 2).map((g) => {
    const count = new Map<string, number>();
    g.forEach((d) => count.set(d.date, (count.get(d.date) ?? 0) + 1));
    return { x: median(g.map((d) => d.x)), date: [...count].sort((a, b) => b[1] - a[1])[0][0] };
  });
  // A day months ahead of the rest is another text or a misread month: it must not date the cards beside it.
  const likely = allDays.filter((d) => !last || d.date <= last);
  const dayGroups = likely.length ? likely : allDays;
  const dayAt = (x: number) => dayGroups.filter((d) => d.x < x + h * 2).pop()?.date;
  // A name that no reading gives: the calendar knows who the other team of its card played that day.
  if (opponent) for (const p of places.filter((x) => !cells.some((c) => c.row === x.row && c.col === x.col))) {
    const beside = cells.filter((c) => c.row === p.row && Math.abs(c.x - p.x) > h * 9 && Math.abs(c.x - p.x) < h * 18);
    const abbr = beside.flatMap((c) => {
      const day = dayAt(Math.min(c.x, p.x)), other = day && opponent(day, c.abbr);
      return other && other.home === p.x > c.x && !cells.some((x) => x.row === p.row && x.abbr === other.abbr && Math.abs(x.x - c.x) < h * 18) ? [other.abbr] : [];
    })[0];
    if (abbr) cells.push({ ...p, abbr });
  }
  const reads = read.figures(cells.map((c) => ({ x: c.x, y: c.y + h * 1.22, w: h * 5.4, h: h * 1.05 })));
  // A team may play twice in the photo: the record with more games is the latest.
  const records = new Map<string, TeamRecord>();
  // What the general reader saw there, only its digits: it often loses a dash.
  const digits = (s: string) => s.replace(/\D/g, '');
  const texts = cells.map((c) => passes.flat().filter((w) => { const m = mid(w); return digits(w.text).length >= 3 && Math.abs(m.x - c.x) < h && Math.abs(m.y - c.y - h * 1.22) < h * 0.5; }).map((w) => digits(w.text)));
  /** A record and the ones it could be if a figure that is not clear were the next most alike. */
  const optionsOf = (figures: Figure[]) => [figures, ...figures.flatMap((f, k) => (f.margin <= CLEAR && f.next ? [figures.map((x, j) => (j === k ? { ...x, text: f.next! } : x))] : []))];
  const all = reads.map((r, i) => {
    const own = recordOf(r);
    if (!own || own.sure) return own;
    const seen = optionsOf(r).map((o) => ({ o, n: texts[i].filter((t) => t === digits(o.map((f) => f.text).join(''))).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    const agreed = seen.length && (seen.length === 1 || seen[0].n > seen[1].n) ? recordOf(seen[0].o) : null;
    return agreed ? { ...agreed, sure: true } : own;
  });
  // Everyone has played about the same: that settles a figure that could be another one, and it is left to be looked at.
  const usual = median(all.filter((r) => r?.sure).map((r) => total(r!)));
  const settled = all.map((r, i) => {
    if (!r || r.sure || usual === undefined) return r;
    const others = optionsOf(reads[i]).slice(1).flatMap((o) => recordOf(o) ?? []);
    return [r, ...others].sort((a, b) => Math.abs(total(a) - usual) - Math.abs(total(b) - usual))[0];
  });
  cells.forEach((c, i) => {
    const r = settled[i];
    const was = records.get(c.abbr);
    if (r && (!was || (r.sure && !was.sure) || (r.sure === was.sure && total(r) > total(was)))) records.set(c.abbr, { abbr: c.abbr, ...r });
  });
  // A column without a single record is not one of teams: «MIN» may also be the start of MINTYUKOV, who scored.
  const real = cells.filter((c) => cells.some((x, i) => x.col === c.col && all[i]));
  const order = [...new Set(real.map((c) => c.col))].sort((a, b) => a - b);
  const cards = real.map((c) => ({ ...c, col: order.indexOf(c.col) }));
  // The games. A card is a name and the next one in its row, always as far apart; two cards are much nearer, or much further with a name missing.
  const pairs = cards.flatMap((away) => {
    const home = cards.find((x) => x.row === away.row && x.col === away.col + 1);
    const gap = home ? home.x - away.x : 0;
    return home && gap > h * 9 && gap < h * 18 ? [{ away, home, gap, x: (away.x + home.x) / 2, y: (away.y + home.y) / 2 }] : [];
  });
  const scores = read.figures(pairs.map((g) => ({ x: g.x, y: g.y - h * 3.15, w: g.gap * 0.55, h: h * 2.1 })), 'wide');
  const found = pairs.flatMap((g, i) => {
    const text = scores[i].map((f) => f.text).join('').replace(/-+/g, '-');
    const score = text.match(/^(\d{1,2})-(\d{1,2})$/);
    const day = dayAt(g.away.x);
    // Nothing between both names: not a game, or one still to be played.
    if (!text || !day || (score && score[1] === score[2])) return [];
    const goals: [number, number] | undefined = score ? [Number(score[1]), Number(score[2])] : undefined;
    return [{ g, date: day, goals, sure: !!goals && scores[i].every((f) => f.margin > CLEAR) }];
  });
  // Only a one-goal game can have gone past regulation: what the label under its score says.
  const close = found.filter((x) => x.goals && Math.abs(x.goals[0] - x.goals[1]) === 1);
  const ends = await read.lines(close.map(({ g }) => ({ x: g.x, y: g.y - h * 1.32, w: g.gap * 0.2, h: h * 0.9, dark: true, narrow: true })), 'FINALOTS');
  const games = found.map((x): BoxGame => {
    const label = ends[close.indexOf(x)] ?? [];
    return { date: x.date, away: x.g.away.abbr, home: x.g.home.abbr, goals: x.goals, sure: x.sure, ot: label.some((r) => /OT|SO/.test(r.text)) };
  });
  return { records: [...records.values()], games };
}
