#!/usr/bin/env node
/**
 * Real moves of the 2026-27 season since opening night, and the 2026 draft, from Wikipedia:
 *  - public/data/moves-2026.json: trades, signings, waiver claims, contract terminations and retirements.
 *  - public/data/draft-2026.json: every pick of the draft.
 *
 *   node scripts/build-moves.mjs [movesOut] [draftOut]
 *
 * Moves of the summer are left out: the game came out in September with them done.
 * It reads public/data/rosters-2026.json to know the position of each player.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { TEAMS, abbrOf, clean, isoDay, lines, norm, page, plain, today } from './wiki.mjs';

const START = 2026;
const FROM = '2026-09-29';
/** The next summer's free agency still belongs to this season; from the next opening night on, nothing does. */
const LAST = '2027-09-30';
const movesOut = process.argv[2] ?? 'public/data/moves-2026.json';
const draftOut = process.argv[3] ?? 'public/data/draft-2026.json';

const rosters = JSON.parse(readFileSync('public/data/rosters-2026.json', 'utf8'));
const posOf = new Map(Object.values(rosters.teams).flat().map((r) => [norm(r[0]), r[1]]));
const pos = (n) => posOf.get(norm(n)) ?? '';
const slug = (s) => norm(s).replace(/ /g, '-');

const text = clean(await page('2026–27 NHL transactions'));
/** Rows of the tables of a section, as lists of cells; cells that span rows are repeated. */
function rowsOf(title, level = 2, own = true) {
  const eq = '='.repeat(level);
  const part = text.split(new RegExp(`^${eq}\\s*${title}\\s*${eq}\\s*$`, 'm'))[1] ?? '';
  // `own`: without the sections inside it (offer sheets are not signings)
  const body = part.split(own ? /^==/m : new RegExp(`^={2,${level}}[^=]`, 'm'))[0];
  const out = [];
  let span = [];
  for (const row of body.split(/^\|-.*$/m)) {
    const raw = row.split('\n').filter((l) => /^\|(?![}+])/.test(l)).flatMap((l) => l.slice(1).split('||'));
    if (!raw.length) continue;
    const cells = [];
    for (const c of raw) {
      while (span[cells.length]?.n) { span[cells.length].n--; cells.push(span[cells.length].v); }
      const attrs = c.match(/^((?:\s*[\w-]+\s*=\s*(?:"[^"]*"|\w+)\s*)+)\|(?!\|)/)?.[1] ?? '';
      const v = c.slice(attrs ? attrs.length + 1 : 0).trim();
      const n = Number(attrs.match(/rowspan\s*=\s*"?(\d+)/)?.[1] ?? 1);
      if (n > 1) span[cells.length] = { n: n - 1, v };
      cells.push(v);
    }
    out.push(cells);
  }
  return out;
}
const until = today();
const inSeason = (d) => d && d >= FROM && d <= LAST && d <= until;
const moves = [];

// Trades: "To [[Team]]<hr>player<br>pick<br>..." for each team
for (const cells of rowsOf('Trades', 2, false)) {
  const d = isoDay(plain(cells[0]), START);
  if (!inSeason(d)) continue;
  const legs = [];
  for (const c of cells.slice(1)) {
    const [head, body] = c.split(/<hr\s*\/?>/);
    const team = abbrOf(plain(head).replace(/^To\s+/, ''));
    if (!team || body === undefined) continue;
    const players = [], extras = [];
    for (const item of body.split(/<br\s*\/?>/)) {
      const x = plain(item).replace(/\*+$/, '').trim();
      if (!x) continue;
      if (/^or\b/.test(x)) continue; // the other option of a conditional pick
      const pick = x.match(/(\d)(?:st|nd|rd|th)-round pick in (\d{4})/);
      if (pick) extras.push(`${pick[2]}-${pick[1]}`);
      else if (/future considerations/i.test(x)) extras.push('other');
      else if (/^cash/i.test(x)) extras.push('cash');
      else if (/^rights to /i.test(x)) players.push([x.replace(/^rights to /i, ''), pos(x.replace(/^rights to /i, ''))]);
      else if (/^[\p{Lu}]/u.test(x) && !/pick/.test(x)) players.push([x, pos(x)]);
      else console.log(`${d} ${team}: «${x}» left out`);
    }
    legs.push([team, players, extras]);
  }
  if (legs.length < 2) { console.log(`${d}: trade with one side only`); continue; }
  const first = legs.flatMap((l) => l[1])[0];
  moves.push({ id: `t${d}-${first ? slug(first[0]) : legs.map((l) => l[0]).join('-').toLowerCase()}`, d, k: 't', legs });
}
const single = (title, k, level) => {
  for (const cells of rowsOf(title, level)) {
    const d = isoDay(plain(cells[0]), START);
    const n = plain(cells[1] ?? '').replace(/\s*\(.*\)$/, '');
    if (!inSeason(d) || !n) continue;
    const a = abbrOf(plain(cells[2] ?? '')), b = abbrOf(plain(cells[3] ?? ''));
    if (!a) { console.log(`${d} ${title}: ${n}, team «${plain(cells[2] ?? '')}»?`); continue; }
    moves.push({ id: `${k}${d}-${slug(n)}`, d, k, n, p: pos(n), ...(k === 'r' || k === 'x' ? { from: a } : { to: a, ...(b ? { from: b } : {}) }) });
  }
};
single('Free agency', 's');
single('Imports', 's', 3);
single('Waivers', 'w');
single('Contract terminations', 'r');
single('Retirement', 'x');

const ids = new Set();
const list = moves.filter((m) => !ids.has(m.id) && ids.add(m.id)).sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id));
const count = (k) => list.filter((m) => m.k === k).length;
if (!count('t') || !count('w')) throw new Error('No trades or no waiver claims: the page is not what this script expects');
writeFileSync(movesOut, lines({ season: START, source: 'Wikipedia (2026–27 NHL transactions)', built: until, from: FROM }, 'moves', list));
console.log(`trades ${count('t')}, signings ${count('s')}, waivers ${count('w')}, terminations ${count('r')}, retirements ${count('x')} → ${movesOut}`);

// Draft: "! 1 | [[Player]] (LW) | nationality | [[Team]] (from X) | [[Club]] ([[League]])"
const draft = clean(await page('2026 NHL entry draft')).split(/^==\s*Selections by round\s*==$/m)[1].split(/^==[^=]/m)[0];
const fields = ['pick', 'round', 'team', 'name', 'pos', 'club', 'country'];
const picks = [];
draft.split(/^===\s*Round .*===\s*$/m).slice(1).forEach((round, i) => {
  for (const row of round.split(/^\|-.*$/m)) {
    const pick = Number(row.match(/^!\s*(\d+)\s*$/m)?.[1]);
    const cells = row.split('\n').filter((l) => /^\|(?![}+])/.test(l)).map((l) => plain(l.slice(1)));
    if (!pick || cells.length < 4) continue;
    const who = cells[0].match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    const team = abbrOf(cells[2].replace(/\s*(\(.*|\d+)$/, ''));
    if (!who || !team) { console.log(`draft ${pick}: ${cells.join(' | ')}`); continue; }
    picks.push([pick, i + 1, team, who[1], who[2], cells[3], cells[1]]);
  }
});
if (picks.length < 200) throw new Error(`Only ${picks.length} draft picks`);
writeFileSync(draftOut, lines({ season: START, source: 'Wikipedia (2026 NHL entry draft)', built: until, fields }, 'picks', picks));
console.log(`draft picks ${picks.length} → ${draftOut}`);
if (Object.keys(TEAMS).length !== 32) throw new Error('32 teams expected');
