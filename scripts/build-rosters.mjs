#!/usr/bin/env node
/**
 * Real rosters of the 32 teams, from Wikipedia's roster templates (updated almost daily during the
 * season): the players on the team, and those of its AHL affiliate, which the templates keep hidden.
 * Wikipedia has no overalls. If somebody adds scripts/ratings-2027.json, with ratings they have the right to use, they go in too:
 *   { source, players: [{ name, team, pos, ovr, acceleration, speed, deking, passing, slapShot, wristShot }] }
 *
 *   node scripts/build-rosters.mjs [out]
 *
 * Output: { season, source, built, activeDate, ratings, fields, teams: { ABBR: [[...fields], ...] }, freeAgents: [] }
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { TEAMS, norm, page, plain, today } from './wiki.mjs';

const out = process.argv[2] ?? 'public/data/rosters-2026.json';
const RATINGS = 'scripts/ratings-2027.json';
/** Skater and goalie ratings, in the order of `fields` */
const SKILLS = ['acceleration', 'speed', 'deking', 'passing', 'slapShot', 'wristShot'];
const fields = ['name', 'pos', 'sec', 'age', 'ovr', 'shoots', 'nhl', 'num', 'inj', ...SKILLS];
const rated = existsSync(RATINGS) ? JSON.parse(readFileSync(RATINGS, 'utf8')) : null;
const ratingOf = new Map((rated?.players ?? []).map((p) => [`${norm(p.name)}|${p.team}`, p]));
const byName = new Map((rated?.players ?? []).map((p) => [norm(p.name), p]));

const day = today();
const ageOn = (y, m, d) => Number(day.slice(0, 4)) - y - (day.slice(5) < `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` ? 1 : 0);
const FORWARDS = ['C', 'LW', 'RW'];
/** The templates have one D: in the game a left-handed one is LD. "F" and "W" take the side of the stick. */
function positions(text, shoots) {
  const side = shoots === 'R' ? 'R' : 'L';
  const list = text.toUpperCase().split(/[^A-Z]+/).filter(Boolean).map((x) => (x === 'D' ? `${side}D` : x === 'W' || x === 'F' ? `${side}W` : x));
  return [...new Set(list.filter((x) => [...FORWARDS, 'LD', 'RD', 'G'].includes(x)))];
}

const teams = {};
for (const [team, [abbr]] of Object.entries(TEAMS)) {
  const text = await page(`Template:${team} roster`);
  // A player inside a comment is not on the team now: in the AHL, or out for a long time
  const hidden = [...text.matchAll(/<!--[\s\S]*?-->/g)].map((m) => [m.index, m.index + m[0].length]);
  const rows = [];
  for (const m of text.matchAll(/\{\{Ice hockey team player([\s\S]*?)\}\}/gi)) {
    const body = plain(m[1].replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1'));
    const v = Object.fromEntries(body.split('|').map((x) => x.split('=')).filter((x) => x.length > 1).map(([k, ...x]) => [k.trim(), x.join('=').trim()]));
    if (!v.last) continue;
    const name = `${v.first ?? ''} ${v.last}`.trim();
    const shoots = /^r/i.test(v['s/g'] ?? '') ? 'R' : 'L';
    const [pos, ...sec] = positions(v.pos ?? '', shoots);
    if (!pos) { console.log(`${abbr} ${name}: position «${v.pos}»?`); continue; }
    const inj = /^y/i.test(v.inj ?? '');
    const active = !hidden.some(([a, b]) => m.index > a && m.index < b) || inj;
    const r = ratingOf.get(`${norm(name)}|${abbr}`) ?? byName.get(norm(name));
    rows.push([name, r?.pos ?? pos, sec.join(','), v.birthyear ? ageOn(Number(v.birthyear), Number(v.birthmonth), Number(v.birthday)) : null, r?.ovr ?? null, shoots, active ? 1 : 0, Number(v.num) || null, inj ? 1 : 0, ...SKILLS.map((k) => r?.[k] ?? null)]);
  }
  const names = new Set();
  teams[abbr] = rows.filter((r) => !names.has(r[0]) && names.add(r[0])).sort((a, b) => b[6] - a[6] || (b[4] ?? 0) - (a[4] ?? 0));
  const up = teams[abbr].filter((r) => r[6]);
  const n = (f) => up.filter((r) => f(r[1])).length;
  if (up.length < 20 || n((p) => p === 'G') < 2 || up.length > 32) console.log(`${abbr}: ${up.length} on the team, ${n((p) => p === 'G')} goalies`);
}
if (Object.values(teams).some((t) => t.length < 20)) throw new Error('A team has too few players');
const all = Object.values(teams).flat();
const head = { season: 2026, source: `Wikipedia (roster templates)${rated ? ` + ${rated.source}` : ''}`, ratings: !!rated, built: day, activeDate: day, fields, freeAgents: [] };
writeFileSync(out, `{${JSON.stringify(head).slice(1, -1)},"teams":{\n${Object.entries(teams).map(([t, l]) => `"${t}":[\n${l.map((r) => JSON.stringify(r)).join(',\n')}\n]`).join(',\n')}\n}}\n`);
console.log(`${all.length} players, ${all.filter((r) => r[6]).length} in the NHL, ${all.filter((r) => r[4]).length} with overall → ${out}`);
