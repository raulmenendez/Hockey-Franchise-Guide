/**
 * «Sincroniza con fotos»: reads photos of your save on the device (Tesseract OCR, free, nothing
 * is uploaded) and tells which screen each one is: standings, results of your games, the playoff bracket or a roster.
 */
import { DEFAULT_PREP, loadImage, readCharacters, readLines, recognizeNames, recognizeTable, type OcrWord } from './ocr';
import { RIVAL_CHARACTERS, SCORE_CHARACTERS, findGrids, looksLikeCalendar, readRivals, readScores } from './calendarOcr';
import { lastLikelyDay } from './leagueResults';
import { readFigures } from './gameDigits';
import { looksLikeBoxScores, looksLikeHub, looksLikeStandingsList, readBoxScores, readStandingsList, recordsUnderNames, saveDate, type BoxGame, type Opponent, type Reader, type TeamRecord } from './nhlScreens';
import { looksLikeTrade } from './tradeOcr';
import { looksLikeLeaders, readLeaders, type LeadersRead } from './leadersOcr';
import { looksLikeFinal, readFinal } from './finalOcr';
import { looksLikeGrudge, looksLikeMatchup, maybeMatchup, readGrudge, readMatchup } from './matchupOcr';
import { PREVIEW_STATS, mergeDrafts, swapSides, type PreviewDraft } from './preview';
import { looksLikeXFactors, readXFactors, type XFactorsRead } from './xfactorOcr';
import { parseBracket, settle, type BracketReading } from './bracketOcr';
import { playoffsOf, saveSeeds } from './playoffs';
import { saveRows } from './saveStandings';
import { readRoster, type OcrRow } from './rosterOcr';
import { matchPlayer, teamOfNames } from './players';
import { teamsOf, myTeam, nickname, type LeagueTeam } from './league';
import { inSeason, ownCalendar } from './mySchedule';
import { GAMES, OPENING_DAY, addDays, gameKey, type Game } from './schedule';
import { FREE_AGENT, isFreeAgent, isRetired, type Franchise, type GameStats, type Player, type Score } from './types';

/** final: the end of one of your games, with the stats of both teams · scores: Box Scores, with the games of the whole league · hub: the main screen, with the next game · matchup: one of its panels about that game · leaders: the best of the league in a stat. */
export type PhotoKind = 'standings' | 'results' | 'calendar' | 'scores' | 'hub' | 'playoffs' | 'roster' | 'xfactors' | 'final' | 'matchup' | 'leaders';

/** ok: the W-L-OTL agrees with the points or the games read beside it · unchecked: neither of them, but the games played look right · check: something doesn't add up. */
export type ReadStatus = 'ok' | 'unchecked' | 'check';
export interface StandRow { abbr: string; w: number; l: number; otl: number; include: boolean; status?: ReadStatus; suggestion?: { w: number; l: number; otl: number } }
export interface ResultRow { key: string; game?: Game; date: string; rival: string; mine: number; theirs: number; ot?: boolean; /** The screen does not say if it went past regulation, and it could have */ askOt?: boolean; include: boolean; raw: string }
/** The stats of one of your games, yours first. `doubts`: the numbers to look at («shots-0»: yours). */
export interface FinalStats { game?: Game; rival: string; stats: GameStats; doubts: string[] }

/** A game for your calendar, from the second season on: new, or not as you have it. Played ones bring their result, yours first. */
export interface GameRow { date: string; /** '' when the photo does not say who: played games only show the logo */ rival: string; away: boolean; result?: Score; include: boolean; /** Not read clearly */ check: boolean; /** What your calendar has that day */ was?: Game }

export interface PhotoRead {
  kind: PhotoKind | null;
  text: string;
  standings: StandRow[];
  results: ResultRow[];
  /** Games for your calendar, from the second season on */
  schedule?: GameRow[];
  /** Games of your calendar that the photo confirms */
  known?: number;
  roster: OcrRow[];
  /** Team whose roster it seems to be (a team name in the photo), if any */
  rosterTeam?: string;
  bracket?: BracketReading;
  xfactors?: XFactorsRead;
  leaders?: LeadersRead;
  final?: FinalStats;
  /** What the game says before one of your games */
  preview?: PreviewDraft;
  /** Games of the other teams, from Box Scores */
  league?: BoxGame[];
  /** Day the save is on, when the screen says so */
  date?: string;
  /** Teams of a table of the standings, from top to bottom */
  table?: string[];
  /** It is a trade offer, which is read where trades are prepared */
  trade?: true;
}

const letters = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ');

/** Names the game may show for a team: full name, nickname, city, abbreviation. */
function namesOf(t: LeagueTeam) {
  return [t.name, nickname(t), t.abbr].map((x) => letters(x).trim()).filter(Boolean);
}

/** Smallest edit distance between `needle` and any piece of `hay` (Sellers): tolerates OCR typos. */
function fuzzyFind(hay: string, needle: string): number {
  const m = needle.length;
  let prev = Array.from({ length: m + 1 }, (_, i) => i);
  let best = prev[m];
  for (let j = 1; j <= hay.length; j++) {
    const cur = [0];
    for (let i = 1; i <= m; i++) cur[i] = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (needle[i - 1] === hay[j - 1] ? 0 : 1));
    best = Math.min(best, cur[m]);
    prev = cur;
  }
  return best;
}

/**
 * Which team a line is about: the longest name it contains (abbreviations must be whole words).
 * Long names allow one OCR typo (two from 10 letters): "Islanders" read as "Islandars".
 */
