import type { Franchise } from './types';

export interface LeagueTeam {
  id: string;
  /** Shown in the app; can be renamed on the device. */
  name: string;
  abbr: string;
  league: string;
  division: string;
  color?: string;
  color2?: string;
  /** City shown above the nickname */
  city?: string;
}

export const LEAGUES = ['Conferencia Este', 'Conferencia Oeste'] as const;
export const DIVISIONS = ['Atlántico', 'Metropolitana', 'Central', 'Pacífico'] as const;

// Starting structure of the 32-team league (2026-27 alignment), with team names in plain text
// and their colours. No logos or official lettering. Names can be changed on each device.
const raw: [string, string, string, string, string, string][] = [
  ['Boston Bruins', 'BOS', 'Conferencia Este', 'Atlántico', '#FFB81C', '#000000'],
  ['Buffalo Sabres', 'BUF', 'Conferencia Este', 'Atlántico', '#003087', '#FFB81C'],
  ['Detroit Red Wings', 'DET', 'Conferencia Este', 'Atlántico', '#CE1126', '#FFFFFF'],
  ['Florida Panthers', 'FLA', 'Conferencia Este', 'Atlántico', '#041E42', '#C8102E'],
  ['Montreal Canadiens', 'MTL', 'Conferencia Este', 'Atlántico', '#AF1E2D', '#192168'],
  ['Ottawa Senators', 'OTT', 'Conferencia Este', 'Atlántico', '#DA1A32', '#B79257'],
  ['Tampa Bay Lightning', 'TBL', 'Conferencia Este', 'Atlántico', '#002868', '#FFFFFF'],
  ['Toronto Maple Leafs', 'TOR', 'Conferencia Este', 'Atlántico', '#00205B', '#FFFFFF'],
  ['Carolina Hurricanes', 'CAR', 'Conferencia Este', 'Metropolitana', '#CE1126', '#000000'],
  ['Columbus Blue Jackets', 'CBJ', 'Conferencia Este', 'Metropolitana', '#002654', '#CE1126'],
  ['New Jersey Devils', 'NJD', 'Conferencia Este', 'Metropolitana', '#CE1126', '#000000'],
  ['New York Islanders', 'NYI', 'Conferencia Este', 'Metropolitana', '#00539B', '#F47D30'],
  ['New York Rangers', 'NYR', 'Conferencia Este', 'Metropolitana', '#0038A8', '#CE1126'],
  ['Philadelphia Flyers', 'PHI', 'Conferencia Este', 'Metropolitana', '#F74902', '#000000'],
  ['Pittsburgh Penguins', 'PIT', 'Conferencia Este', 'Metropolitana', '#000000', '#FCB514'],
  ['Washington Capitals', 'WSH', 'Conferencia Este', 'Metropolitana', '#041E42', '#C8102E'],
  ['Chicago Blackhawks', 'CHI', 'Conferencia Oeste', 'Central', '#CF0A2C', '#000000'],
  ['Colorado Avalanche', 'COL', 'Conferencia Oeste', 'Central', '#6F263D', '#236192'],
  ['Dallas Stars', 'DAL', 'Conferencia Oeste', 'Central', '#006847', '#8F8F8C'],
  ['Minnesota Wild', 'MIN', 'Conferencia Oeste', 'Central', '#154734', '#A6192E'],
  ['Nashville Predators', 'NSH', 'Conferencia Oeste', 'Central', '#FFB81C', '#041E42'],
  ['St. Louis Blues', 'STL', 'Conferencia Oeste', 'Central', '#002F87', '#FCB514'],
  ['Utah Mammoth', 'UTA', 'Conferencia Oeste', 'Central', '#6CACE4', '#010101'],
  ['Winnipeg Jets', 'WPG', 'Conferencia Oeste', 'Central', '#041E42', '#AC162C'],
  ['Anaheim Ducks', 'ANA', 'Conferencia Oeste', 'Pacífico', '#F47A38', '#000000'],
  ['Calgary Flames', 'CGY', 'Conferencia Oeste', 'Pacífico', '#C8102E', '#F1BE48'],
  ['Edmonton Oilers', 'EDM', 'Conferencia Oeste', 'Pacífico', '#041E42', '#FF4C00'],
  ['Los Angeles Kings', 'LAK', 'Conferencia Oeste', 'Pacífico', '#111111', '#A2AAAD'],
  ['San Jose Sharks', 'SJS', 'Conferencia Oeste', 'Pacífico', '#006D75', '#EA7200'],
  ['Seattle Kraken', 'SEA', 'Conferencia Oeste', 'Pacífico', '#001628', '#99D9D9'],
  ['Vancouver Canucks', 'VAN', 'Conferencia Oeste', 'Pacífico', '#00205B', '#00843D'],
  ['Vegas Golden Knights', 'VGK', 'Conferencia Oeste', 'Pacífico', '#333F42', '#B4975A'],
];

