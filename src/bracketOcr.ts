import type { OcrWord } from './ocr';
import { nickname, type LeagueTeam } from './league';
import { LEAGUE_KEYS, SEEDS, WINS, leagueName } from './playoffs';
import type { LeagueKey } from './types';

/**
 * Reading the playoff bracket from a photo of your save. No position of the screen is taken for granted: it
 * only has to be drawn as every bracket is, a conference on each side with the first round outside and the
 * Final in the middle. The teams are found by their names; their column says the round, their order from top
 * to bottom who plays whom, and the number beside each one its wins.
 */

/** Wins shown beside a team in a round; null when none was read. */
export type Wins = number | null;

export interface BracketReading {
  /** First-round teams read. */
  found: number;
  /** Teams of the first round by seed, as in playoffs.ts ('' = not read). */
  seeds: Record<LeagueKey, string[]>;
  /** For each team, its wins in every round the photo has it in (index 0 = first round). */
  rounds: Record<string, Wins[]>;
  /** Teams whose name was not read exactly. */
  doubtful: string[];
  /** Where the wins that were not read should be, to look at each one on its own. */
  gaps: { abbr: string; round: number; x: number; y: number; h: number }[];
}

/** Short names a hockey screen may use besides the ones of the app. */
const OTHER_CODES: Record<string, string[]> = {
  TBL: ['TB', 'TAM'], LAK: ['LA'], SJS: ['SJ'], NJD: ['NJ'], VGK: ['VEG', 'VGS'], WSH: ['WAS'], CBJ: ['CLB', 'COB'], MTL: ['MON'], NSH: ['NAS'], CGY: ['CAL'], WPG: ['WIN'], UTA: ['UTAH'],
};
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');

interface Names { abbr: string; league: LeagueKey; codes: string[]; names: string[] }
function namesOf(teams: LeagueTeam[]): Names[] {
  const cities = teams.map((x) => plain(x.city ?? ''));
  return teams.map((x) => {
    const nick = nickname(x);
    const words = nick.split(' ');
    const city = plain(x.city ?? '');
    return {
      abbr: x.abbr,
      league: x.league === leagueName('E') ? 'E' : 'W',
      codes: [plain(x.abbr), ...(OTHER_CODES[x.abbr] ?? [])],
      // "Maple Leafs", "Leafs", "Toronto Maple Leafs" and "Toronto"; New York says nothing.
      names: [...new Set([plain(nick), plain(words[words.length - 1]), plain(x.name), ...(cities.filter((c) => c === city).length === 1 ? [city] : [])])].filter((n) => n.length >= 4),
    };
  });
}

/** One letter wrong, missing or extra. */
function almost(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, wrong = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++wrong > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return wrong + (a.length - i) + (b.length - j) <= 1;
}

interface Spot { abbr: string; league: LeagueKey; exact: boolean; x0: number; x1: number; y: number; h: number }
const mid = (s: Spot) => (s.x0 + s.x1) / 2;