export function matchTeam(line: string, teams: LeagueTeam[]): LeagueTeam | undefined {
  const hay = ` ${letters(line).replace(/\s+/g, ' ')} `;
  const flat = hay.replace(/\s/g, '');
  let best: { t: LeagueTeam; len: number; dist: number } | undefined;
  for (const t of teams) {
    for (const n of namesOf(t)) {
      const short = n.length <= 3;
      let dist = (short ? hay.includes(` ${n} `) : hay.includes(n)) ? 0 : Infinity;
      const needle = n.replace(/\s/g, '');
      if (dist && !short && needle.length >= 6) {
        const d = fuzzyFind(flat, needle);
        if (d <= (needle.length >= 10 ? 2 : 1)) dist = d;
      }
      if (dist === Infinity) continue;
      if (!best || dist < best.dist || (dist === best.dist && n.length > best.len)) best = { t, len: n.length, dist };
    }
  }
  return best?.t;
}

const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : undefined);

type Split = { w: number; l: number; otl: number };

/**
 * W-L-OTL among the numbers after a team's name. The columns change with the screen (GP W L OTL PTS,
 * PTS GP W L OTL, or W L OTL alone), so the split that agrees with the points and the games wins.
 */
function splitOf(nums: number[]): { split: Split; status: ReadStatus; suggestion?: Split } | null {
  const near = nums.slice(0, 6);
  const at = (i: number): Split | null => (i + 2 < near.length && near[i] + near[i + 1] + near[i + 2] <= GAMES ? { w: near[i], l: near[i + 1], otl: near[i + 2] } : null);
  let best: { split: Split; score: number } | null = null;
  for (let i = 0; i < 3; i++) {
    const split = at(i);
    if (!split) continue;
    const others = near.filter((_, j) => j < i || j > i + 2);
    const gp = split.w + split.l + split.otl;
    const score = Number(others.includes(gp)) + Number(others.includes(2 * split.w + split.otl));
    if (!best || score > best.score) best = { split, score };
  }
  if (!best) return null;
  // With games and points on the row, both must agree: one alone may be a misread number that happens to fit.
  if (best.score === 2 || (best.score && near.length < 5)) return { split: best.split, status: 'ok' };
  // GP W L OTL PTS with one misread column: the other two give it.
  if (near.length >= 5) {
    const [gp, w, l, otl, pts] = near;
    const fixes = [{ w: (pts - otl) / 2, l, otl }, { w, l, otl: pts - 2 * w }, { w, l: gp - w - otl, otl }]
      .filter((x) => [x.w, x.l, x.otl].every((n) => Number.isInteger(n) && n >= 0) && x.w + x.l + x.otl === gp && 2 * x.w + x.otl === pts);
    if (!best.score || fixes.length) return { split: { w, l, otl }, status: 'check', suggestion: fixes[0] };
  }
  return { split: best.split, status: 'unchecked' };
}

/** Standings rows: a team and its W-L-OTL, checked with the games and the points when they are there. */
export function parseStandings(text: string, teams: LeagueTeam[]): StandRow[] {
  const out: StandRow[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const t = matchTeam(raw, teams);
    if (!t || out.some((r) => r.abbr === t.abbr)) continue;
    // Team names carry no digits: the numbers after the name are the columns; a rank before it is skipped.
    const low = raw.toLowerCase();
    const at = Math.max(...[nickname(t), t.name, t.abbr].map((n) => { const i = low.lastIndexOf(n.toLowerCase()); return i >= 0 ? i + n.length : -1; }));
    const after = raw.slice(Math.max(0, at)).replace(/(?<=\d)[Oo]|[Oo](?=\d)|(?<=\s)[Oo](?=\s)/g, '0');
    const nums = [...after.matchAll(/(?<![.,\d+])(\d{1,3})(?![.,\d])/g)].map((m) => Number(m[1])).filter((n) => n <= 2 * GAMES);
    const read = splitOf(nums);
    if (read) out.push({ abbr: t.abbr, ...read.split, include: true, status: read.status, suggestion: read.suggestion });
  }
  // Everyone has played about the same games: a row far from the rest needs a look.
  const count = (r: Split) => r.w + r.l + r.otl;
  const games = median(out.filter((r) => r.status === 'ok').map(count)) ?? median(out.map(count));
  for (const r of out) if (r.status === 'unchecked' && games !== undefined && Math.abs(count(r) - games) > 6) r.status = 'check';
  // A row that does not add up is not applied until you look at it.
  for (const r of out) r.include = r.status !== 'check';
  return out;
}

const MONTHS: Record<string, number> = { jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, oct: 10, nov: 11, dec: 12, dic: 12 };
/** Year of a month (1-12) of a season: it starts in September. */
const yearOf = (season: number, month: number) => (month >= 9 ? season : season + 1);

