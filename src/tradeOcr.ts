/**
 * «Propose Trade» of NHL 27: your team on the left, the other one on the right, and between them a column for
 * each with up to five items: «R. KANTSEROV  $1.075M» and, in small letters below, «RW | 3 YL | TOP 6 F» and the
 * salary retained («$0 RET»). The names on the outer sides are only on the trading block. The teams are just logos,
 * so the other one is the team its players are on.
 */
import type { LineBox, OcrResult, OcrWord } from './ocr';
import { distance, pieces } from './linesOcr';
import { toPosition } from './rosterOcr';
import { linesOfWords } from './xfactorOcr';
import { myTeam, teamsOf } from './league';
import { FREE_AGENT, isMine, isRetired, type Franchise, type Player, type Position } from './types';

export interface TradeItem {
  side: 'give' | 'get';
  /** As read: «R. Kantserov» */
  name: string;
  /** The player of the save he is */
  player?: Player;
  pos?: Position;
  /** Millions a year */
  salary?: number;
  years?: number;
  /** Millions of his salary that his team keeps paying */
  retained?: number;
}
export interface TradePick { side: 'give' | 'get'; year?: number; round: number }
/** `partner`: name of the other team, when its players tell it */
export interface TradeRead { items: TradeItem[]; picks: TradePick[]; partner?: string }

