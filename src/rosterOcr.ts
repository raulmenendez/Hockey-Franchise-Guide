import { t as tr } from './i18n';
import { POSITIONS, type Hand, type Position } from './types';

/** One player row read from a photo, before the user reviews it. */
export interface OcrRow {
  include: boolean;
  name: string;
  pos: Position | '';
  ovr?: number;
  age?: number;
  potential?: string;
  shoots?: Hand;
  salary?: number;
  years?: number;
  raw: string;
  warnings: string[];
}

type NumCol = 'ovr' | 'age' | 'salary' | 'years' | 'pot';

const HEADER_WORDS: Record<string, NumCol | 'pos' | 'name' | 'other'> = {
  POS: 'pos', POSITION: 'pos', NAME: 'name', PLAYER: 'name', OVR: 'ovr', OVERALL: 'ovr', AGE: 'age',
  HAND: 'other', SHOOTS: 'other', SHOT: 'other', POT: 'pot', POTENTIAL: 'pot', SALARY: 'salary', SAL: 'salary',
  YRS: 'years', YEARS: 'years', CONTRACT: 'salary', NUMBER: 'other', '#': 'other', NO: 'other', LENGTH: 'years', TERM: 'years', YR: 'years', AAV: 'salary', CAPHIT: 'salary',
};