function dateIn(line: string, season: number): string | undefined {
  const pad = (n: number) => String(n).padStart(2, '0');
  const slash = line.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (slash) {
    const m = Number(slash[1]), d = Number(slash[2]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return `${yearOf(season, m)}-${pad(m)}-${pad(d)}`;
  }
  const words = line.toLowerCase().match(/\b([a-z]{3})[a-z]*\.?\s+(\d{1,2})\b|\b(\d{1,2})\s+([a-z]{3})[a-z]*\b/);
  if (words) {
    const mon = MONTHS[words[1] ?? words[4]];
    const d = Number(words[2] ?? words[3]);
    if (mon && d >= 1 && d <= 31) return `${yearOf(season, mon)}-${pad(mon)}-${pad(d)}`;
  }
  return undefined;
}

/** Results of your games: lines like "W 5-3", "OTL 2-3", "G 4-1" (with a date or rival when shown). */
export function parseResults(text: string, f: Franchise, games: Game[]): ResultRow[] {
  const teams = teamsOf(f);
  const me = myTeam(f);
  const out: ResultRow[] = [];
  const taken = new Set<string>();
  const results = f.results ?? {};
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.replace(/[Oo](?=\d)/g, '0').match(/\b(OTL|SOL|OTW|SOW|PP|[WLGP])\s*[,.]?\s*(\d{1,2})\s*[-–—:]\s*(\d{1,2})\b\s*\/?\s*(\(?(?:OT|SO|F\/OT|F\/SO)\b)?/i);
    if (!m) continue;
    const won = /^(W|G|OTW|SOW)$/i.test(m[1]);
    const ot = m[1].length > 1 || !!m[4];
    const x = Number(m[2]), y = Number(m[3]);
    if (x === y) continue;
    const mine = won ? Math.max(x, y) : Math.min(x, y);
    const theirs = won ? Math.min(x, y) : Math.max(x, y);
    const date = dateIn(raw, f.season || 2026);
    const rival = matchTeam(raw.replace(m[0], ' '), teams.filter((t) => t.abbr !== me?.abbr));
    const open = (g: Game) => !taken.has(gameKey(g));
    let game = date ? games.find((g) => g.date === date && open(g) && (!rival || g.rival === rival.abbr)) : undefined;
    if (!game && rival) game = games.find((g) => g.rival === rival.abbr && open(g) && !results[gameKey(g)]);
    if (!game && !rival && !date) game = games.find((g) => open(g) && !results[gameKey(g)]);
    if (game) taken.add(gameKey(game));
    out.push({
      key: game ? gameKey(game) : `${out.length}-${raw}`, game, date: game?.date ?? date ?? '', rival: game?.rival ?? rival?.abbr ?? '?',
      mine, theirs, ...(ot && Math.abs(mine - theirs) === 1 ? { ot: true } : {}), include: !!game, raw,
    });
  }
  return out;
}

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_ES: Record<string, number> = { ene: 0, abr: 3, ago: 7, dic: 11 };
/** Month of a word like "Jul", "JULY" or "julio" (0–11), allowing one wrong letter. */
function monthOf(word: string): number | null {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length < 3 || w.length > 9) return null;
  const head = w.slice(0, 3);
  if (head in MONTH_ES) return MONTH_ES[head];
  const exact = MONTH_KEYS.indexOf(head);
  if (exact >= 0) return exact;
  if (w.length > 4) return null;
  const close = MONTH_KEYS.filter((m) => [...m].filter((c, i) => c === head[i]).length === 2);
  return close.length === 1 ? MONTH_KEYS.indexOf(close[0]) : null;
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

const MONTH_NAMES = [
  ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
  ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
];
/**
 * The month (0–11) in the title of a calendar ("NOVEMBER 2026"). One reading may miss the title and
 * the other have it, so it is looked for in both. Whole names go first; short ones must be exact,
 * because the rivals in the squares look like months ("VAN" and "Jan").
 */
function titleMonth(reads: { words: OcrWord[] }[]): number | undefined {
  const all = reads.flatMap((r) => r.words.map((w) => letters(w.text).trim()));
  for (const w of all) for (const names of MONTH_NAMES) if (names.includes(w)) return names.indexOf(w);
  for (const w of all) if (w.length === 3 && (MONTH_KEYS.includes(w) || w in MONTH_ES)) return monthOf(w) ?? undefined;
  return undefined;
}

interface Label { day: string; x: number; y: number; h: number }

/**
 * Day labels of a month grid: "Jul 5" pairs, or bare day numbers when the photo shows the month
 * once in its header ("JULY 2026"); a number is only a label when nothing next to it is a score.
 */
function calendarLabels(words: OcrWord[], season: number, month: number): Label[] {
  const labels: Label[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    const month = monthOf(words[i].text);
    if (month === null) continue;
    const next = words[i + 1];
    const n = Number(next.text.replace(/[^\d]/g, ''));
    const h = words[i].y1 - words[i].y0;
    if (!/^\d{1,2}[^\d]?$/.test(next.text) || n < 1 || n > 31) continue;
    if (Math.abs(next.y0 - words[i].y0) > h || next.x0 - words[i].x1 > h * 2.5) continue;
    labels.push({ day: iso(yearOf(season, month + 1), month, n), x: words[i].x0, y: words[i].y0, h });
  }
  if (labels.length >= 3) return labels;
  // Bare numbers under a month header.
  const bare: Label[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!/^\d{1,2}$/.test(w.text)) continue;
    const n = Number(w.text);
    if (n < 1 || n > 31) continue;
    const h = w.y1 - w.y0;
    const near = [words[i - 1], words[i + 1]].filter((x) => x && Math.abs(x.y0 - w.y0) < h && Math.min(Math.abs(x.x0 - w.x1), Math.abs(w.x0 - x.x1)) < h);
    if (near.some((x) => /^[-–—:]|^[WLGP]$/i.test(x.text) || /[-–—:]$/.test(x.text))) continue;
    bare.push({ day: iso(yearOf(season, month + 1), month, n), x: w.x0, y: w.y0, h });
  }
  // Keep them only when they look like a grid: several rows with growing days.
  const ordered = [...bare].sort((a, b) => a.y - b.y || a.x - b.x);
  const growing = ordered.filter((l, i) => i === 0 || l.day >= ordered[i - 1].day).length;
  return bare.length >= 5 && growing >= bare.length * 0.7 ? bare : [];
}

