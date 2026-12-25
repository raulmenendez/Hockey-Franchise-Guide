#!/usr/bin/env node
/**
 * What the points of a defenseman do not tell: ice time, plus-minus against his own teammates, blocked shots
 * and pucks won and lost, in the three seasons before 2026-27. From SportsDataverse's NHL box scores (CC BY 4.0,
 * https://github.com/sportsdataverse/sportsdataverse-data). Those seasons are over: run it once a year.
 *
 *   node scripts/build-defense.mjs [folder with the CSV files, not to download them again]
 *
 * Output: { source, fields, players: [[name, [season start, games, minutes, relative +/-, blocks, takeaways - giveaways], ...]] }
 *   all but the games are per game
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'scripts/defense-2026.json';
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
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const minutes = (t) => { const [m, s] = String(t).split(':').map(Number); return m + (s || 0) / 60; };
const round = (x, n = 2) => Number(x.toFixed(n));

const names = new Map(), players = new Map();
for (const start of [2023, 2024, 2025]) {
  for (const r of await csv('nhl_rosters', `rosters_${start + 1}.csv`)) names.set(r.player_id, `${r.first_name} ${r.last_name}`);
  // Regular season only: the third and fourth pair of digits of the game id are the type, 02
  const box = (await csv('nhl_skater_boxscores', `skater_box_${start + 1}.csv`)).filter((r) => r.game_id.slice(4, 6) === '02' && minutes(r.toi) > 0);
  const teams = new Map();
  for (const r of box) {
    const k = `${r.game_id}|${r.team_id}`, t = teams.get(k) ?? { n: 0, pm: 0 };
    t.n++; t.pm += Number(r.plus_minus); teams.set(k, t);
  }
  for (const r of box) {
    if (r.position !== 'D') continue;
    const t = teams.get(`${r.game_id}|${r.team_id}`);
    const all = players.get(r.player_id) ?? new Map();
    const s = all.get(start) ?? { gp: 0, toi: 0, pm: 0, blk: 0, puck: 0 };
    s.gp++; s.toi += minutes(r.toi); s.pm += Number(r.plus_minus) - t.pm / t.n;
    s.blk += Number(r.blocked_shots); s.puck += Number(r.takeaways) - Number(r.giveaways);
    all.set(start, s); players.set(r.player_id, all);
  }
}
const list = [...players].map(([id, all]) => [names.get(id), ...[...all].map(([y, s]) => [y, s.gp, round(s.toi / s.gp), round(s.pm / s.gp, 3), round(s.blk / s.gp), round(s.puck / s.gp)])]);
const lost = list.filter((r) => !r[0]).length;
writeFileSync(OUT, `{"source":"SportsDataverse (NHL box scores), CC BY 4.0","players":[\n${list.filter((r) => r[0]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`);
console.log(`${list.length - lost} defensemen, ${lost} without a name → ${OUT}`);
