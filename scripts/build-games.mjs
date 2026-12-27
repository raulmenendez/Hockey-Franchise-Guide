#!/usr/bin/env node
/**
 * The leaders of each real game of 2026-27, for its page (Liga → Liga real → Resultados), from SportsDataverse's
 * NHL box scores (CC BY 4.0, https://github.com/sportsdataverse/sportsdataverse-data). Wikipedia's game logs only
 * have the goalie. Run it after build-rosters.mjs: the box scores write "J. Markstrom", the rosters have the accents.
 *
 *   node scripts/build-games.mjs [folder with the CSV files, not to download them again]
 *
 * Output: { season, source, built, games: [[day, away, home, side, side], ...] }, visitor first. A side is
 *   [scorers [[name, goals], ...], points, shots, goalie [name, saves, shots against],
 *    goals of the season, assists of the season, points of the season]
 * where a mark is [value, name, name?], or [value, how many] when more than two share it. The season ones are what
 * the leader of the team had with it after that game. null when nobody has one.
 *
 * It also writes in src/data/schedule-2026.json the final scores that Wikipedia does not have yet.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lines, norm, today } from './wiki.mjs';

const START = 2026;
const OUT = 'public/data/games-2026.json';
const URL = 'https://github.com/sportsdataverse/sportsdataverse-data/releases/download';
const folder = process.argv[2];

async function csv(tag, file) {
  let text;
  if (folder && existsSync(join(folder, file))) text = readFileSync(join(folder, file), 'utf8');
  else {
    const res = await fetch(`${URL}/${tag}/${file}`);
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    text = await res.text();
  }
  const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1] ?? m[2]));
  // Regular season only: the third pair of digits of the game id is the type, 02
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))).filter((r) => r.game_id.slice(4, 6) === '02');
}

// "j markstrom" → "J. Markström"; without a name when two players would write it differently.
const known = new Map();
const rosters = JSON.parse(readFileSync('public/data/rosters-2026.json', 'utf8'));
for (const [name] of [...Object.values(rosters.teams).flat(), ...rosters.freeAgents]) {
  const [first, ...rest] = name.split(' ');
  const short = `${first[0]}. ${rest.join(' ')}`, key = norm(short);
  known.set(key, known.has(key) && known.get(key) !== short ? null : short);
}
const nameOf = (r) => known.get(norm(r.player_name)) ?? r.player_name;

const games = new Map();
const add = (r, kind) => {
  const g = games.get(r.game_id) ?? { day: r.game_date, sides: {} };
  games.set(r.game_id, g);
  (g.sides[r.home_away] ??= { team: r.team_abbrev, skaters: [], goalies: [] })[kind].push(r);
};
for (const r of await csv('nhl_skater_boxscores', `skater_box_${START + 1}.csv`)) add(r, 'skaters');
for (const r of await csv('nhl_goalie_boxscores', `goalie_box_${START + 1}.csv`)) add(r, 'goalies');

/** Best value of a list of [name, value]. */
function mark(list) {
  const top = Math.max(0, ...list.map((x) => x[1]));
  if (!top) return null;
  const best = list.filter((x) => x[1] === top).map((x) => x[0]);
  return best.length > 2 ? [top, best.length] : [top, ...best];
}

const teams = new Map();
function sideOf({ team, skaters, goalies }) {
  const season = teams.get(team) ?? new Map();
  teams.set(team, season);
  for (const r of skaters) {
    const s = season.get(r.player_id) ?? [nameOf(r), 0, 0, 0];
    s[1] += Number(r.goals); s[2] += Number(r.assists); s[3] += Number(r.points);
    season.set(r.player_id, s);
  }
  const of = (key) => mark(skaters.map((r) => [nameOf(r), Number(r[key])]));
  const total = (i) => mark([...season.values()].map((s) => [s[0], s[i]]));
  const goalie = goalies.map((r) => [nameOf(r), Number(r.saves), Number(r.shots_against)]).sort((a, b) => b[1] - a[1] || b[2] - a[2])[0];
  const scorers = skaters.filter((r) => Number(r.goals)).map((r) => [nameOf(r), Number(r.goals)]).sort((a, b) => b[1] - a[1]);
  return [scorers, of('points'), of('shots_on_goal'), goalie?.[2] ? goalie : null, total(1), total(2), total(3)];
}

const list = [];
// In order of play, for the marks of the season
for (const [, g] of [...games].sort(([a, x], [b, y]) => x.day.localeCompare(y.day) || a.localeCompare(b))) {
  const { away, home } = g.sides;
  if (away && home) list.push([g.day, away.team, home.team, sideOf(away), sideOf(home)]);
}
writeFileSync(OUT, lines({ season: START, source: 'SportsDataverse (NHL box scores), CC BY 4.0', built: today() }, 'games', list));

/** Final score as the schedule writes it: [away goals, home goals, '' | 'OT' | 'SO', away goalie, home goalie]. */
function resultOf({ away, home }) {
  const goals = (side) => side.skaters.reduce((n, r) => n + Number(r.goals), 0);
  const decision = (side) => side.goalies.find((r) => r.decision);
  const [a, h] = [decision(away), decision(home)];
  if (!a || !h || (a.decision === 'W') === (h.decision === 'W')) return null;
  const score = [goals(away), goals(home)];
  // The goal of the shootout is nobody's
  const shootout = score[0] === score[1];
  if (shootout) score[a.decision === 'W' ? 0 : 1]++;
  if ((score[0] > score[1]) !== (a.decision === 'W')) return null;
  const surname = (r) => nameOf(r).split(' ').slice(1).join(' ');
  return [...score, shootout ? 'SO' : a.decision === 'O' || h.decision === 'O' ? 'OT' : '', surname(a), surname(h)];
}

// Wikipedia takes hours to have some results: the ones it lacks, from the box scores.
const SCHEDULE = 'src/data/schedule-2026.json';
const { games: calendar, ...head } = JSON.parse(readFileSync(SCHEDULE, 'utf8'));
const results = new Map([...games.values()].filter((g) => g.sides.away && g.sides.home)
  .map((g) => [[g.day, g.sides.away.team, g.sides.home.team].join(), resultOf(g.sides)]));
const filled = [], differ = [];
for (const g of calendar) {
  const key = g.slice(0, 3).join(), result = results.get(key);
  if (!result) continue;
  if (g[3] === null) { g.splice(3, 5, ...result); filled.push(key); }
  else if (g.slice(3, 6).join() !== result.slice(0, 3).join()) differ.push(`${key} ${g.slice(3, 6)} / ${result.slice(0, 3)}`);
}
if (filled.length) writeFileSync(SCHEDULE, lines(head, 'games', calendar));
console.log(`Results that Wikipedia lacked: ${filled.join(' ') || 'none'}. Different: ${differ.join(' ; ') || 'none'}`);

// The two sources have to be the same games.
const real = new Set(calendar.filter((g) => g[3] !== null).map((g) => g.slice(0, 3).join()));
const mine = new Set(list.map((g) => g.slice(0, 3).join()));
console.log(`${list.length} games → ${OUT}`);
console.log(`Without leaders: ${[...real].filter((k) => !mine.has(k)).join(' ') || 'none'}. Not in the schedule: ${[...mine].filter((k) => !real.has(k)).join(' ') || 'none'}`);