const med = (xs: number[], fallback: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : fallback);

/**
 * Results in a photo of the season calendar: a month grid where each played day shows W/L and the
 * score. Each score goes to the day of its square (voted by the nearest labels, 7 days a row).
 */
export function parseCalendarWords(words: OcrWord[], season: number, month: number) {
  const labels = calendarLabels(words, season, month);
  if (!labels.length) return { labels: 0, games: [] as { date: string; mine: number; theirs: number; won?: boolean; raw: string }[] };
  const xs = [...new Set(labels.map((l) => l.x))].sort((a, b) => a - b);
  const ys = [...new Set(labels.map((l) => l.y))].sort((a, b) => a - b);
  const gaps = (list: number[], min: number) => list.slice(1).map((v, i) => v - list[i]).filter((g) => g > min);
  const lineH = med(labels.map((l) => l.h), 30);
  const colW = med(gaps(xs, lineH * 2), lineH * 6);
  const rowH = med(gaps(ys, lineH * 1.5), lineH * 4);
  const top = Math.min(...labels.map((l) => l.y));
  const left = Math.min(...labels.map((l) => l.x)) - colW / 2;
  const out = new Map<string, { date: string; mine: number; theirs: number; won?: boolean; raw: string }>();
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.y0 < top || w.x0 < left) continue;
    const m = w.text.replace(/[Oo](?=\d)|(?<=\d)[Oo]/g, '0').match(/^([WLGPwlgp])?[^\d]*(\d{1,2})\s*[-–—~:]\s*(\d{1,2})[^\d]*$/);
    if (!m) continue;
    const a = Number(m[2]), b = Number(m[3]);
    if (a === b || a > 15 || b > 15) continue;
    // W/L stuck to the score or in the word before it.
    const prev = words[i - 1];
    const tag = (m[1] ?? (prev && Math.abs(prev.y0 - w.y0) < lineH && /^[WLGP]$/i.test(prev.text) ? prev.text : '')).toUpperCase();
    const won = tag ? tag === 'W' || tag === 'G' : undefined;
    const mine = won === undefined ? a : won ? Math.max(a, b) : Math.min(a, b);
    const theirs = won === undefined ? b : won ? Math.min(a, b) : Math.max(a, b);
    const near = labels
      .map((l) => ({ l, dist: Math.hypot((w.x0 - l.x) / colW, (w.y0 - l.y - rowH * 0.45) / rowH) }))
      .sort((p, q) => p.dist - q.dist)
      .slice(0, 3);
    const votes = new Map<string, number>();
    for (const { l, dist } of near) {
      const dc = Math.round((w.x0 - l.x) / colW);
      const dr = Math.round((w.y0 - l.y - rowH * 0.45) / rowH);
      const day = addDays(l.day, dr * 7 + dc);
      votes.set(day, (votes.get(day) ?? 0) + 1 / (1 + dist));
    }
    const date = [...votes.entries()].sort((p, q) => q[1] - p[1])[0]?.[0];
    if (date && !out.has(date)) out.set(date, { date, mine, theirs, won, raw: `${tag} ${a}-${b}`.trim() });
  }
  return { labels: labels.length, games: [...out.values()].sort((p, q) => p.date.localeCompare(q.date)) };
}

/** Calendar results matched to your games: the one of that day, else the nearest open one within 3 days. */
function calendarResults(found: { date: string; mine: number; theirs: number; raw: string }[], games: Game[]): ResultRow[] {
  const taken = new Set<string>();
  return found.map((r, i) => {
    const days = (d: string) => Math.abs(Date.parse(d) - Date.parse(r.date)) / 864e5;
    const game = games.find((g) => g.date === r.date && !taken.has(gameKey(g)))
      ?? games.filter((g) => !taken.has(gameKey(g)) && days(g.date) <= 3).sort((a, b) => days(a.date) - days(b.date))[0];
    if (game) taken.add(gameKey(game));
    return { key: game ? gameKey(game) : `cal-${i}-${r.date}`, game, date: r.date, rival: game?.rival ?? '?', mine: r.mine, theirs: r.theirs, include: !!game, raw: `${r.date} ${r.raw}` };
  });
}

const TRUST: Record<ReadStatus, number> = { ok: 2, unchecked: 1, check: 0 };
/** The standings of the two readings of a photo: each team from the one that adds up, the first when both do. */
function mergeStandings(a: StandRow[], b: StandRow[]): StandRow[] {
  const trust = (r: StandRow) => TRUST[r.status ?? 'check'];
  const out = a.map((r) => { const o = b.find((x) => x.abbr === r.abbr); return o && trust(o) > trust(r) ? o : r; });
  // A team only the second one has goes below the one above it there: the order of the photo settles the ties.
  b.forEach((r, i) => {
    if (!out.some((x) => x.abbr === r.abbr)) out.splice(i ? out.findIndex((x) => x.abbr === b[i - 1].abbr) + 1 : 0, 0, r);
  });
  return out;
}
/** A table of teams, not a calendar: its title says so, or it has teams whose numbers add up, which a grid of days never has. */
const isStandings = (rows: StandRow[], text: string) => /\bstandings\b|\bclasificaci/i.test(text) || rows.filter((r) => r.status === 'ok').length >= 4;

