import type { Franchise, Player, Position, Ratings } from './types';
import { newId } from './storage';
import { myTeam, teamByAbbr } from './league';

/** Real rosters of the 32 teams on `activeDate`, built by scripts/build-rosters.mjs. */
export interface RosterFile {
  season: number;
  built: string;
  activeDate: string;
  /** false when they come without the game's ratings: names, teams and positions only */
  ratings?: boolean;
  fields: string[];
  teams: Record<string, (string | number | null)[][]>;
  freeAgents: (string | number | null)[][];
}

let cache: Promise<RosterFile | null> | null = null;
/** The file lives in public/data so the app only downloads it when it is needed. */
export function loadRosters(): Promise<RosterFile | null> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/rosters-2026.json`)
    .then((r) => (r.ok ? (r.json() as Promise<RosterFile>) : null))
    .catch(() => null);
  return cache;
}

const RATING_KEYS: (keyof Ratings)[] = ['acceleration', 'speed', 'deking', 'passing', 'slapShot', 'wristShot'];

function toPlayer(file: RosterFile, row: (string | number | null)[], team: string | undefined): Player {
  const v = (k: string) => row[file.fields.indexOf(k)];
  const ratings: Ratings = {};
  for (const k of RATING_KEYS) {
    const x = v(k);
    if (typeof x === 'number') ratings[k] = x;
  }
  return {
    id: newId(),
    name: String(v('name')),
    primaryPosition: v('pos') as Position,
    secondaryPositions: String(v('sec') ?? '').split(',').filter(Boolean) as Position[],
    age: Number(v('age') ?? 0),
    overall: Number(v('ovr') ?? 0),
    shoots: (v('shoots') as Player['shoots'] | null) ?? 'L',
    // Off the NHL roster on the reference day: with the farm team.
    level: v('nhl') === 0 ? 'AHL' : 'NHL',
    // Contracts are not public in this data: read them from a photo of the Contracts screen.
    contract: team === 'FA' ? { salary: 0, yearsLeft: 0, status: 'Agente libre' } : { salary: 0, yearsLeft: 0, status: 'Firmado' },
    ratings,
    team,
  };
}

/** Every player of the file as players of this franchise: yours without a team, the rest with their team's name. */
export function rosterPlayers(f: Franchise, file: RosterFile): Player[] {
  const me = myTeam(f);
  const out: Player[] = [];
  for (const [abbr, rows] of Object.entries(file.teams)) {
    const tm = teamByAbbr(f, abbr);
    if (!tm) continue;
    const team = me && tm.id === me.id ? undefined : tm.name;
    for (const r of rows) out.push(toPlayer(file, r, team));
  }
  for (const r of file.freeAgents) out.push(toPlayer(file, r, 'FA'));
  return out;
}

/** How many players each part of the league has in the file. */
export function rosterCount(file: RosterFile) {
  return Object.values(file.teams).reduce((n, r) => n + r.length, 0) + file.freeAgents.length;
}
