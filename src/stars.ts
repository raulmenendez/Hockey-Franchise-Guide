import type { Franchise, Player, Ratings } from './types';
import { FREE_AGENT, isGoalie, isRetired } from './types';
import { myTeam, teamsOf, type LeagueTeam } from './league';
import { movedPlayers, type Move, type MoveIndex } from './moves';
import { norm } from './players';

/** How many stars a team card shows, and how many franchise players a team can have. */
export const TOP = 5;
export const MAX_FRANCHISE = 3;

export interface TeamStars {
  team: LeagueTeam;
  /** Rated players of the team, best first */
  players: Player[];
  franchise: Player[];
  /** The franchise players are your pick, not the app's proposal */
  custom: boolean;
  /** Average of its five best */
  power: number;
}

const byOverall = (a: Player, b: Player) => b.overall - a.overall || a.age - b.age;

/** Who a team is built around: the best player, but a veteran in his mid-thirties counts a bit less. */
const cornerstone = (p: Player) =>
  p.overall - Math.max(0, p.age - 33) * 0.8;

/** The app's proposal, until you mark your own. */
const proposed = (players: Player[]): Player[] =>
  players.length ? [players.reduce((a, b) => (cornerstone(b) > cornerstone(a) ? b : a))] : [];

/** Stars of every team, from where the players are in your save. */
export function leagueStars(f: Franchise): TeamStars[] {
  const me = myTeam(f);
  const byTeam = new Map<string, Player[]>();
  for (const p of f.players) {
    if (p.overall <= 0 || p.team === FREE_AGENT || isRetired(p)) continue;
    const name = p.team ?? me?.name ?? '';
    const list = byTeam.get(name);
    if (list) list.push(p); else byTeam.set(name, [p]);
  }
  return teamsOf(f).map((team) => {
    const players = (byTeam.get(team.name) ?? []).sort(byOverall);
    const marks = f.franchisePlayers?.[team.id];
    const marked = marks ? players.filter((p) => marks.includes(norm(p.name))) : [];
    // Every player you marked has left the team: back to the proposal. An empty list is "nobody", on purpose.
    const custom = !!marks && (marks.length === 0 || marked.length > 0);
    const top = players.slice(0, TOP);
    return { team, players, custom, franchise: custom ? marked : proposed(players), power: top.length ? top.reduce((s, p) => s + p.overall, 0) / top.length : 0 };
  });
}

/** Marks or unmarks a franchise player. Kept by name, so it survives loading the rosters again. */
export function toggleFranchise(f: Franchise, s: TeamStars, p: Player): Franchise {
  const now = s.franchise.map((x) => norm(x.name));
  const key = norm(p.name);
  if (!now.includes(key) && now.length >= MAX_FRANCHISE) return f;
  return { ...f, franchisePlayers: { ...f.franchisePlayers, [s.team.id]: now.includes(key) ? now.filter((x) => x !== key) : [...now, key] } };
}

/** Back to the app's proposal for a team. */
export function resetFranchise(f: Franchise, teamId: string): Franchise {
  const { [teamId]: _, ...rest } = f.franchisePlayers ?? {};
  return { ...f, franchisePlayers: rest };
}

/** The star first (best franchise player), then the rest of the team's best. */
export function headline(s: TeamStars): { star?: Player; rest: Player[] } {
  const star = s.franchise[0] ?? s.players[0];
  return { star, rest: s.players.filter((p) => p !== star).slice(0, TOP - 1) };
}

export interface StarMove {
  move: Move;
  player: Player;
  /** Team abbreviations, or 'FA' */
  from: string;
  to: string;
  /** Teams whose stars it changes */
  teams: string[];
  /** Its day has already come in your save */
  due: boolean;
}

/**
 * Real trades and signings still to be done in the save that change the stars of a team: one of its
 * stars or franchise players leaves, or somebody arrives who would be one. Only the next move of each player.
 */
export function pendingStarMoves(f: Franchise, stars: TeamStars[], moves: Move[], index: MoveIndex, day: string): StarMove[] {
  const shown = new Set<Player>();
  const bar = new Map<string, number>(); // overall needed to be a star of each team
  for (const s of stars) {
    for (const p of [...s.players.slice(0, TOP), ...s.franchise]) shown.add(p);
    bar.set(s.team.abbr, s.players[TOP - 1]?.overall ?? 1);
  }
  const abbr = new Map(stars.map((s) => [s.team.name, s.team.abbr]));
  const me = myTeam(f)?.abbr ?? '';
  const out: StarMove[] = [];
  const seen = new Set<Player>();
  for (const m of moves) {
    const status = index.status(m);
    if (status !== 'pending') continue;
    for (const [name, , to] of movedPlayers(m)) {
      const p = index.player(name);
      if (!p || seen.has(p)) continue;
      const from = !p.team ? me : p.team === FREE_AGENT ? FREE_AGENT : abbr.get(p.team) ?? p.team;
      if (from === to) continue;
      const teams: string[] = [];
      if (shown.has(p)) teams.push(from);
      if (p.overall >= (bar.get(to) ?? Infinity)) teams.push(to);
      if (!teams.length) continue;
      seen.add(p);
      out.push({ move: m, player: p, from, to, teams, due: m.d <= day });
    }
  }
  return out;
}

export interface Skill { label: string; value: number }
/** The four ratings that tell what kind of skater he is (goalies have none). */
export function mainSkills(p: Player): Skill[] {
  if (isGoalie(p.primaryPosition)) return [];
  const r = p.ratings;
  const best = (a: keyof Ratings, b: keyof Ratings) => { const v = [r[a], r[b]].filter((x): x is number => typeof x === 'number'); return v.length ? Math.max(...v) : undefined; };
  const list: [string, number | undefined][] = [['Velocidad', best('speed', 'acceleration')], ['Regate', r.deking], ['Pase', r.passing], ['Tiro', best('slapShot', 'wristShot')]];
  return list.filter((x): x is [string, number] => x[1] !== undefined).map(([label, value]) => ({ label, value }));
}