/** Results with their exact day, matched to your games. The ones before the first game are the preseason, which does not count. */
function datedResults(found: { date: string; mine: number; theirs: number; ot: boolean; away?: boolean; rival?: string; raw: string }[], games: Game[]): ResultRow[] {
  return found.filter((r) => !games.length || r.date >= games[0].date).map((r) => {
    const game = games.find((g) => g.date === r.date);
    const fits = !!game && (r.away === undefined || r.away === game.away) && (!r.rival || r.rival === game.rival);
    return {
      key: fits ? gameKey(game) : `day-${r.date}`, game: fits ? game : undefined, date: r.date, rival: fits ? game.rival : r.rival ?? '?',
      mine: r.mine, theirs: r.theirs, ...(r.ot ? { ot: true } : {}), include: fits, raw: `${r.date} ${r.raw}`,
    };
  });
}

/** Games read for your calendar, from the second season on: only the ones it does not have yet, or has in another way. */
function calendarRows(found: { date: string; rival?: string; away?: boolean; sure: boolean; result?: Score }[], f: Franchise, games: Game[]): GameRow[] {
  return found.flatMap((r) => {
    const was = games.find((g) => g.date === r.date);
    if (was && (!r.rival || r.rival === was.rival) && (r.away === undefined || r.away === was.away)) return [];
    const rival = r.rival ?? was?.rival ?? '';
    const check = !r.sure || !rival || r.away === undefined;
    // The preseason is in the calendar of the game too, and it does not count.
    const counts = inSeason(f.season, r.date);
    if (counts === false) return [];
    return [{ date: r.date, rival, away: r.away ?? was?.away ?? false, result: r.result, check, include: !!rival && !!counts, was }];
  });
}

const rowOf = ({ abbr, w, l, otl, sure }: TeamRecord): StandRow => ({ abbr, w, l, otl, include: sure, status: sure ? 'ok' : 'check' });

const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
/**
 * Which of your games a final screen is about: the one of its day. If the save has already moved on or the day
 * was not read, the nearest one against that rival, without a result if possible.
 */
function finalGame(f: Franchise, games: Game[], rival: string | undefined, date: string | undefined): Game | undefined {
  const own = games.filter((g) => !rival || g.rival === rival);
  if (date) return own.find((g) => g.date === date) ?? (rival ? own.filter((g) => g.date < date && daysApart(g.date, date) <= 3).pop() : undefined);
  const day = f.currentDate ?? OPENING_DAY;
  const near = own.filter((g) => rival && daysApart(g.date, day) <= 7).sort((a, b) => daysApart(a.date, day) - daysApart(b.date, day));
  return near.find((g) => !f.results?.[gameKey(g)]) ?? near[0];
}

/** The end of a game: its result and the stats of both teams. */
async function readFinalScreen(passes: OcrWord[][], texts: string[], f: Franchise, games: Game[], reader: Reader): Promise<PhotoRead | null> {
  const me = myTeam(f)?.abbr;
  const read = await readFinal(passes, teamsOf(f), reader);
  if (!read) return null;
  const [left, right] = read.teams;
  const base = { kind: 'final' as const, text: texts[0], standings: [], results: [], roster: [], date: saveDate(texts, f.season || 2026) };
  // One name is enough to know which side is yours. With none, or when it is a game of others, nothing is noted.
  const mine = left === me ? 0 : right === me ? 1 : left && !right ? 1 : right && !left ? 0 : -1;
  const raw = `${left ?? '?'} ${read.score?.join('-') ?? '?'} ${right ?? '?'}`;
  if (!me || mine < 0) return { ...base, date: undefined, results: read.score ? [{ key: `final-${raw}`, date: '', rival: '?', mine: read.score[0], theirs: read.score[1], include: false, raw }] : [] };
  const rival = read.teams[1 - mine];
  const game = finalGame(f, games, rival, base.date);
  const turn = <T,>(p: [T, T]): [T, T] => (mine ? [p[1], p[0]] : p);
  const final: FinalStats = {
    game, rival: game?.rival ?? rival ?? '?',
    stats: Object.fromEntries(Object.entries(read.stats).map(([k, v]) => [k, turn(v)])),
    doubts: read.doubts.map((d) => (mine ? d.replace(/[01]$/, (n) => String(1 - Number(n))) : d)),
  };
  const results: ResultRow[] = [];
  if (read.score) {
    const [a, b] = turn(read.score);
    // A draw is not the end of a game.
    const ended = game && a !== b ? game : undefined;
    const close = Math.abs(a - b) === 1;
    results.push({
      key: ended ? gameKey(ended) : `final-${raw}`, game: ended, date: game?.date ?? base.date ?? '', rival: final.rival, mine: a, theirs: b,
      ...(close ? { askOt: true, ...(ended && f.results?.[gameKey(ended)]?.[2] ? { ot: true } : {}) } : {}), include: !!ended && read.scoreSure, raw,
    });
  }
  return { ...base, results, final };
}

/** The game a panel of the hub is about: the next one, against that rival when a name says who it is. */
const comingGame = (f: Franchise, games: Game[], date?: string, rival?: string) => games.find((g) => g.date >= (date ?? f.currentDate ?? OPENING_DAY) && (!rival || g.rival === rival));

