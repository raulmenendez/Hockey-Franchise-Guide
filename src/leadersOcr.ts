/**
 * «League Leaders» of NHL 27, on the right of the hub: the first one with his photo and his numbers in big
 * figures, and below, a table with the next nine. The table says where everything is: its rows and columns
 * are evenly spaced, and each number is then read on its own by the shape of its figures.
 */
import type { LineBox, OcrWord } from './ocr';
import type { Figure } from './gameDigits';
import { LEADER_STATS, cleanLeader, leaderStat } from './leaders';
import type { LeagueTeam } from './league';
import { distance, pieces } from './linesOcr';
import { CLEAR, type Reader } from './nhlScreens';
import { GAMES } from './schedule';
import type { LeaderStat, Player } from './types';
import { linesOfWords } from './xfactorOcr';

/** A line to review. `check`: something was not read clearly. */
export interface LeaderRow { name: string; team: string; gp: string; value: string; check: boolean }
/** `stat`: undefined when its title was not read */
export interface LeadersRead { stat?: LeaderStat; rows: LeaderRow[] }

/** The table goes from the second to the tenth. */
const ROWS = 9;
const letters = (s: string) => s.toUpperCase().replace(/0/g, 'O').replace(/[^A-Z]/g, '');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const mid = (w: OcrWord) => ({ x: (w.x0 + w.x1) / 2, y: (w.y0 + w.y1) / 2, h: w.y1 - w.y0 });
function ranked<T>(list: T[]): { value: T; n: number }[] {
  const votes = new Map<T, number>();
  for (const x of list) votes.set(x, (votes.get(x) ?? 0) + 1);
  return [...votes].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n);
}

/** Does it look like it? Its title, or several lines of its table: «4. K. KAPRIZOV  MIN 41 55», which no other screen has. */
export const looksLikeLeaders = (texts: string[]) => texts.some((x) => /league\s+leaders/i.test(x)
  || (x.match(/(?<!\d)(10|[2-9])\s?\.+\s?[A-Z0-9]\s?\.\s?[A-Z]{3,}[^\n]*?\s[A-Z]{2,3}\s/g) ?? []).length >= 3);

/** The straight line that best follows some points, without the ones far from it. */
function trend(points: [number, number][]): { at: (x: number) => number; slope: number } {
  const slopes = points.flatMap((p, i) => points.slice(i + 1).flatMap((q) => (Math.abs(q[0] - p[0]) > 1 ? [(q[1] - p[1]) / (q[0] - p[0])] : [])));
  const slope = slopes.length ? median(slopes) : 0;
  const base = median(points.map(([x, y]) => y - slope * x));
  return { slope, at: (x) => base + slope * x };
}

/** The stat of «POINTS LEADERS», or of the label over the big number. */
function statOf(passes: OcrWord[][]): LeaderStat | undefined {
  const lines = passes.flatMap((p) => linesOfWords(p).map((l) => l.text));
  const titles = lines.flatMap((l) => { const m = letters(l).match(/^(.*?)LEA[DO][A-Z]{2,4}$/); return m && !/LEAGUE|TEAM/.test(m[1]) ? [m[1]] : []; });
  const match = (s: string) => LEADER_STATS.find((x) => x.screen.some((n) => s === n || (n.length >= 5 && distance(s, n) <= 1)))?.key;
  // The titles count double: «POINTS» may also be the label of something else beside it.
  return ranked([...titles, ...titles, ...lines.map(letters)].flatMap((s) => match(s) ?? []))[0]?.value;
}