const norm = (t: string) => t.toUpperCase().replace(/[^A-Z0-9/$.#]/g, '');

/** Fixes the usual OCR slips in position codes (1W → LW, L0 → LD, 6 → G…). */
export function toPosition(token: string): Position | null {
  let t = norm(token).replace(/\.$/, '');
  if (!t || t.length > 2) return null;
  t = t.replace(/^[I1|!]W$/, 'LW').replace(/^[I1|!]D$|^[LI1]0$|^LO$/, 'LD').replace(/^R0$|^RO$/, 'RD').replace(/^GK$|^6$/, 'G');
  return (POSITIONS as readonly string[]).includes(t) ? (t as Position) : null;
}

/** Millions a year: "$12.5M", "750K", "$12,500,000". */
function money(s: string): number | undefined {
  const u = s.toUpperCase().replace(/\$/g, '');
  const k = u.endsWith('K');
  const digits = u.replace(/[MK]/g, '');
  const n = /[.,]\d{3}[.,]\d{3}$/.test(digits) ? Number(digits.replace(/[.,]/g, '')) / 1e6
    : /^\d{3}[.,]\d{3}$/.test(digits) ? Number(digits.replace(/[.,]/g, '')) / 1e6 : Number(digits.replace(',', '.')) / (k ? 1000 : 1);
  return Number.isFinite(n) && n < 100 ? Math.round(n * 1000) / 1000 : undefined;
}

/** How OCR leaves a "C" standing alone: (  [  [+  [o  [of */
const LONE_C = /^[(\[{<][cCoO03+f]{0,2}$/;
/** And at the start of a row, where no name is that short: Cc  oC  of */
const FIRST_C = /^([cC]{2}|[oO][cCf])$/;

function findHeader(lines: string[]) {
  let best = { index: -1, numeric: [] as NumCol[], hasPot: false, score: 0 };
  lines.forEach((line, index) => {
    const kinds = line.split(/\s+/).map((t) => HEADER_WORDS[norm(t)]).filter(Boolean);
    const score = new Set(kinds).size;
    if (score >= 2 && score > best.score) {
      best = {
        index, score,
        numeric: kinds.filter((k): k is NumCol => k === 'ovr' || k === 'age' || k === 'salary' || k === 'years' || k === 'pot'),
        hasPot: kinds.includes('pot'),
      };
    }
  });
  return best;
}

export function parseRosterText(text: string): OcrRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/[|_—–]+/g, ' ').trim()).filter(Boolean);
  const header = findHeader(lines);
  const rows: OcrRow[] = [];
  // Potential is a letter or a number depending on the screen: one row with a letter tells.
  const letterPot = header.hasPot && lines.some((l, i) => i !== header.index && /\d\s+[ABD][+-]?\s+\d/.test(l));
  const potAfterOvr = header.numeric.indexOf('pot') === header.numeric.indexOf('ovr') + 1;
  const numeric = letterPot ? header.numeric.filter((c) => c !== 'pot') : header.numeric;

  lines.forEach((line, i) => {
    if (i === header.index) return;
    const tokens = line.split(/\s+/);
    let pos: Position | '' = '';
    let shoots: Hand | undefined, potential: string | undefined;
    const ints: number[] = [];
    let salary: number | undefined;
    let years: number | undefined;
    const nameParts: string[] = [];
    let nameDone = false;

    for (const [k, tok] of tokens.entries()) {
      const t = norm(tok);
      // a lone "C" (centre) is often read as "(", "(o", "O" or "0" at the start of the row
      if (k === 0 && ((/^[(\[{<]?[cCoO0]?$/.test(tok) && tok.length <= 2) || LONE_C.test(tok) || FIRST_C.test(tok))) { pos = 'C'; continue; }
      // and so is a "C" of potential; a "B" is sometimes an 8
      if (letterPot && k > 0 && !potential && nameParts.length && LONE_C.test(tok)) { potential = 'C'; nameDone = true; continue; }
      if (letterPot && potAfterOvr && !potential && ints.length === 1 && tok === '8') { potential = 'B'; continue; }
      if (!t) continue;
      if (!pos && !nameParts.length && toPosition(tok)) { pos = toPosition(tok)!; continue; }
      // Hand he shoots with: a lone L or R after the name
      if (/^[LR]$/.test(t) && nameParts.length && (ints.length || pos)) { shoots = t as Hand; nameDone = true; continue; }
      // years of contract: "3YRS", "2Y", or "3 YRS" in two words; also "$12.5M/3"
      const yr = t.match(/^(\d{1,2})\/?(Y|YR|YRS|YEARS?)$/);
      if (yr) { years = Number(yr[1]); if (nameParts.length) nameDone = true; continue; }
      if (/^(Y|YR|YRS|YEARS?)$/.test(t) && ints.length && nameParts.length) { years = ints.pop(); continue; }
      const deal = tok.replace(/[^\d$.,MKmk/]/g, '').toUpperCase().match(/^(\$?[\d.,]+[MK]?)\/(\d{1,2})$/);
      if (deal && /[$MK]/.test(deal[1])) { salary = money(deal[1]); years = Number(deal[2]); nameDone = true; continue; }
      if (/^\$?\d+([.,]\d+)?[MK]$|^\$\d/.test(t) || /^\d+[.,]\d+$/.test(tok)) {
        salary = money(/^[$\d.,MKmk]+$/.test(tok) ? tok : t);
        if (nameParts.length) nameDone = true;
        continue;
      }
      if (/^\d{1,3}$/.test(t)) { ints.push(Number(t)); if (nameParts.length) nameDone = true; continue; }
      if (header.hasPot && /^[A-D][+-]?$/.test(t) && (nameParts.length || ints.length)) { potential = t; nameDone = true; continue; }
      if (!pos && nameParts.length && toPosition(tok) && tok === tok.toUpperCase()) { pos = toPosition(tok)!; nameDone = true; continue; }
      // a name piece: a word with letters, or an initial like "J."
      const clean = tok.replace(/[^\p{L}.'-]/gu, '');
      if (/^\p{Ll}{1,2}$/u.test(clean)) continue; // OCR crumbs like "o", "oo"
      if (!nameDone && clean.replace(/[.'-]/g, '').length >= 1 && /\p{L}/u.test(clean) && !HEADER_WORDS[t]) nameParts.push(clean);
    }

    const name = nameParts.join(' ').replace(/\s+/g, ' ').trim();
    if (!pos && name.length < 3) return; // noise
    if (!ints.length && salary === undefined && years === undefined) return; // menus and titles have no numbers

    const row: OcrRow = { include: true, name, pos, potential, shoots, salary, years, raw: line, warnings: [] };
    assignNumbers(row, ints, numeric);
    if (!row.pos) row.warnings.push(tr('Sin posición'));
    // A contracts screen shows no overall, and that is fine.
    if (row.ovr === undefined && salary === undefined) row.warnings.push(tr('Sin OVR'));
    if (row.name.length < 3) row.warnings.push(tr('Revisa el nombre'));
    row.include = !!row.pos && row.name.length >= 3;
    rows.push(row);
  });
  return rows;
}

function assignNumbers(row: OcrRow, ints: number[], order: NumCol[]) {
  // "3 YRS" was already taken as it was read.
  const intCols = order.filter((c) => c !== 'salary' && !(c === 'years' && row.years !== undefined));
  if (intCols.length && ints.length) {
    // header tells us the column order; drop leading jersey numbers if there are extras
    const vals = ints.slice(Math.max(0, ints.length - intCols.length));
    intCols.forEach((c, k) => {
      const v = vals[k];
      if (v === undefined) return;
      if (c === 'ovr' && v >= 30 && v <= 99) row.ovr = v;
      else if (c === 'age' && v >= 16 && v <= 50) row.age = v;
      else if (c === 'years' && v <= 15) row.years = v;
      else if (c === 'pot' && v >= 30 && v <= 99) row.potential = String(v);
    });
    if (row.ovr !== undefined || row.age !== undefined) return;
  }
  // no header: OVR is the larger plausible rating, age the plausible smaller one
  const ovrs = ints.filter((v) => v >= 40 && v <= 99);
  const ages = ints.filter((v) => v >= 17 && v <= 45);
  if (ovrs.length) row.ovr = Math.max(...ovrs);
  const age = ages.filter((v) => v !== row.ovr);
  if (age.length) row.age = age[0];
}

const key = (r: OcrRow) => r.name.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();
function typos(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** The same player in both readings, up to two misread letters in a name long enough to tell. */
const sameName = (a: OcrRow, b: OcrRow) => {
  const x = key(a), y = key(b);
  return !!x && (x === y || (Math.min(x.length, y.length) >= 8 && typos(x, y) <= 2));
};
const filled = (rows: OcrRow[]) => rows.reduce((n, r) => n + Object.values(r).filter((v) => v !== undefined && v !== '').length, 0);

/**
 * The rows of a roster from the two readings of its photo: those of the fuller one (the first when
 * they tie), with the cells it missed taken from the same player in the other, and the players only
 * the other one read whole.
 */
export function readRoster(texts: [string, string]): { rows: OcrRow[]; text: string } {
  const [a, b] = texts.map(parseRosterText);
  const second = filled(b) > filled(a);
  const [best, other] = second ? [b, a] : [a, b];
  const rows = best.map((r) => {
    const o = other.find((x) => sameName(x, r));
    if (!o) return r;
    const row = { ...r } as OcrRow;
    for (const [k, v] of Object.entries(o)) if (row[k as keyof OcrRow] === undefined || row[k as keyof OcrRow] === '') Object.assign(row, { [k]: v });
    row.warnings = r.warnings.filter((w) => o.warnings.includes(w));
    row.include = !!row.pos && row.name.length >= 3;
    return row;
  });
  const missed = other.filter((o) => o.include && o.ovr !== undefined && !best.some((r) => sameName(r, o)));
  return { rows: [...rows, ...missed], text: texts[second ? 1 : 0] };
}