/** «Matchup» and «Grudge Match», with your team first, and the result of the last game between both if you had not noted it. */
async function readPreview(passes: OcrWord[][], texts: string[], f: Franchise, games: Game[], reader: Reader, date?: string): Promise<{ preview?: PreviewDraft; results: ResultRow[] }> {
  const me = myTeam(f)?.abbr;
  const teams = teamsOf(f);
  const players = f.players.filter((p) => !isFreeAgent(p) && !isRetired(p));
  const teamOf = (p?: Player) => (!p ? undefined : p.team ? teams.find((x) => x.name === p.team)?.abbr : me);
  // In both panels the visitor is on the left.
  const byPlace = (game?: Game) => (game ? !game.away : false);
  let preview: PreviewDraft | undefined;
  const results: ResultRow[] = [];

  const m = me && looksLikeMatchup(texts) ? await readMatchup(passes, players, reader) : null;
  if (m) {
    const [left, right] = m.leaders.map((l) => teamOf(l.player));
    // The leaders say which side is yours. Two players of other teams: not one of your games.
    const known = left === right ? undefined : left === me ? false : right === me ? true : left && right ? null : left ? true : false;
    if (known !== null) {
      const rival = known === undefined ? undefined : known ? left : right;
      const game = comingGame(f, games, date, rival);
      const draft: PreviewDraft = {
        game, rival: game?.rival ?? rival ?? '?',
        cells: {
          ...Object.fromEntries(PREVIEW_STATS.flatMap(({ key }) => { const p = m.stats[key]; return p ? [[key, p.map((x) => x.value)], [`${key}-rank`, p.map((x) => String(x.rank ?? ''))]] : []; })),
          points: [String(m.leaders[0].points ?? ''), String(m.leaders[1].points ?? '')],
        },
        leaders: [m.leaders[0].name, m.leaders[1].name],
        doubts: m.doubts.map((d) => d.replace(/-([01])-rank$/, '-rank-$1')),
      };
      preview = (known ?? byPlace(game)) ? swapSides(draft) : draft;
      if (known === undefined) preview.guess = true;
    }
  }

  const g = me && looksLikeGrudge(texts) ? await readGrudge(passes, players, reader) : null;
  if (g) {
    const starTeam = teamOf(g.star?.player);
    const meetings = (x: Game) => games.filter((y) => y.rival === x.rival && y.date < x.date);
    const next = comingGame(f, games, date, starTeam !== me ? starTeam : undefined);
    // The save of the app may lag behind: as many games between both as the record says.
    const fits = !g.record || !next || meetings(next).length === g.record[0] + g.record[1];
    const game = fits ? next : games.find((x) => x.date >= next.date && (!starTeam || starTeam === me || x.rival === starTeam) && meetings(x).length === g.record![0] + g.record![1]) ?? next;
    const before = game ? meetings(game) : [];
    const last = before[before.length - 1];
    const saved = last && f.results?.[gameKey(last)];
    // Whose goals are the ones on the left: the result you noted says it, and if not, that the first star plays for the winner.
    const [a, b] = g.last ?? [0, 0];
    const noted = saved && a !== b ? (saved[0] === a && saved[1] === b ? false : saved[0] === b && saved[1] === a ? true : undefined) : undefined;
    const flip = noted ?? (starTeam && a !== b ? (starTeam === me) !== (a > b) : undefined);
    const text = (p?: [number, number]): [string, string] | undefined => p && [String(p[0]), String(p[1])];
    const [record, score] = [text(g.record), text(g.last)];
    const draft: PreviewDraft = {
      game, rival: game?.rival ?? (starTeam !== me ? starTeam : undefined) ?? '?',
      cells: { ...(record ? { record } : {}), ...(score ? { last: score } : {}) },
      ...(g.star ? { star: { name: g.star.name, ...(starTeam ? { team: starTeam } : {}), stats: g.star.stats } } : {}),
      doubts: [
        ...g.doubts.flatMap((d) => (d === 'record' || d === 'last' ? [`${d}-0`, `${d}-1`] : ['star'])),
        ...(fits ? [] : ['record-0', 'record-1']),
        // It is not the one you noted.
        ...(saved && noted === undefined ? ['last-0', 'last-1'] : []),
      ],
    };
    const own = (flip ?? byPlace(game)) ? swapSides(draft) : draft;
    if (flip === undefined) own.guess = true;
    preview = mergeDrafts(preview, own);
    if (last && !saved && g.last && a !== b && flip !== undefined) {
      const [mine, theirs] = own.cells.last!.map(Number);
      results.push({
        key: gameKey(last), game: last, date: last.date, rival: last.rival, mine, theirs, ...(Math.abs(a - b) === 1 ? { askOt: true } : {}),
        // Only when it is surely that game: they have not met more times than your schedule says.
        include: fits && !g.doubts.includes('last') && !!g.record && g.record[0] + g.record[1] === before.length, raw: `${a}-${b}`,
      });
    }
  }
  return { preview, results };
}

const readerOf = (img: HTMLImageElement): Reader => ({ lines: (boxes, characters) => readLines(img, boxes, characters), figures: (boxes, lettering) => readFigures(img, boxes, lettering) });

