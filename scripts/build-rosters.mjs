#!/usr/bin/env node
/**
 * Real rosters of the 32 teams, from Wikipedia's roster templates (updated almost daily during the
 * season): the players on the team, and those of its AHL affiliate, which the templates keep hidden.
 * Wikipedia has no overalls: they are estimated from the players' numbers (build-stats.mjs + build-defense.mjs + estimate.mjs), marked with est = 1. If somebody adds scripts/ratings-2027.json, with ratings they have the right to use, they go in too:
 *   { source, players: [{ name, team, pos, ovr, acceleration, speed, deking, passing, slapShot, wristShot }] }
 *
 *   node scripts/build-rosters.mjs [out]
 *
 * Output: { season, source, built, activeDate, ratings, fields, teams: { ABBR: [[...fields], ...] }, freeAgents: [] }
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { estimates } from './estimate.mjs';
import { TEAMS, norm, page, rosterEntries, today } from './wiki.mjs';

const out = process.argv[2] ?? 'public/data/rosters-2026.json';
const RATINGS = 'scripts/ratings-2027.json';
const STATS = 'scripts/stats-2026.json';
const DEFENSE = 'scripts/defense-2026.json';
/** Skater and goalie ratings, in the order of `fields` */
const SKILLS = ['acceleration', 'speed', 'deking', 'passing', 'slapShot', 'wristShot'];
const fields = ['name', 'pos', 'sec', 'age', 'ovr', 'shoots', 'nhl', 'num', 'inj', 'est', ...SKILLS];
const stats = existsSync(STATS) ? JSON.parse(readFileSync(STATS, 'utf8')).players : {};
/** Seasons of each defenseman by name. Known in the box scores by another first name: → */
const ALIAS = { 'alexander petrovic': 'alex petrovic', 'chris tanev': 'christopher tanev', 'dmitri simashev': 'dmitriy simashev', 'joshua mahura': 'josh mahura', 'samuel girard': 'sam girard' };
const defense = new Map((existsSync(DEFENSE) ? JSON.parse(readFileSync(DEFENSE, 'utf8')).players : []).map(([n, ...seasons]) => [ALIAS[norm(n)] ?? norm(n), seasons]));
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
const articleOf = new Map();
for (const [team, [abbr]] of Object.entries(TEAMS)) {
  const text = await page(`Template:${team} roster`);
  // A player inside a comment is not on the team now: in the AHL, or out for a long time
  const hidden = [...text.matchAll(/<!--[\s\S]*?-->/g)].map((m) => [m.index, m.index + m[0].length]);
  const rows = [];
  for (const v of rosterEntries(text)) {
    const { name } = v;
    const shoots = /^r/i.test(v['s/g'] ?? '') ? 'R' : 'L';
    const [pos, ...sec] = positions(v.pos ?? '', shoots);
    if (!pos) { console.log(`${abbr} ${name}: position «${v.pos}»?`); continue; }
    const inj = /^y/i.test(v.inj ?? '');
    const active = !hidden.some(([a, b]) => v.index > a && v.index < b) || inj;
    const r = ratingOf.get(`${norm(name)}|${abbr}`) ?? byName.get(norm(name));
    rows.push([name, r?.pos ?? pos, sec.join(','), v.birthyear ? ageOn(Number(v.birthyear), Number(v.birthmonth), Number(v.birthday)) : null, r?.ovr ?? null, shoots, active ? 1 : 0, Number(v.num) || null, inj ? 1 : 0, 0, ...SKILLS.map((k) => r?.[k] ?? null)]);
    articleOf.set(rows.at(-1), v.article);
  }
  const seen = new Map();
  teams[abbr] = rows.filter((r) => {
    const same = seen.get(r[0]);
    // Two teammates with one name (Elias Pettersson, center and defenseman): the defenseman says his position
    if (same && same[1] !== r[1]) { const d = /D$/.test(same[1]) ? same : r; d[0] = `${d[0]} (${d[1]})`; return true; }
    seen.set(r[0], r);
    return !same;
  });
  const up = teams[abbr].filter((r) => r[6]);
  const n = (f) => up.filter((r) => f(r[1])).length;
  if (up.length < 20 || n((p) => p === 'G') < 2 || up.length > 32) console.log(`${abbr}: ${up.length} on the team, ${n((p) => p === 'G')} goalies`);
}
if (Object.values(teams).some((t) => t.length < 20)) throw new Error('A team has too few players');
const all = Object.values(teams).flat();
const [OVR, EST] = [fields.indexOf('ovr'), fields.indexOf('est')];
const guess = estimates(all.map((r) => ({ key: articleOf.get(r), pos: r[1], age: r[3], stats: stats[articleOf.get(r)], defense: defense.get(norm(r[0].replace(/ \([LR]D\)$/, ''))) })));
for (const r of all) if (r[OVR] === null && guess.has(articleOf.get(r))) { r[OVR] = guess.get(articleOf.get(r)); r[EST] = 1; }
for (const l of Object.values(teams)) l.sort((a, b) => b[6] - a[6] || (b[OVR] ?? 0) - (a[OVR] ?? 0));
const head = { season: 2026, source: `Wikipedia (rosters and player statistics)${rated ? ` + ${rated.source}` : ''}`, ratings: !!rated || guess.size > 0, built: day, activeDate: day, fields, freeAgents: [] };
writeFileSync(out, `{${JSON.stringify(head).slice(1, -1)},"teams":{\n${Object.entries(teams).map(([t, l]) => `"${t}":[\n${l.map((r) => JSON.stringify(r)).join(',\n')}\n]`).join(',\n')}\n}}\n`);
console.log(`${all.length} players, ${all.filter((r) => r[6]).length} in the NHL, ${all.filter((r) => r[4]).length} with overall → ${out}`);
