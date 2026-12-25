import { teamDepth } from './analysis';
import { abbrOf, movedPlayers, type Move, type MoveIndex } from './moves';
import { norm } from './players';
import type { RosterFile } from './rosters';
import { FREE_AGENT, type Franchise, type Player, type Position } from './types';

/**
 * How close your league is to the real one, as in the basketball app: the 23 best players of every
 * real team, the ones in the lines first, and whether the save has them there.
 *
 * The real team of a player is the one of the rosters file until a later real move takes him
 * elsewhere. Having him where he was on the day of your save counts too.
 */
export interface RealPlayer { name: string; pos: Position; ovr: number; starter: boolean }
/** `real`: his team in real life; `now`: where your save has him; `move`: the real move that would take him there */
export interface Gap extends RealPlayer { player: Player; real: string; now: string; move?: Move }
export interface Reality {
  pct: number;
  starters: number; startersOf: number;
  bench: number; benchOf: number;
  gaps: Gap[];
}

const ACTIVE = 23;

/** The real rosters on a day, best first, with the players of the four lines, three pairs and the first goalie marked. */
export function realRosters(file: RosterFile, moves: Move[], day: string): Map<string, RealPlayer[]> {
  const later = new Map<string, string>();
  for (const m of moves) {
    if (m.d <= file.activeDate || m.d > day) continue;
    for (const [n, , to] of movedPlayers(m)) later.set(norm(n), to);
  }
  const at = (k: string) => file.fields.indexOf(k);
  const [name, pos, sec, ovr, nhl] = ['name', 'pos', 'sec', 'ovr', 'nhl'].map(at);
  const teams = new Map<string, Player[]>(Object.keys(file.teams).map((x) => [x, []]));
  const add = (rows: RosterFile['freeAgents'], team: string) => {
    for (const r of rows) {
      const n = String(r[name]);
      teams.get(later.get(norm(n)) ?? team)?.push({
        id: n, name: n, primaryPosition: r[pos] as Position, secondaryPositions: String(r[sec] ?? '').split(',').filter(Boolean) as Position[],
        age: 0, overall: Number(r[ovr] ?? 0), shoots: 'L', level: r[nhl] === 0 ? 'AHL' : 'NHL', contract: { salary: 0, yearsLeft: 0, status: 'Firmado' }, ratings: {},
      });
    }
  };
  for (const [team, rows] of Object.entries(file.teams)) add(rows, team);
  add(file.freeAgents, FREE_AGENT);

  const out = new Map<string, RealPlayer[]>();
  for (const [team, all] of teams) {
    const starters = new Set(teamDepth(all).flatMap((d) => d.starters.slice(0, d.position === 'G' ? 1 : undefined)));
    const best = [...all].sort((a, b) => Number(starters.has(b)) - Number(starters.has(a)) || Number(b.level === 'NHL') - Number(a.level === 'NHL') || b.overall - a.overall).slice(0, ACTIVE);
    out.set(team, best.map((p) => ({ name: p.name, pos: p.primaryPosition, ovr: p.overall, starter: starters.has(p) })));
  }
  return out;
}

/** Null when the save has too few of the real players to say anything (made by hand, or from another roster). */
export function compareWithReal(f: Franchise, rosters: Map<string, RealPlayer[]>, moves: Move[], index: MoveIndex, day: string): Reality | null {
  const at = abbrOf(f);
  // The moves still to do that explain a gap, and where each player was before them
  const path = new Map<string, Move[]>();
  for (const m of moves) if (m.d <= day) for (const [n] of movedPlayers(m)) { const k = norm(n); path.set(k, [...(path.get(k) ?? []), m]); }
  const out: Reality = { pct: 0, starters: 0, startersOf: 0, bench: 0, benchOf: 0, gaps: [] };
  for (const [real, list] of rosters) for (const p of list) {
    const player = index.player(p.name);
    if (!player) continue;
    const now = at(player);
    const steps = path.get(norm(p.name)) ?? [];
    const last = steps[steps.length - 1];
    const onDay = last && movedPlayers(last).find(([n]) => norm(n) === norm(p.name))?.[2];
    const ok = now === real || now === onDay;
    if (p.starter) { out.startersOf++; if (ok) out.starters++; } else { out.benchOf++; if (ok) out.bench++; }
    if (!ok) out.gaps.push({ ...p, player, real, now, move: steps.find((m) => index.status(m) === 'pending' && movedPlayers(m).some(([n, , to]) => norm(n) === norm(p.name) && to === real)) });
  }
  const of = out.startersOf + out.benchOf;
  if (of < 200) return null;
  out.pct = Math.floor(((out.starters + out.bench) / of) * 100);
  out.gaps.sort((a, b) => Number(b.starter) - Number(a.starter) || b.ovr - a.ovr);
  return out;
}
