/**
 * «Overview X-Factor» of NHL 27: on the left, the players of a team who have X-Factors; on the right, the
 * one chosen, with his name in big letters and his abilities, each one with its tier in small letters above.
 */
import type { LineBox, OcrResult, OcrWord } from './ocr';
import { distance, findPlayers, pieces, tokensOf } from './linesOcr';
import { nicknames } from './nhlScreens';
import { teamsOf, myTeam } from './league';
import type { Franchise, Player, XFactor, XFactorTier } from './types';
import { ABILITIES, MAX_XFACTORS, TIERS, type XFactorRow } from './xfactors';

/** `team`: undefined for yours */
export interface XFactorsRead { team?: string; players: XFactorRow[] }

export const looksLikeXFactors = (texts: string[]) => {
  const all = texts.join('\n');
  return /x\W{0,2}factor/i.test(all) && [/overview/i, /factor\s+players/i, /glossary/i].filter((c) => c.test(all)).length >= 2;
};

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const flat = (s: string) => s.toLowerCase().replace(/[^a-z+]/g, '');
/** The one that appears the most. */
function most<T>(list: T[]): { value: T; n: number } | undefined {
  const votes = new Map<T, number>();
  for (const x of list) votes.set(x, (votes.get(x) ?? 0) + 1);
  const [first] = [...votes].sort((a, b) => b[1] - a[1]);
  return first && { value: first[0], n: first[1] };
}

interface Line { text: string; x0: number; x1: number; y0: number; h: number }
/** Words side by side, at the same height and of the same size. */
export function linesOfWords(words: OcrWord[]): Line[] {
  const rows: OcrWord[][] = [];
  for (const w of [...words].sort((a, b) => a.x0 - b.x0)) {
    const h = w.y1 - w.y0;
    const row = rows.find((r) => { const o = r[r.length - 1], k = o.y1 - o.y0; return Math.abs(o.y0 - w.y0) < k * 0.5 && w.x0 - o.x1 < k && w.x0 >= o.x1 - k * 0.3 && h < k * 1.8 && k < h * 1.8; });
    if (row) row.push(w); else rows.push([w]);
  }
  return rows.map((r) => ({ text: r.map((w) => w.text).join(' '), x0: r[0].x0, x1: r[r.length - 1].x1, y0: median(r.map((w) => w.y0)), h: Math.min(...r.map((w) => w.y1 - w.y0)) }));
}

const known = ABILITIES.map((a) => ({ name: a.name, text: flat(a.name) }));
function abilityOf(text: string): string | undefined {
  const s = flat(text);
  const best = known.map((k) => ({ ...k, d: distance(s, k.text) })).sort((a, b) => a.d - b.d)[0];
  return best.d <= (best.text.length >= 9 ? 2 : best.text.length >= 6 ? 1 : 0) ? best.name : undefined;
}
const tierOf = (text: string): XFactorTier | undefined => {
  const s = flat(text);
  return s.length < 4 ? undefined : TIERS.find((k) => distance(s, flat(k)) <= (k === 'Elite' ? 1 : 2));
};