/** Who a line names among some players: «K. KAPRIZOV», «LEON DRAISAITL», or with its initial misread. */
function playerIn(text: string, players: Player[]): Player | undefined {
  const all = pieces(text), flat = all.join('');
  if (flat.length < 3) return undefined;
  const near = players.flatMap((p) => {
    const [first = '', ...rest] = pieces(p.name.replace(/\(.*\)/, ''));
    const own = rest.join('');
    if (own.length < 2 || flat.length < own.length - 1) return [];
    const d = distance(flat.slice(-own.length), own);
    if (d > (own.length >= 8 ? 2 : own.length >= 5 ? 1 : 0)) return [];
    const before = flat.slice(0, Math.max(0, flat.length - own.length));
    // His first name or its initial tells two of a surname apart; alone it is easily misread.
    return [{ p, d: d + (before && before[0] === first[0] ? 0 : 0.5) + (before.length > 2 ? distance(before, first) / 10 : 0) }];
  }).sort((a, b) => a.d - b.d);
  return near.length && (near.length === 1 || near[0].d < near[1].d) ? near[0].p : undefined;
}
const title = (s: string) => s.toLowerCase().replace(/(^|[\s.'-])\p{L}/gu, (c) => c.toUpperCase());
const tidyName = (s: string) => s.replace(/^\W*\d{0,2}\s*\.+\s*/, '').replace(/[^\p{L}.' -]/gu, '').replace(/\.(?=\S)/g, '. ').replace(/\s+/g, ' ').trim();

/** Players, teams and numbers of «League Leaders», from the first to the tenth. Null when its table is not found. */
export async function readLeaders(passes: OcrWord[][], teams: LeagueTeam[], playersOf: (abbr?: string) => Player[], read: Reader): Promise<LeadersRead | null> {
  const abbrs = teams.map((x) => x.abbr);
  const words = passes.flat();
  // The column of the teams: the abbreviations one above another.
  const seen = words.filter((w) => abbrs.includes(letters(w.text))).map((w) => ({ abbr: letters(w.text), ...mid(w) }));
  if (seen.length < 4) return null;
  const h = median(seen.map((s) => s.h));
  const x0 = seen.map((s) => ({ s, n: seen.filter((o) => Math.abs(o.x - s.x) < h * 1.2).length })).sort((a, b) => b.n - a.n)[0].s.x;
  const column = seen.filter((s) => Math.abs(s.x - x0) < h * 1.5);
  // Its heading, over it: the first row is as far from it as each row from the next.
  const heads = words.filter((w) => letters(w.text) === 'TEAM' && Math.abs(mid(w).x - x0) < h * 2).map(mid);
  const ys: number[] = [];
  for (const y of column.map((s) => s.y).sort((a, b) => a - b)) if (!ys.length || y - ys[ys.length - 1] > h * 0.8) ys.push(y);
  if (ys.length < 4) return null;
  const pitch = median(ys.slice(1).map((y, i) => y - ys[i]));
  const ranks = words.flatMap((w) => { const m = w.text.match(/^(10|[2-9])\.[A-Z]?/); const c = mid(w); return m && c.x < x0 && x0 - c.x < pitch * 11 ? [{ n: Number(m[1]), y: c.y }] : []; });
  // Which row is the first one read: what the heading and the numbers of the rows say.
  const starts = [
    ...heads.flatMap((c) => Array(2).fill(Math.round((ys[0] - c.y) / pitch) - 1) as number[]),
    ...ranks.map((r) => r.n - 2 - Math.round((r.y - ys[0]) / pitch)),
  ].filter((n) => n >= 0 && n < ROWS);
  const start = ranked(starts)[0]?.value;
  if (start === undefined) return null;
  const rowAt = trend(ys.map((y) => [start + Math.round((y - ys[0]) / pitch), y] as [number, number]));
  const inColumn = trend(column.map((s) => [s.y, s.x] as [number, number]));
  // The headings, on one line, say how much the photo leans.
  const heading = words.filter((w) => /^(RANK|TEAM|GP|PTS)$/.test(w.text) && Math.abs(mid(w).y - rowAt.at(-1)) < pitch * 0.45).map(mid);
  const lean = heading.length >= 2 ? trend(heading.map((c) => [c.x, c.y] as [number, number])).slope : 0;
  /** A place in the photo from the column of the teams: `dx` and `row` in rows. */
  const place = (dx: number, row: number, w: number, tall: number): LineBox => {
    const y = rowAt.at(row), x = inColumn.at(y) + dx * pitch;
    return { x, y: y + lean * dx * pitch, w: w * pitch, h: tall * pitch, slope: lean };
  };
  const wordsIn = (b: LineBox) => words.filter((w) => { const c = mid(w); return Math.abs(c.x - b.x) < b.w / 2 && Math.abs(c.y - b.y) < b.h / 2; }).map((w) => w.text);
  const linesIn = (b: LineBox) => passes.flatMap((p) => {
    const own = p.filter((w) => { const c = mid(w); return Math.abs(c.x - b.x) < b.w / 2 && Math.abs(c.y - b.y) < b.h / 2; }).sort((a, c) => a.x0 - c.x0);
    return own.length ? [own.map((w) => w.text).join(' ')] : [];
  });

  const stat = statOf(passes);
  const decimals = stat && leaderStat(stat).decimals;
  const rows = Array.from({ length: ROWS }, (_, i) => i);
  // The first one is above the table, with his numbers under «GP» and the stat.
  const gpBoxes = [place(-4.42, -3.96, 1.9, 1.5), ...rows.map((i) => place(2.13, i, 1.15, 0.72))];
  const valueBoxes = [place(-0.47, -3.96, decimals ? 3 : 2.2, 1.5), ...rows.map((i) => place(decimals ? 3.75 : 3.88, i, decimals ? 1.7 : 1.3, 0.72))];
  const nameBoxes = [place(0.2, -8.25, 6.7, 0.95), ...rows.map((i) => place(-6, i, 9.6, 0.8))];
  const teamBoxes = rows.map((i) => place(0, i, 1.5, 0.8));

  const figures = read.figures([...gpBoxes, ...valueBoxes]);
  const plain = '0123456789';
  const numberLines = await read.lines(valueBoxes, decimals || stat === 'plusMinus' || !stat ? `${plain}.+-` : plain);
  const nameLines = await read.lines(nameBoxes.map((b) => ({ ...b, narrow: true })), '');
  const teamLines = await read.lines(teamBoxes.map((b) => ({ ...b, narrow: true })), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');

  /** A number by the shape of its figures and, when they are not clear, with what the general reader saw. */
  const settle = (own: Figure[], others: string[]): { text: string; sure: boolean } => {
    const used = own.filter((f) => f.text !== '-');
    const shape = used.map((f) => f.text).join('');
    const digits = others.map((s) => s.replace(/\D/g, '')).filter(Boolean);
    if (shape && (used.every((f) => f.margin > CLEAR) || digits.includes(shape))) return { text: shape, sure: true };
    return { text: shape || ranked(digits)[0]?.value || '', sure: false };
  };
  const out = [0, ...rows.map((i) => i + 1)].map((i): LeaderRow => {
    const gp = settle(figures[i], wordsIn(gpBoxes[i]));
    const others = [...wordsIn(valueBoxes[i]), ...numberLines[i].map((r) => r.text)];
    const got = settle(figures[gpBoxes.length + i], others);
    // The point and the sign are not figures: the point is always in the same place, and the sign is what most readings say.
    const signs = ranked(others.flatMap((s) => s.match(/[+-](?=\d)/) ?? []))[0]?.value ?? '';
    const written = decimals ? `${got.text.slice(0, -decimals)}.${got.text.slice(-decimals)}` : stat === 'plusMinus' ? signs + got.text : got.text;
    const value = stat ? cleanLeader(stat, written) : got.text || null;

    const team = i ? ranked([...wordsIn(teamBoxes[i - 1]), ...teamLines[i - 1].map((r) => r.text)].map(letters).filter((s) => abbrs.includes(s)))[0] : undefined;
    const texts = [...linesIn(nameBoxes[i]), ...nameLines[i].map((r) => r.text)].map(tidyName).filter((s) => /\p{L}{3}/u.test(s));
    const find = (pool: Player[]) => { const id = ranked(texts.flatMap((s) => playerIn(s, pool)?.id ?? []))[0]?.value; return pool.find((p) => p.id === id); };
    // He may have changed team in your save without the app knowing.
    const player = (team && find(playersOf(team.value))) ?? find(playersOf());
    const own = team?.value ?? (player && teams.find((x) => playersOf(x.abbr).includes(player))?.abbr) ?? '';
    const sure = !!value && got.sure && gp.sure && !!gp.text && Number(gp.text) <= GAMES && !!player && !!own;
    return { name: player?.name ?? title(ranked(texts)[0]?.value ?? ''), team: own, gp: gp.text, value: value ?? got.text, check: !sure };
  });
  // From the best to the worst: a number out of order was misread.
  if (stat) {
    const n = out.map((r) => (cleanLeader(stat, r.value) ? Number(r.value) * (leaderStat(stat).low ? -1 : 1) : NaN));
    out.forEach((r, i) => { if (i && n[i] > n[i - 1]) { r.check = true; out[i - 1].check = true; } });
  }
  return out.filter((r) => r.name && r.value).length >= 4 ? { stat, rows: out } : null;
}