/** Every place where a team is named, joining the readings of the same photo. */
function spotsOf(passes: OcrWord[][], names: Names[], width: number): Spot[] {
  const all: Spot[] = [];
  for (const words of passes) {
    let i = 0;
    while (i < words.length) {
      let used = 0;
      // The longest name first: "Maple Leafs" before "Leafs".
      for (let n = 3; n >= 1 && !used; n--) {
        const group = words.slice(i, i + n);
        if (group.length < n) continue;
        const [first, last] = [group[0], group[n - 1]];
        const h = first.y1 - first.y0;
        if (group.some((w, k) => k > 0 && (Math.abs(w.y0 - first.y0) > h * 0.7 || w.x0 - group[k - 1].x1 > h * 1.5 || w.x0 < group[k - 1].x0))) continue;
        const text = plain(group.map((w) => w.text).join(''));
        // An abbreviation has to be in capitals, or any short word would be one.
        const code = n === 1 && /^[^a-z]+$/.test(first.text) ? names.find((t) => t.codes.includes(text)) : undefined;
        const exact = code ?? names.find((t) => t.names.includes(text));
        const near = exact || text.length < 6 ? [] : names.filter((t) => t.names.some((x) => x.length >= 6 && almost(text, x)));
        const team = exact ?? (near.length === 1 ? near[0] : undefined);
        if (!team) continue;
        used = n;
        // "BOS leads 3-2" is about a series: it is not the box of a team.
        if (/^(leads?|wins?|won|gana|lidera)/i.test(words[i + n]?.text ?? '')) continue;
        const y0 = Math.min(...group.map((w) => w.y0)), y1 = Math.max(...group.map((w) => w.y1));
        all.push({ abbr: team.abbr, league: team.league, exact: !!exact, x0: first.x0, x1: last.x1, y: (y0 + y1) / 2, h: y1 - y0 });
      }
      i += used || 1;
    }
  }
  const out: Spot[] = [];
  for (const s of all.sort((a, b) => Number(b.exact) - Number(a.exact))) {
    // The same box, read again or with its short name beside the long one.
    const same = out.find((o) => o.abbr === s.abbr && Math.abs(o.y - s.y) < Math.max(o.h, s.h) * 1.6 && Math.max(o.x0, s.x0) - Math.min(o.x1, s.x1) < width * 0.045);
    if (!same) out.push({ ...s });
    else { same.x0 = Math.min(same.x0, s.x0); same.x1 = Math.max(same.x1, s.x1); }
  }
  return out;
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** Columns of one side, the first round first. */
function columnsOf(spots: Spot[], left: boolean, width: number): Spot[][] {
  const edge = (s: Spot) => (left ? s.x0 : width - s.x1);
  const out: Spot[][] = [];
  for (const s of [...spots].sort((a, b) => edge(a) - edge(b))) {
    const last = out[out.length - 1];
    if (last && edge(s) - median(last.map(edge)) < width * 0.055) {
      const twice = last.findIndex((x) => x.abbr === s.abbr);
      if (twice < 0) last.push(s);
      else if (s.y < last[twice].y) last[twice] = s;
    }
    else out.push([s]);
  }
  // Something named outside the bracket (a menu, your team in a corner) is not a round.
  const first = out.reduce((best, c, i) => (c.length > out[best].length ? i : best), 0);
  return out.slice(first);
}

/** The place (0 to 7, from top to bottom) of each first-round team, also when some were not read. */
function placesOf(col: Spot[], usual: (abbr: string) => number): number[] {
  const n = col.length;
  if (n === SEEDS) return col.map((_, i) => i);
  let best: { places: number[]; cost: number } | null = null;
  const span = col[n - 1].y - col[0].y || 1;
  const walk = (places: number[]) => {
    if (places.length === n) {
      // Evenly spaced series with their two teams at the same distance: y = base + series × pitch ± half.
      const rows = places.map((p, i) => ({ s: p >> 1, k: p % 2 ? 1 : -1, y: col[i].y }));
      for (let ratio = 0.12; ratio <= 0.3; ratio += 0.03) {
        const u = rows.map((r) => r.s + r.k * ratio);
        const [mu, my] = [u.reduce((a, b) => a + b, 0) / n, rows.reduce((a, r) => a + r.y, 0) / n];
        const top = u.reduce((a, v, i) => a + (v - mu) * (rows[i].y - my), 0), down = u.reduce((a, v) => a + (v - mu) ** 2, 0);
        const pitch = down ? top / down : 0;
        const wrong = Math.sqrt(rows.reduce((a, r, i) => a + (r.y - my - pitch * (u[i] - mu)) ** 2, 0) / n) / span;
        // When it fits in two ways, the one that agrees with the bracket you have.
        const odd = places.filter((p, i) => usual(col[i].abbr) >= 0 && usual(col[i].abbr) !== p >> 1).length;
        const cost = wrong + odd * 0.004;
        if (!best || cost < best.cost) best = { places, cost };
      }
      return;
    }
    for (let p = (places[places.length - 1] ?? -1) + 1; p <= SEEDS - (n - places.length); p++) walk([...places, p]);
  };
  walk([]);
  return best!.places;
}

/** Whose seed is whose: the four series from top to bottom, as the seeds of playoffs.ts. */
function seedsFrom(pairs: [string, string][], now: string[], divisionOf: (abbr: string) => string | undefined): string[] {
  const seedOf = (abbr: string) => now.indexOf(abbr) + 1;
  const isOne = (a: string) => seedOf(a) === 1 || seedOf(a) === 4;
  const isWild = (a: string) => seedOf(a) >= 7;
  const mixed = (p: [string, string]) => !!p[0] && !!p[1] && divisionOf(p[0]) !== divisionOf(p[1]);
  const halves = [pairs.slice(0, 2), pairs.slice(2, 4)].map(([p, q]) => {
    // In each half, the division winner with a wild card and the second with the third (always of the same division).
    const signs = (x: [string, string]) => x.reduce((n, a) => n + (!a || !seedOf(a) ? 0 : isOne(a) || isWild(a) ? 1 : -1), 0) + (mixed(x) ? 5 : 0);
    const [top, other] = signs(p) >= signs(q) ? [p, q] : [q, p];
    const home = [...other].map((a) => a && divisionOf(a)).find(Boolean);
    let [one, wild] = top;
    if (isWild(one) || isOne(wild) ? !isOne(one) : home && mixed(top) && divisionOf(wild) === home) [one, wild] = [wild, one];
    let [two, three] = other;
    if (seedOf(two) && seedOf(three) && seedOf(two) > seedOf(three)) [two, three] = [three, two];
    return { one, two, three, wild };
  });
  const [a, b] = seedOf(halves[0].one) === 4 || seedOf(halves[1].one) === 1 ? [halves[1], halves[0]] : halves;
  return [a.one, a.two, a.three, b.one, b.two, b.three, b.wild, a.wild];
}

interface Digit { n: number; x0: number; x1: number; y: number; h: number }
interface Score { x: number; y: number; at: number; line: number; text: string }

/** Loose numbers from 0 to 4, and scores such as "BOS leads 3-2". */
function numbersOf(passes: OcrWord[][]): { digits: Digit[]; scores: Score[] } {
  const digits: Digit[] = [];
  const scores: Score[] = [];
  for (const words of passes) words.forEach((w, i) => {
    const h = w.y1 - w.y0;
    const text = w.text.replace(/^[OoQ]$/, '0');
    if (/^[0-4]$/.test(text)) digits.push({ n: Number(text), x0: w.x0, x1: w.x1, y: (w.y0 + w.y1) / 2, h });
    let line = '';
    for (let k = i; k >= 0 && k > i - 5; k--) {
      if (Math.abs(words[k].y0 - w.y0) > h || (k < i && words[k + 1].x0 - words[k].x1 > h * 1.6)) break;
      line = `${words[k].text} ${line}`;
    }
    const m = w.text.match(/^\(?([0-4])[-–—]([0-4])\)?$/) ?? (/^[0-4]$/.test(w.text) && line.match(/([0-4]) ?[-–—] ?([0-4]) $/));
    if (m && !(m[1] === '4' && m[2] === '4')) scores.push({ x: Number(m[1]), y: Number(m[2]), at: (w.x0 + w.x1) / 2, line: (w.y0 + w.y1) / 2, text: line });
  });
  return { digits, scores };
}

/** The bracket in the words of a photo, or null when it does not look like one. `now`: the seeds your bracket has. */
export function parseBracket(passes: OcrWord[][], teams: LeagueTeam[], now: Record<LeagueKey, string[]>): BracketReading | null {
  const width = Math.max(1, ...passes.flat().map((w) => w.x1));
  const names = namesOf(teams);
  const spots = spotsOf(passes, names, width);
  const of = (k: LeagueKey) => spots.filter((s) => s.league === k);
  const count = (list: Spot[]) => new Set(list.map((s) => s.abbr)).size;
  if (count(of('E')) < 5 || count(of('W')) < 5) return null;
  // A conference on each side; in a list or a calendar they are mixed.
  const eastLeft = median(of('E').map(mid)) < median(of('W').map(mid));
  const cut = (median(of('E').map(mid)) + median(of('W').map(mid))) / 2;
  const placed = spots.filter((s) => (mid(s) < cut) === ((s.league === 'E') === eastLeft)).length;
  if (placed < spots.length * 0.85) return null;

  const { digits: loose, scores } = numbersOf(passes);
  // Much taller than the names, it is an edge of a box read as a number.
  const tall = median(spots.map((s) => s.h)) * 1.6;
  const digits = loose.filter((d) => d.h < tall);
  const divisionOf = (abbr: string) => teams.find((x) => x.abbr === abbr)?.division;
  const reading: BracketReading = { found: 0, seeds: { E: [], W: [] }, rounds: {}, doubtful: [], gaps: [] };
  /** Series from outside to inside: who are together in each one, to give them the scores written between them. */
  const together: [Spot, Spot][] = [];
  const winsAt = new Map<Spot, Wins>();
  const placeOfWins = new Map<Spot, number>();
  const columns = {} as Record<LeagueKey, Spot[][]>;

  for (const k of LEAGUE_KEYS) {
    const left = (k === 'E') === eastLeft;
    const cols = columnsOf(of(k), left, width);
    const first = [...cols[0]].sort((a, b) => a.y - b.y).slice(0, SEEDS);
    if (first.length < 5) return null;
    // Series of the bracket you have, from top to bottom: (1, WC2), (2, 3), (4, WC1), (5, 6).
    const usual = (abbr: string) => [0, 1, 1, 2, 3, 3, 2, 0][now[k].indexOf(abbr)] ?? -1;
    const places = placesOf(first, usual);
    // A first-round team that was not read, but is in the second round: in its half there is only one place left.
    const middle = (first[0].y + first[first.length - 1].y) / 2;
    const late: Record<number, string> = {};
    for (const s of cols[1] ?? []) {
      if (first.some((x) => x.abbr === s.abbr)) continue;
      const free = [0, 1, 2, 3].map((p) => p + (s.y < middle ? 0 : 4)).filter((p) => !places.includes(p));
      if (free.length === 1) late[free[0]] = s.abbr;
    }
    const at = (p: number) => first[places.indexOf(p)]?.abbr ?? late[p] ?? '';
    reading.seeds[k] = seedsFrom([0, 2, 4, 6].map((p) => [at(p), at(p + 1)] as [string, string]), now[k], divisionOf);
    reading.found += first.length;
    // A team can only go on from a series it is in: at most half as many in each round.
    const rounds = cols.slice(0, 4).map((c, r) => (r === 0 ? first : c.filter((s) => first.some((x) => x.abbr === s.abbr) || Object.values(late).includes(s.abbr)))).filter((c, r) => c.length > 0 && c.length <= 8 >> r);
    columns[k] = rounds;
    const slot = new Map([...first.map((s, i) => [s.abbr, places[i]] as const), ...Object.entries(late).map(([p, abbr]) => [abbr, Number(p)] as const)]);
    rounds.forEach((c, r) => {
      if (r === 3) return;
      for (const a of c) for (const b of c) if (a.y < b.y && slot.get(a.abbr)! >> (r + 1) === slot.get(b.abbr)! >> (r + 1)) together.push([a, b]);
    });
    // A name read together with its number: the number is inside, at one end.
    const inside = (s: Spot) => (s.x1 - s.x0) * 0.25;
    // Wins go on one side of the name, and the seed maybe on the other: 0 and 4 only can be wins.
    const beside = (s: Spot, right: boolean) => digits
      .filter((d) => Math.abs(d.y - s.y) < Math.max(s.h, d.h) * 0.6 && (right ? d.x0 >= s.x1 - inside(s) && d.x0 - s.x1 < width * 0.09 : d.x1 <= s.x0 + inside(s) && s.x0 - d.x1 < width * 0.09))
      .filter((d) => !spots.some((o) => o !== s && Math.abs(o.y - s.y) < s.h && (right ? o.x0 >= s.x1 && o.x0 < d.x0 : o.x1 <= s.x0 && o.x1 > d.x1)))
      .sort((a, b) => (right ? a.x0 - b.x0 : b.x1 - a.x1))[0];
    const side = (right: boolean) => rounds.flat().map((s) => beside(s, right)).filter(Boolean);
    const weight = (list: Digit[]) => list.length + list.filter((d) => d.n === 0 || d.n === WINS).length * 3;
    const [l, rr] = [weight(side(false)), weight(side(true))];
    const right = l === rr ? left : rr > l;
    const seedNumber = (abbr: string) => [1, 2, 3, 1, 2, 3][reading.seeds[k].indexOf(abbr)];
    const beside1 = first.map((s) => ({ s, d: beside(s, right) })).filter((x) => x.d && seedNumber(x.s.abbr));
    // Only the seeds: the photo shows no wins beside the names.
    const onlySeeds = beside1.length >= 4 && beside1.every((x) => x.d.n === seedNumber(x.s.abbr));
    const all = rounds.flat();
    const found = onlySeeds ? [] : all.flatMap((s) => { const d = beside(s, right); return d ? [{ s, d, x: (d.x0 + d.x1) / 2 }] : []; });
    for (const s of all) winsAt.set(s, found.find((f) => f.s === s)?.d.n ?? null);
    // The numbers are in a line: always as far from one end of the box.
    if (found.length >= 3) {
      const [a, b] = [median(found.map((f) => f.x - f.s.x0)), median(found.map((f) => f.x - f.s.x1))];
      const spread = (get: (f: (typeof found)[number]) => number) => median(found.map((f) => Math.abs(get(f))));
      const fromStart = spread((f) => f.x - f.s.x0 - a) <= spread((f) => f.x - f.s.x1 - b);
      for (const s of all) placeOfWins.set(s, fromStart ? s.x0 + a : s.x1 + b);
    }
  }
  const [fe, fw] = [columns.E[3]?.[0], columns.W[3]?.[0]];
  if (fe && fw) together.push(fe.y <= fw.y ? [fe, fw] : [fw, fe]);

  for (const { x, y, at, line, text } of scores) {
    const about = text.split(' ').map((w) => names.find((t) => t.codes.includes(plain(w)) || t.names.includes(plain(w)))?.abbr).find(Boolean);
    // The series around that score: the nearest one with both teams read.
    const near = together
      .map((p) => ({ p, dx: Math.abs((mid(p[0]) + mid(p[1])) / 2 - at), dy: Math.max(0, p[0].y - p[0].h * 3 - line, line - p[1].y - p[1].h * 3) }))
      .filter((c) => c.dx < width * 0.1 && c.dy === 0 && (!about || c.p.some((s) => s.abbr === about)))
      .sort((a, b) => Math.abs(a.p[0].y + a.p[1].y - 2 * line) - Math.abs(b.p[0].y + b.p[1].y - 2 * line) || a.dx - b.dx)[0];
    if (!near) continue;
    const [a, b] = near.p;
    if (winsAt.get(a) !== null && winsAt.get(b) !== null) continue;
    const named = about;
    // "xxx wins 4-2" with a name that was not read: better nothing than the wins of the other team.
    if (!named && x !== y && /[a-z]{3}/i.test(text)) continue;
    const [hi, lo] = [Math.max(x, y), Math.min(x, y)];
    const forA = named ? (named === a.abbr ? hi : lo) : x;
    winsAt.set(a, forA);
    winsAt.set(b, forA === x ? y : x);
  }

  for (const k of LEAGUE_KEYS) columns[k].forEach((c, r) => {
    for (const s of c) {
      const list = (reading.rounds[s.abbr] ??= []);
      while (list.length < r) list.push(null);
      list[r] = winsAt.get(s) ?? null;
      const x = placeOfWins.get(s);
      if (list[r] === null && x !== undefined) reading.gaps.push({ abbr: s.abbr, round: r, x, y: s.y, h: s.h });
      if (!s.exact && r === 0) reading.doubtful.push(s.abbr);
    }
  });
  return reading;
}

/** What cannot be: a team that goes on won its series, so four wins of its rival were read wrong. */
export function settle(reading: BracketReading): BracketReading {
  const goesOn = (abbr: string, round: number) => (reading.rounds[abbr]?.length ?? 0) > round + 1;
  for (const k of LEAGUE_KEYS) {
    const s = reading.seeds[k];
    const order = [s[0], s[7], s[1], s[2], s[3], s[6], s[4], s[5]];
    for (let round = 0; round < 3; round++) for (const group of [0, 1, 2, 3].slice(0, 4 >> round)) {
      const size = 2 << round;
      const here = order.slice(group * size, (group + 1) * size).filter((a) => a && (reading.rounds[a]?.length ?? 0) > round);
      const winner = here.find((a) => goesOn(a, round));
      const full = here.filter((a) => reading.rounds[a][round] === WINS);
      if (winner) reading.rounds[winner][round] = WINS;
      for (const a of here) if (a !== winner && (winner || full.length > 1) && reading.rounds[a][round] === WINS) reading.rounds[a][round] = null;
    }
  }
  return reading;
}
