#!/usr/bin/env node
/**
 * The real 2026-27 regular season (84 games per team), with final scores and the goalie of each
 * decision, from the game logs of the 32 team pages of Wikipedia. Both teams' pages have each game:
 * the script puts them together and, when they do not agree, believes the one whose team record moves
 * the way its score says.
 *
 *   node scripts/build-schedule.mjs [out]
 *
 * Output: { season, source, built, games: [[day, away, home, away goals, home goals, '' | 'OT' | 'SO', away goalie, home goalie], ...] }
 * Goals are null for the games to come.
 */
import { writeFileSync } from 'node:fs';
import { TEAMS, abbrOf, clean, isoDay, lines, page, plain, today } from './wiki.mjs';

const START = 2026;
const out = process.argv[2] ?? 'src/data/schedule-2026.json';
const surname = (s) => s.replace(/\(.*$/, '').trim();

const games = new Map();
const problems = [];
const seen = {};
for (const [name, [me]] of Object.entries(TEAMS)) {
  const raw = await page(`2026–27 ${name} season`);
  const text = clean(raw);
  let before = [0, 0, 0];
  // Some pages also have a summary of the regular season before the game log
  const rest = text.split(/^===\s*Regular season\s*===/m).at(-1);
  const section = rest.slice(0, rest.search(/^==[^=]/m));
  seen[me] = 0;
  for (const row of section.split(/^\|-/m)) {
    const cells = row.split('\n').filter((l) => /^\|/.test(l) && !/^\|[}+]/.test(l)).join(' ').replace(/^\|/, '').split('||').map(plain);
    const n = Number(cells[0]?.match(/^\d+/)?.[0]);
    const d = cells[1] && isoDay(cells[1], START);
    if (!n || n > 84 || !d) continue;
    // "visitor | score | home" or "@ rival | score", as each page writes them
    const x = abbrOf(cells[2].replace(/^@\s*/, '')), y = abbrOf(cells[4]);
    const three = !!x && !!y;
    const away = three ? x : cells[2].startsWith('@') ? me : x;
    const home = three ? y : cells[2].startsWith('@') ? x : me;
    if (!away || !home || (away !== me && home !== me)) { problems.push(`${me} ${n}: teams? ${cells.slice(0, 6).join(' | ')}`); continue; }
    seen[me]++;
    const score = cells[3].match(/^(\d+)\s*[–-]\s*(\d+)/);
    const after = three ? 5 : 4;
    const extra = (cells.slice(after, after + 1).join(' ').match(/SO|OT/) ?? [''])[0];
    // Two pages have the arena before the goalie
    const goalie = score ? surname(cells.slice(after + 1, after + 3).find((c) => c && !/^(Main|Alt)|Arena|Cent(er|re)|Garden|Place|Dome|Stadium|Forum|Field|Coliseum/i.test(c)) ?? '') : '';
    // The team's record after the game says if it won
    const now = cells.slice(after + 1).map((c) => c.match(/^(\d+)[–-](\d+)[–-](\d+)$/)).find(Boolean)?.slice(1).map(Number);
    const won = score && now ? (now[0] === before[0] + 1 ? true : now[0] === before[0] ? false : undefined) : undefined;
    if (score && now) before = now;
    const key = `${d}|${[away, home].sort().join('|')}`;
    const g = games.get(key) ?? { d, away, home, by: {} };
    if (g.home !== home) {
      // NHL.com's address of the game has the visitor first
      const url = raw.match(new RegExp(`gamecenter/(${g.home}|${g.away})-vs-(${g.home}|${g.away})/${d.replaceAll('-', '/')}`, 'i'));
      problems.push(`${d} ${away}@${home}: at home in both pages; ${url?.[1] ?? '?'} is the visitor`);
      if (url) [g.away, g.home] = [url[1].toUpperCase(), url[2].toUpperCase()];
    }
    // [goals of this team, of the rival]
    const mine = score && three && me === home ? [Number(score[2]), Number(score[1])] : score && [Number(score[1]), Number(score[2])];
    g.by[me] = score ? { mine, extra, goalie, won, sure: won !== undefined && won === mine[0] > mine[1] } : null;
    games.set(key, g);
  }
}

const list = [];
for (const g of games.values()) {
  const a = g.by[g.away], h = g.by[g.home];
  if (a === undefined || h === undefined) problems.push(`${g.d} ${g.away}@${g.home}: only in ${Object.keys(g.by).join()}`);
  const sa = a?.mine, sh = h && [h.mine[1], h.mine[0]];
  if (sa && sh && sa.join() !== sh.join()) problems.push(`${g.d} ${g.away}@${g.home}: ${sa.join('-')} (${g.away}${a.sure ? ', sure' : ''}) / ${sh.join('-')} (${g.home}${h.sure ? ', sure' : ''})`);
  const s = (a?.sure && !h?.sure ? sa : sh ?? sa) ?? [null, null];
  list.push([g.d, g.away, g.home, ...s, a?.extra || h?.extra || '', a?.goalie ?? '', h?.goalie ?? '']);
}
list.sort((a, b) => a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]));
writeFileSync(out, lines({ season: START, source: 'Wikipedia (team season pages)', built: today() }, 'games', list));
console.log(`${list.length} games, ${list.filter((g) => g[3] !== null).length} played → ${out}`);
console.log(Object.entries(seen).map(([t, n]) => `${t}:${n}`).join(' '));
if (problems.length) console.log(`To check (${problems.length}):\n${problems.slice(0, 80).join('\n')}`);
if (list.length < 1300) throw new Error('Too few games');
