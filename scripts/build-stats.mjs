#!/usr/bin/env node
/**
 * What each player of the 32 rosters did in his latest seasons, and where he was drafted, from his Wikipedia
 * article. scripts/estimate.mjs turns it into an estimated overall. Only reads the players the file does not
 * have yet, so the daily run asks for a few pages; --all reads everybody again (about 1.300 pages, half an hour).
 *
 *   node scripts/build-stats.mjs [--all]
 *
 * Output: { source, players: { "Article": { draft, seasons: [[start, league, ...numbers]] } } }
 *   numbers of a skater: GP, G, A · of a goalie: GP, minutes, goals against, save percentage
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { TEAMS, clean, page, plain, rosterEntries } from './wiki.mjs';

const OUT = 'scripts/stats-2026.json';
/** The three seasons before 2026-27 */
const FROM = 2023, TO = 2025;
const LEAGUES = ['NHL', 'AHL', 'KHL', 'SHL', 'Liiga', 'NL', 'NCAA', 'OHL', 'WHL', 'QMJHL', 'USHL'];
const known = !process.argv.includes('--all') && existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).players : {};

const num = (s) => { const x = Number(String(s ?? '').replace(/,/g, '').replace(/[^\d.]/g, '')); return Number.isFinite(x) ? x : 0; };

/** Rows of every table of the article, as plain cells. */
function rows(text) {
  return clean(text).split(/\n\s*\|-/).map((r) =>
    r.split('\n').slice(1).filter((l) => /^\s*\|(?![}+])/.test(l)).join('\n')
      .replace(/^\s*\|/, '').split(/\n\s*\||\|\|/)
      // "style=… | text": the attributes go first
      .map((c) => plain(c.replace(/^[^[{|]*=[^[{|]*\|(?!\|)/, ''))));
}

function parse(text, goalie) {
  const body = clean(text);
  const draft = num(body.match(/\|\s*draft\s*=\s*(\d+)/)?.[1]) || null;
  const seasons = [];
  let start = 0;
  for (const cells of rows(text)) {
    const y = cells[0]?.match(/^(20\d\d)[–-]\d\d$/);
    if (y) start = Number(y[1]);
    const at = cells.findIndex((c, i) => i < 4 && LEAGUES.includes(c));
    // A row with no season of its own continues the one above (two teams in one season)
    if (at < 0 || start < FROM || start > TO) continue;
    const v = cells.slice(at + 1);
    const gp = num(v[0]);
    if (!gp) continue;
    if (!goalie) seasons.push([start, cells[at], gp, num(v[1]), num(v[2])]);
    // GP W L [T/OTL] MIN GA SO GAA SV%: the save percentage is the last one of the regular season
    else {
      const sv = v.findIndex((c, i) => i >= 6 && i <= 9 && /^0?\.\d{3}$/.test(c));
      if (sv > 0) seasons.push([start, cells[at], gp, num(v[sv - 4]), num(v[sv - 3]), num(v[sv])]);
    }
  }
  return { draft, seasons };
}

const players = {};
let read = 0, empty = [];
for (const team of Object.keys(TEAMS)) {
  for (const e of rosterEntries(await page(`Template:${team} roster`))) {
    const title = e.article;
    if (players[title]) continue;
    if (known[title]) { players[title] = known[title]; continue; }
    let text = '';
    try {
      text = await page(title);
      const to = text.match(/^#REDIRECT\s*\[\[([^\]#|]+)(#)?/i);
      // To a section: a brother's article or a list, not his own
      if (to) text = to[2] ? '' : await page(to[1].trim());
      // Several people with that name, and the template does not say which article is his
      if (/\{\{\s*(hndis|human name disambiguation|disambig)/i.test(text)) text = await page(`${title} (ice hockey)`);
    } catch (err) { if (!/HTTP 404/.test(err.message)) throw err; }
    read++;
    players[title] = parse(text, /^\s*G/i.test(e.pos ?? ''));
    if (!players[title].seasons.length && !players[title].draft) empty.push(title);
  }
}
writeFileSync(OUT, `{"source":"Wikipedia (player articles), CC BY-SA 4.0","players":{\n${Object.entries(players).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}}\n`);
console.log(`${Object.keys(players).length} players, ${read} read now, ${empty.length} without numbers${empty.length ? `: ${empty.slice(0, 40).join(', ')}` : ''}`);