interface Spot { name: string; x: number; y: number; h: number }
/** The abilities of the player chosen, from top to bottom. */
function abilitiesIn(passes: OcrWord[][]): Spot[] {
  const all = passes.map(linesOfWords);
  const found = all.flatMap((lines) => lines.flatMap((l) => { const name = abilityOf(l.text); return name ? [{ name, x: l.x0, y: l.y0, h: l.h }] : []; }));
  if (!found.length) return [];
  const x = median(found.map((f) => f.x)), h = median(found.map((f) => f.h));
  const column = found.filter((f) => Math.abs(f.x - x) < h);
  // A new one, which is not in our list: big letters in that column that two readings agree on.
  const others = all.flatMap((lines) => lines.filter((l) => Math.abs(l.x0 - x) < h * 0.5 && l.h > h * 0.75 && l.h < h * 1.3 && /^[A-Z][A-Z +'-]{3,}$/.test(l.text) && !abilityOf(l.text)).map((l) => ({ name: l.text, x: l.x0, y: l.y0, h: l.h })));
  const spots: Spot[][] = [];
  for (const f of [...column, ...others]) {
    const spot = spots.find((s) => Math.abs(s[0].y - f.y) < h);
    if (spot) spot.push(f); else spots.push([f]);
  }
  const top = Math.min(...column.map((f) => f.y));
  return spots.flatMap((s) => {
    const own = s.filter((f) => column.includes(f));
    const best = most((own.length ? own : s).map((f) => f.name))!;
    if (!own.length && (best.n < 2 || s[0].y < top)) return [];
    const name = own.length ? best.value : best.value.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
    return [{ name, x, y: median(s.map((f) => f.y)), h }];
  }).sort((a, b) => a.y - b.y).slice(0, MAX_XFACTORS);
}

/** Players with X-Factors that a photo shows, and the abilities of the one chosen. Null when no name is read. */
export async function readXFactors(passes: OcrWord[][], f: Franchise, lines: (boxes: LineBox[], characters: string) => Promise<OcrResult[][]>): Promise<XFactorsRead | null> {
  const spots = abilitiesIn(passes);
  const me = myTeam(f);
  const teams = teamsOf(f);
  // Names are on the left of the abilities, whose own words may be a surname too («Quick»).
  const left = passes.map((p) => tokensOf(spots.length ? p.filter((w) => (w.x0 + w.x1) / 2 < spots[0].x) : p));
  const of = (name?: string) => f.players.filter((p) => p.team === (name === me?.name ? undefined : name));
  const count = (team: Player[]) => new Set(left.flatMap((t) => findPlayers(t, team, []).map((x) => x.p.id))).size;
  // The team is the one written on top; when it is not read, the one of most of the names.
  const title = most(passes.flatMap((p) => [...new Set(nicknames(p, teams).map((n) => n.abbr))]))?.value;
  const team = teams.find((t) => t.abbr === title) ?? teams.map((t) => ({ t, n: count(of(t.name)) })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n)[0]?.t;
  if (!team) return null;
  const roster = of(team.name);

  const names = left.flatMap((t) => findPlayers(t, roster, []));
  if (!names.length) return null;
  // The name in big letters is the one of the player whose abilities these are.
  const usual = median(names.map((n) => n.h));
  const big = passes.flatMap((p) => findPlayers(tokensOf(p).filter((w) => w.h > usual * 1.8 && (!spots.length || w.y < spots[0].y)), roster, []));
  const chosen = most(big.map((n) => n.p.id))?.value;

  const height = new Map<string, number[]>();
  for (const n of names) if (n.h <= usual * 1.8) height.set(n.p.id, [...(height.get(n.p.id) ?? []), n.y]);
  const order = [...height].map(([id, ys]) => ({ id, y: median(ys) })).sort((a, b) => a.y - b.y);
  // The last one of the list is often cut in half: his first name, above, is enough when nobody else has it.
  const last = order[order.length - 1];
  if (last) for (const p of roster) {
    const first = pieces(p.name)[0] ?? '';
    if (height.has(p.id) || first.length < 4 || roster.some((o) => o !== p && pieces(o.name)[0] === first)) continue;
    const at = left.flat().find((w) => w.s === first && w.y > last.y);
    if (at) order.push({ id: p.id, y: at.y });
  }
  order.sort((a, b) => a.y - b.y);
  if (chosen && !order.some((o) => o.id === chosen)) order.unshift({ id: chosen, y: 0 });

  let abilities: XFactor[] | undefined;
  if (chosen && spots.length) {
    // The tier is in small, dim letters just above the name: read on its own.
    const reads = await lines(spots.map((s) => ({ x: s.x + s.h * 1.5, y: s.y - s.h * 0.5, w: s.h * 3.4, h: s.h * 0.62 })), 'ACEILPRST-');
    abilities = spots.map((s, i) => { const tier = most(reads[i].flatMap((r) => tierOf(r.text) ?? []))?.value; return { name: s.name, ...(tier ? { tier } : {}) }; });
  }
  return { team: team.id === me?.id ? undefined : team.name, players: order.map(({ id }) => ({ id, ...(id === chosen && abilities ? { abilities } : {}) })) };
}