export const looksLikeTrade = (texts: string[]) => texts.some((t) => /propose\s*trade/i.test(t) || /trade\s*value/i.test(t));

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
/** The value read the most times, the first one among equals. */
function most<T>(list: T[]): T | undefined {
  const votes = new Map<T, number>();
  for (const x of list) votes.set(x, (votes.get(x) ?? 0) + 1);
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Millions in «$4.975M» or «$500K»; the point may be lost («$4975M»). */
function millions(text: string): number | undefined {
  const m = text.replace(/\s/g, '').match(/^\$?(\d{1,2})[.,]?(\d{3})M$/i);
  if (m) return Number(`${m[1]}.${m[2]}`);
  const k = text.replace(/\s/g, '').match(/^\$?(\d{3})K$/i);
  return k ? Number(k[1]) / 1000 : undefined;
}

/** «R. KANTSEROV», «R.DONATO»: the initial and the surname. */
function nameIn(text: string): { initial: string; surname: string } | undefined {
  const m = text.replace(/[’`]/g, "'").match(/^[^\p{L}]*(\p{Lu})(?:[.,:]\s*|\s+)(\p{L}[\p{L}'. -]+?)[^\p{L}]*$/u);
  return m && !/^RET$/i.test(m[2]) && m[2].replace(/[^\p{L}]/gu, '').length >= 2 ? { initial: m[1], surname: m[2] } : undefined;
}
const capital = (s: string) => s.toLowerCase().replace(/(^|[\s'.-])\p{L}/gu, (c) => c.toUpperCase());

type Reading = { initial: string; surname: string };
const SUFFIX = /^(jr|sr|ii|iii|iv)$/;
const typos = (n: number) => (n >= 9 ? 2 : n >= 5 ? 1 : 0);
/** How well some readings of a name fit a player: 0 when they are not him. */
function fit(readings: Reading[], p: Player): number {
  const [first = '', ...rest] = pieces(p.name.replace(/\(.*\)/, '')).filter((x) => !SUFFIX.test(x));
  const last = rest.join('');
  if (!last) return 0;
  return readings.reduce((sum, r) => {
    if (r.initial.toLowerCase() !== first[0]) return sum;
    const d = distance(pieces(r.surname).filter((x) => !SUFFIX.test(x)).join(''), last);
    return d > typos(last.length) ? sum : sum + 1 - d * 0.3;
  }, 0);
}
/** The player of a list with that name; his position, and then his overall, tell two with the same initial and surname apart. */
export function playerCalled(readings: Reading[], list: Player[], pos?: Position): Player | undefined {
  const own = (p: Player) => Number(!!pos && (p.primaryPosition === pos || p.secondaryPositions.includes(pos)));
  return list.map((p) => ({ p, n: fit(readings, p) })).filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || own(b.p) - own(a.p) || b.p.overall - a.p.overall)[0]?.p;
}
/** The same, for a name written in any way («Roman Kantserov» or «R. KANTSEROV»). */
export function playerNamed(name: string, list: Player[]): Player | undefined {
  const r = nameIn(name);
  return r && playerCalled([r], list);
}

/** Centre of the screen, height of its «TRADE VALUE» and a length to measure with: the width of that text. */
function frameOf(passes: OcrWord[][]) {
  const seen = passes.flatMap((words) => {
    const pairs = (a: RegExp, b: RegExp) => words.flatMap((w) => {
      const h = w.y1 - w.y0;
      const next = a.test(w.text) && words.find((x) => b.test(x.text) && Math.abs(x.y0 - w.y0) < h * 0.5 && x.x0 >= w.x1 - h * 0.3 && x.x0 - w.x1 < h * 1.5);
      return next ? [{ x0: w.x0, x1: next.x1, y: (w.y0 + w.y1) / 2 }] : [];
    });
    const whole = (r: RegExp) => words.filter((w) => r.test(w.text)).map((w) => ({ x0: w.x0, x1: w.x1, y: (w.y0 + w.y1) / 2 }));
    const value = [...pairs(/^TRADE$/i, /^VAL[UL]E$/i), ...whole(/^TRADEVALUE$/i)].map((v) => ({ x: (v.x0 + v.x1) / 2, unit: v.x1 - v.x0, y: v.y }));
    // The button below; the title of the screen, above, says the same in small letters.
    const button = [...pairs(/^PROPOSE$/i, /^TRADE$/i), ...whole(/^PROPOSETRADE$/i)].sort((a, b) => b.y - a.y)[0];
    const title = button && words.some((w) => /^FRANCHISE$/i.test(w.text) && Math.abs((w.y0 + w.y1) / 2 - button.y) < w.y1 - w.y0);
    return button && !title ? [...value, { x: (button.x0 + button.x1) / 2, unit: (button.x1 - button.x0) / 2.4, y: button.y - (button.x1 - button.x0) / 3 }] : value;
  });
  return seen.length ? { x: median(seen.map((s) => s.x)), y: median(seen.map((s) => s.y)), unit: median(seen.map((s) => s.unit)) } : null;
}

/** The offer that a photo shows. Null when it is not that screen or nothing is offered yet. */
export async function readTrade(passes: OcrWord[][], f: Franchise, lines: (boxes: LineBox[], characters: string) => Promise<OcrResult[][]>): Promise<TradeRead | null> {
  const frame = frameOf(passes);
  if (!frame) return null;
  const { unit } = frame;
  const all = passes.flatMap((words) => linesOfWords(words).map((l) => ({ ...l, x: (l.x0 + l.x1) / 2, y: l.y0 + l.h / 2 })))
    .filter((l) => l.y < frame.y && l.y > frame.y - unit * 6.5);
  /** Where a text is: -1 and 1 in the columns of the offer, -2 and 2 in the outer sides, from the centre. */
  const zone = (x: number) => { const d = (x - frame.x) / unit; return Math.abs(d) < 0.4 ? 0 : Math.sign(d) * (Math.abs(d) < 5.7 ? 1 : 2); };

  const picks: TradePick[] = [];
  interface Row { column: number; readings: Reading[]; /** Where its name was read */ seen?: { x0: number; y: number; h: number }; paid?: { x0: number; x1: number; y: number; h: number }; salary?: number; retained?: number }
  const found: Row[] = [];
  for (const column of [-1, 1]) {
    const own = all.filter((l) => zone(l.x) === column);
    const words = passes.flat().filter((w) => zone((w.x0 + w.x1) / 2) === column && w.y1 < frame.y && w.y0 > frame.y - unit * 6.5)
      .map((w) => ({ ...w, y: (w.y0 + w.y1) / 2, h: w.y1 - w.y0 }));
    // «$0 RET» goes below the salary, and half a million retained would look like one.
    const retentions = own.flatMap((l) => { const m = l.text.match(/(\S+)\s+RET\b/i), n = m && millions(m[1]); return n ? [{ n, y: l.y }] : []; });
    const salaries = words.flatMap((w) => { const n = millions(w.text); return n && !retentions.some((r) => Math.abs(r.y - w.y) < w.h * 0.5) ? [{ n, ...w }] : []; });
    const names = own.flatMap((l) => { const r = nameIn(l.text.replace(/\s*\$?\d.*$/, '')); return r ? [{ ...r, x0: l.x0, y: l.y, h: l.h }] : []; });
    const spots: { y: number; names: typeof names; salaries: typeof salaries }[] = [];
    const rowAt = (y: number) => { let r = spots.find((x) => Math.abs(x.y - y) < unit * 0.25); if (!r) spots.push(r = { y, names: [], salaries: [] }); return r; };
    names.forEach((n) => rowAt(n.y).names.push(n));
    // The salary is at the other end of the column: in a tilted photo it is a bit higher or lower.
    salaries.forEach((s) => {
      const near = spots.filter((r) => r.names.length && Math.abs(r.y - s.y) < unit * 0.35).sort((a, b) => Math.abs(a.y - s.y) - Math.abs(b.y - s.y))[0];
      (near ?? rowAt(s.y)).salaries.push(s);
    });
    for (const r of spots) {
      // A name seen only once and without a salary may be anything.
      if (!r.salaries.length && r.names.length < 2) continue;
      const paid = r.salaries.length ? { x0: median(r.salaries.map((s) => s.x0)), x1: median(r.salaries.map((s) => s.x1)), y: median(r.salaries.map((s) => s.y)), h: median(r.salaries.map((s) => s.h)) } : undefined;
      const under = paid ? retentions.filter((x) => x.y - paid.y > unit * 0.15 && x.y - paid.y < unit * 0.6) : [];
      const seen = r.names.length ? { x0: median(r.names.map((n) => n.x0)), y: median(r.names.map((n) => n.y)), h: median(r.names.map((n) => n.h)) } : undefined;
      found.push({ column, readings: r.names, seen, paid, salary: most(r.salaries.map((s) => s.n)), retained: under.length >= 2 ? most(under.map((x) => x.n)) : undefined });
    }
    const rounds = own.flatMap((l) => {
      const m = l.text.match(/(?:(20\d\d)\D{1,3})?\b([1-7])\s*(?:ST|ND|RD|TH)\b/i);
      return m ? [{ year: m[1] ? Number(m[1]) : undefined, round: Number(m[2]), y: l.y }] : [];
    }).sort((a, b) => a.y - b.y);
    const groups: (typeof rounds)[] = [];
    for (const p of rounds) { const g = groups[groups.length - 1]; if (g && p.y - g[0].y < unit * 0.25) g.push(p); else groups.push([p]); }
    for (const g of groups) if (g.length >= 2) picks.push({ side: column < 0 ? 'give' : 'get', year: most(g.flatMap((p) => p.year ?? [])), round: most(g.map((p) => p.round))! });
  }
  // How much the photo leans, from the names whose salary was read too.
  const slope = median(found.flatMap((x) => (x.seen && x.paid ? [(x.paid.y - x.seen.y) / (x.paid.x0 - x.seen.x0)] : [])));
  // Every column is as wide: from the end of the salary to the first letter of the name.
  const places = found.map((x) => {
    if (x.seen) return { x0: x.seen.x0, y: x.seen.y, h: x.seen.h };
    const x0 = x.paid!.x1 - unit * 4.9;
    return { x0, y: x.paid!.y - slope * (x.paid!.x0 - x0), h: x.paid!.h };
  });
  // The names again, each on its own: a red one is as dark as the blue behind it and the first readings miss it.
  const named = await lines(places.map((p, i): LineBox => {
    const x0 = p.x0 - p.h * 0.5, x1 = found[i].paid ? found[i].paid!.x0 - p.h * 0.3 : p.x0 + unit * 3.4, x = (x0 + x1) / 2;
    return { x, y: p.y + slope * (x - p.x0), w: x1 - x0, h: p.h * 1.7, slope, coloured: true };
  }), "ABCDEFGHIJKLMNOPQRSTUVWXYZ.'- ");
  named.forEach((reads, i) => { found[i].readings = [...reads.flatMap((r) => nameIn(r.text) ?? []), ...found[i].readings]; });
  // Position and years are in letters too small to be read with the rest of the screen.
  const small = await lines(places.map((p) => ({ x: p.x0 + p.h * 1.85, y: p.y + p.h * (1.72 + 1.85 * slope), w: p.h * 4.3, h: p.h * 1.05, slope })), 'CDGLRWY0123456789| ');
  const details = small.map((reads) => ({
    pos: most(reads.flatMap((r) => { const m = r.text.match(/^\W*([LR][WD]|[CG])(?![A-Z])/); return (m && toPosition(m[1])) || []; })),
    years: most(reads.flatMap((r) => { const m = r.text.replace(/\s/g, '').match(/(?:^|\D)(\d)Y/); return m && Number(m[1]) >= 1 && Number(m[1]) <= 8 ? [Number(m[1])] : []; })),
  }));

  const mine = f.players.filter(isMine), me = myTeam(f)?.name;
  const active = f.players.filter((p) => !isRetired(p));
  // Your team is on the left, unless the names say otherwise.
  const known = (column: number) => found.filter((x) => x.column === column && playerCalled(x.readings, mine)).length;
  const flip = known(1) > known(-1);
  const mineAt = flip ? 1 : -1;
  if (flip) picks.forEach((p) => { p.side = p.side === 'give' ? 'get' : 'give'; });
  // The other team: the one of most of the names on its side, offered or only on the block.
  const block = all.filter((l) => zone(l.x) === -mineAt * 2).flatMap((l) => { const r = nameIn(l.text); return r ? [{ ...r, y: l.y }] : []; });
  const blocks: (typeof block)[] = [];
  for (const b of block) { const g = blocks.find((x) => Math.abs(x[0].y - b.y) < unit * 0.15); if (g) g.push(b); else blocks.push([b]); }
  const theirs = [...found.filter((x) => x.column !== mineAt).map((x) => x.readings), ...blocks.filter((g) => g.length >= 2)];
  const votes = teamsOf(f).filter((t) => t.name !== me).map((t) => {
    const roster = active.filter((p) => p.team === t.name);
    return { name: t.name, n: theirs.filter((r) => playerCalled(r, roster)).length };
  }).sort((a, b) => b.n - a.n);
  const partner = votes[0]?.n && votes[0].n > (votes[1]?.n ?? 0) ? votes[0].name : undefined;

  const items = found.flatMap((x, i): (TradeItem & { y: number })[] => {
    if (!x.readings.length) return [];
    const { pos, years } = details[i];
    const give = x.column === mineAt;
    // First his team; then anyone, in case the save does not know yet that he moved.
    const team = give ? mine : active.filter((p) => partner && p.team === partner);
    const player = playerCalled(x.readings, team, pos) ?? playerCalled(x.readings, active.filter((p) => !isMine(p) && p.team !== FREE_AGENT), pos) ?? playerCalled(x.readings, active, pos);
    if (!player && !x.paid) return [];
    const name = most(x.readings.map((r) => `${r.initial}. ${capital(r.surname)}`))!;
    return [{ side: give ? 'give' : 'get', name, player, pos, salary: x.salary, years, retained: x.retained, y: places[i].y }];
  }).sort((a, b) => a.side.localeCompare(b.side) * -1 || a.y - b.y).map(({ y: _, ...item }) => item);
  if (!items.length && !picks.length) return null;
  return { items, picks, partner };
}