/** The screens of NHL 27 with small or scattered texts, read piece by piece. Null when the photo is none of them. */
async function readGameScreen(img: HTMLImageElement, passes: OcrWord[][], texts: string[], f: Franchise, games: Game[], known?: 'calendar' | 'standings', opponent?: Opponent): Promise<PhotoRead | null> {
  const teams = teamsOf(f), me = myTeam(f)?.abbr;
  const season = f.season || 2026;
  const later = ownCalendar(f);
  const reader = readerOf(img);
  const nothing = { text: texts[0], standings: [], results: [], roster: [] };
  const date = saveDate(texts, season);
  if (looksLikeFinal(texts)) return readFinalScreen(passes, texts, f, games, reader);
  if (looksLikeBoxScores(texts)) {
    const last = lastLikelyDay(f, date);
    const box = await readBoxScores(passes, teams, season, reader, opponent, last);
    if (!box.records.length) return null;
    // Yours go with your results; from the second season on, the ones your calendar does not have go to it.
    const own = (g: BoxGame) => g.away === me || g.home === me;
    const mine = box.games.flatMap((g) => {
      if (!own(g) || !g.goals) return [];
      const away = g.away === me, [x, y] = g.goals;
      return [{ date: g.date, mine: away ? x : y, theirs: away ? y : x, ot: g.ot, away, rival: away ? g.home : g.away, sure: g.sure, raw: `${g.away} ${x}-${y} ${g.home}` }];
    });
    const schedule = later ? calendarRows(mine.map((g) => ({ ...g, result: [g.mine, g.theirs, ...(g.ot ? [1] : [])] as Score })), f, games).map((r) => (last && r.date > last ? { ...r, include: false } : r)) : undefined;
    const results = datedResults(mine, games).filter((r) => r.game || !later).map((r) => (last && r.date > last ? { ...r, include: false } : r));
    return { ...nothing, kind: 'scores', standings: box.records.map(rowOf), results, schedule, league: box.games.filter((g) => !own(g)), date };
  }
  const calendar = known === 'calendar' || looksLikeCalendar(texts);
  const panel = !calendar && (known === 'standings' || looksLikeStandingsList(texts));
  const about = !calendar && !panel && (looksLikeMatchup(texts) || looksLikeGrudge(texts)) ? await readPreview(passes, texts, f, games, reader, date) : undefined;
  if (!calendar && !panel && !looksLikeHub(texts) && !about?.preview) return null;
  const own = recordsUnderNames(passes, teams, reader);
  const list = calendar || panel ? readStandingsList(passes, teams, reader) : [];
  const standings = [...list, ...own.filter((r) => !list.some((x) => x.abbr === r.abbr))].map(rowOf);
  if (panel && list.length >= 4) return { ...nothing, kind: 'standings', standings, date, table: list.map((r) => r.abbr) };
  if (!calendar) {
    const hub = looksLikeHub(texts) && (own.length > 0 || !!date);
    return hub || about?.preview ? { ...nothing, kind: hub ? 'hub' : 'matchup', standings: own.map(rowOf), date, ...about } : null;
  }
  const months: ResultRow[][] = [];
  if (later) {
    // Your calendar may still be empty: without the title of the month, the numbers of the grid decide.
    const [grid] = findGrids(passes, season);
    if (!grid) return standings.length ? { ...nothing, kind: 'standings', standings, date, table: list.map((r) => r.abbr) } : null;
    const scores = await readScores(grid, (boxes) => readLines(img, boxes, SCORE_CHARACTERS));
    const rivals = await readRivals(grid, scores, teams.map((x) => x.abbr).filter((x) => x !== me), (boxes) => readLines(img, boxes, RIVAL_CHARACTERS));
    const found = [...scores.map((s) => ({ date: s.date, away: s.away, sure: !!s.sure, result: (s.ot ? [s.mine, s.theirs, 1] : [s.mine, s.theirs]) as Score })), ...rivals];
    const schedule = calendarRows(found, f, games).sort((a, b) => a.date.localeCompare(b.date));
    const results = datedResults(scores, games).filter((r) => r.game);
    return { ...nothing, kind: 'calendar', standings, results, schedule, known: found.filter((r) => games.some((g) => g.date === r.date) && !schedule.some((x) => x.date === r.date)).length, date, table: list.map((r) => r.abbr) };
  }
  for (const grid of findGrids(passes, season)) {
    months.push(datedResults(await readScores(grid, (boxes) => readLines(img, boxes, SCORE_CHARACTERS)), games));
  }
  // The month whose days are the ones of your games.
  const fits = (rows: ResultRow[]) => rows.reduce((n, r) => n + (r.game ? 1 : -1), 0);
  months.sort((a, b) => fits(b) - fits(a));
  const grid = months.length === 1 || (months.length > 1 && fits(months[0]) > fits(months[1]));
  const results = grid ? months[0] : [];
  if (!grid && !standings.length) return null;
  return { ...nothing, kind: grid ? 'calendar' : 'standings', standings, results, date, table: list.map((r) => r.abbr) };
}