export const defaultTeams = (): LeagueTeam[] =>
  raw.map(([name, abbr, league, division, color, color2]) => ({ id: abbr.toLowerCase(), name, abbr, league, division, color, color2, city: CITIES[abbr] }));

const CITIES: Record<string, string> = { BOS: 'Boston', BUF: 'Buffalo', DET: 'Detroit', FLA: 'Florida', MTL: 'Montreal', OTT: 'Ottawa', TBL: 'Tampa Bay', TOR: 'Toronto', CAR: 'Carolina', CBJ: 'Columbus', NJD: 'New Jersey', NYI: 'New York', NYR: 'New York', PHI: 'Philadelphia', PIT: 'Pittsburgh', WSH: 'Washington', CHI: 'Chicago', COL: 'Colorado', DAL: 'Dallas', MIN: 'Minnesota', NSH: 'Nashville', STL: 'St. Louis', UTA: 'Utah', WPG: 'Winnipeg', ANA: 'Anaheim', CGY: 'Calgary', EDM: 'Edmonton', LAK: 'Los Angeles', SJS: 'San Jose', SEA: 'Seattle', VAN: 'Vancouver', VGK: 'Vegas' };

/** Nickname without the city ("Maple Leafs"), or the whole name if it was renamed. */
export const nickname = (t: LeagueTeam) => (t.city && t.name.startsWith(t.city + ' ') ? t.name.slice(t.city.length + 1) : t.name);
export const teamByAbbr = (f: Franchise, abbr: string) => teamsOf(f).find((t) => t.abbr === abbr);

/** Colours for a team by name (players store team names). */
export const teamColors = (f: Franchise, name?: string) => {
  const t = teamsOf(f).find((x) => x.name === name) ?? (name === undefined ? myTeam(f) : undefined);
  return t ? { color: t.color ?? '#0b1f3a', color2: t.color2 ?? '#c8102e' } : null;
};

/** Teams of a franchise (older saves get the default league). */
export const teamsOf = (f: Franchise): LeagueTeam[] => (f.teams ? f.teams.map((t) => (t.city ? t : { ...t, city: CITIES[t.abbr] })) : defaultTeams());
export const myTeam = (f: Franchise): LeagueTeam | undefined => teamsOf(f).find((t) => t.id === f.myTeamId);
/** Other teams, for "where is this player" pickers. */
export const rivalTeams = (f: Franchise) => teamsOf(f).filter((t) => t.id !== f.myTeamId);

/** You now run another team of this save: your players stay with your old team and the new one's become yours. */
export function switchTeam(f: Franchise, team: LeagueTeam): Franchise {
  if (f.myTeamId === team.id) return f;
  const old = myTeam(f);
  const swap = (name: string | undefined) => (name === team.name ? undefined : name ?? old?.name);
  return {
    ...f,
    teams: teamsOf(f),
    myTeamId: team.id,
    team: team.name,
    name: f.name === f.team ? team.name : f.name,
    players: f.players.map((p) => ({ ...p, team: swap(p.team) })),
    // Where the players of the real moves came from follows the same change, so they can still be undone.
    moves: f.moves && Object.fromEntries(Object.entries(f.moves).map(([id, m]) => [id, m.prev
      ? { ...m, prev: Object.fromEntries(Object.entries(m.prev).map(([p, was]) => [p, swap(was ?? undefined) ?? null])) } : m])),
    myLines: f.otherLines?.[team.id],
    otherLines: old ? { ...f.otherLines, [old.id]: f.myLines } : f.otherLines,
  };
}

/** Groups teams as conference → division → teams, in display order. */
export function byDivision(teams: LeagueTeam[]) {
  return LEAGUES.map((league) => ({
    league,
    divisions: DIVISIONS.map((division) => ({ division, teams: teams.filter((t) => t.league === league && t.division === division) })).filter((d) => d.teams.length > 0),
  }));
}