/** Reads one photo and guesses which screen it is. */
export async function readSyncPhoto(file: File, f: Franchise, games: Game[], onProgress?: (p: number) => void, opponent?: Opponent): Promise<PhotoRead> {
  const img = await loadImage(file);
  const reads = await recognizeTable(img, DEFAULT_PREP, onProgress);
  const teams = teamsOf(f);
  const standings = mergeStandings(parseStandings(reads[0].text, teams), parseStandings(reads[1].text, teams));
  // The bracket: a conference on each side of the screen. Loose words, so it is read again word by word.
  const seeds = saveSeeds(playoffsOf(f), saveRows(f, games), teams);
  const words = reads.map((r) => r.words);
  let loose: OcrWord[][] | undefined;
  const names = async () => (loose ??= await recognizeNames(img, onProgress));
  const gameScreen = async (known?: 'calendar' | 'standings') => {
    const passes = [...words, ...(await names())];
    return readGameScreen(img, passes, [...reads.map((r) => r.text), ...passes.map((p) => p.map((w) => w.text).join(' '))], f, games, known, opponent);
  };
  const texts = reads.map((r) => r.text);
  if (looksLikeTrade(texts)) return { kind: null, text: texts[0], standings: [], results: [], roster: [], trade: true };
  if (looksLikeXFactors(texts)) {
    const xfactors = await readXFactors([...words, ...(await names())], f, (boxes, characters) => readLines(img, boxes, characters));
    if (xfactors) return { kind: 'xfactors', text: texts[0], standings: [], results: [], roster: [], xfactors };
  }
  if (looksLikeLeaders(texts)) {
    const passes = [...words, ...(await names())];
    const reader = readerOf(img);
    const mine = myTeam(f);
    const leaders = await readLeaders(passes, teams, (abbr) => f.players.filter((p) => !isFreeAgent(p) && !isRetired(p) && (!abbr || (p.team ?? mine?.name) === teams.find((x) => x.abbr === abbr)?.name)), reader);
    // The panel is on the right of the hub: a photo of the whole screen brings your record and the day too.
    if (leaders) return { kind: 'leaders', text: texts[0], standings: recordsUnderNames(passes, teams, reader).map(rowOf), results: [], roster: [], leaders, date: saveDate(passes.map((p) => p.map((w) => w.text).join(' ')), f.season || 2026) };
  }
  const listed = looksLikeStandingsList(texts) || standings.length >= 4;
  if (looksLikeFinal(texts) || looksLikeCalendar(texts) || looksLikeBoxScores(texts) || looksLikeHub(texts) || looksLikeGrudge(texts) || maybeMatchup(texts) || listed) {
    const screen = await gameScreen(listed ? 'standings' : undefined);
    // A plain table of standings may read better all at once than number by number.
    const sure = (rows: StandRow[]) => rows.filter((r) => r.status === 'ok').length;
    if (screen && !(screen.kind === 'standings' && sure(standings) > sure(screen.standings))) return screen;
  }
  const readBracket = async (): Promise<PhotoRead | null> => {
    const bracket = parseBracket([...words, ...(await names())], teams, seeds);
    if (!bracket) return null;
    const missing = await readCharacters(img, bracket.gaps, '01234');
    bracket.gaps.forEach((g, i) => { if (missing[i] !== null) bracket.rounds[g.abbr][g.round] = Number(missing[i]); });
    return { kind: 'playoffs', text: reads[0].text, standings: [], results: [], roster: [], bracket: settle(bracket) };
  };
  const table = standings.filter((r) => r.status === 'ok').length >= 4;
  const asBracket = !table && parseBracket(words, teams, seeds) ? await readBracket() : null;
  if (asBracket) return asBracket;
  const day = f.currentDate ?? OPENING_DAY;
  const month = titleMonth(reads) ?? Number(day.slice(5, 7)) - 1;
  const [calA, calB] = reads.map((r) => parseCalendarWords(r.words, f.season, month));
  const cal = calB.games.length > calA.games.length ? calB : calA;
  // Contracts and free agency screens may leave the position out: a player you already have needs none.
  const { rows, text } = readRoster([reads[0].text, reads[1].text]);
  const roster = rows.filter((r) => r.name.length >= 3 && (r.pos || matchPlayer(r.name, [], f.players))).map((r) => ({ ...r, include: true }));
  // A month grid with scores in its squares is the calendar: its results go to the days.
  if (!isStandings(standings, texts.join('\n')) && cal.labels >= 5 && cal.games.length >= 1) {
    const screen = await gameScreen('calendar');
    if (screen?.results.length || screen?.schedule?.length) return screen;
    // The winner's goals go first there, so a score without its W or L does not say who won.
    const told = cal.games.filter((g) => g.won !== undefined);
    return told.length ? { kind: 'calendar', text, standings: [], results: calendarResults(told, games), roster: [] }
      : { kind: null, text, standings: [], results: [], roster: [] };
  }
  const [resA, resB] = reads.map((r) => parseResults(r.text, f, games));
  const results = resB.length > resA.length ? resB : resA;
  let kind: PhotoKind | null = null;
  if (standings.length >= 4 && standings.length >= roster.length) kind = 'standings';
  else if (results.length >= 2 || (results.length === 1 && roster.length < 3)) kind = 'results';
  else if (roster.length >= 3) kind = 'roster';
  // Nothing yet: a screen whose texts, or a bracket whose names, are only read one by one.
  if (!kind) return (await gameScreen()) ?? (await readBracket()) ?? { kind, text, standings, results, roster };
  // A roster screen usually names its team in the header
  const header = text.split(/\r?\n/).slice(0, 6).join(' ');
  // or belongs to the free agents; if not, the names tell.
  const byNames = kind === 'roster' ? teamOfNames(roster.map((r) => r.name), f.players) : undefined;
  const rosterTeam = kind !== 'roster' ? undefined : /free\s*agen|agentes?\s+libres?/i.test(header) ? FREE_AGENT
    : matchTeam(header, teams)?.name ?? (byNames === '' ? myTeam(f)?.name : byNames);
  return { kind, text, standings, results, roster, rosterTeam };
}
