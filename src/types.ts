import { t } from './i18n';

export const POSITIONS = ['C', 'LW', 'RW', 'LD', 'RD', 'G'] as const;
export type Position = (typeof POSITIONS)[number];

/** 'Prospecto': drafted or signed, but playing in juniors, college or Europe. */
export const LEVELS = ['NHL', 'AHL', 'Prospecto'] as const;
export type Level = (typeof LEVELS)[number];
export const levelLabel = (l: Level) => (l === 'NHL' ? t('Primer equipo') : l === 'AHL' ? 'AHL' : t('Prospecto'));

export const CONTRACT_STATUSES = ['Firmado', 'Entrada (ELC)', 'RFA', 'UFA', 'Agente libre'] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

/** Shoots (or catches, goalies) left or right. */
export type Hand = 'R' | 'L';

/** Goals [yours, the rival's]; a third value of 1 = decided in overtime or a shootout, so the loser gets a point. */
export type Score = [number, number, number?];
/** A number of a team and its place in the league. */
export interface TeamNumber { value: string; rank?: number }
export type PreviewStat = 'goalsFor' | 'goalsAgainst' | 'powerPlay' | 'penaltyKill';
export interface TeamLeader { name: string; points?: number }
/** What the game shows before one of your games (see src/preview.ts). In every pair, yours first. */
export interface GamePreview {
  stats?: Partial<Record<PreviewStat, [TeamNumber, TeamNumber]>>;
  leaders?: [TeamLeader, TeamLeader];
  /** Games won by each one against the other this season */
  record?: [number, number];
  /** Goals of their last game */
  last?: [number, number];
  /** First star of that game, with the numbers the screen gives him. `team`: abbreviation */
  star?: { name: string; team?: string; stats: { label: string; value: string }[] };
}
/** Team stats at the end of a game (see src/gameStats.ts). */
export type StatKey = 'shots' | 'hits' | 'attack' | 'passing' | 'faceoffs' | 'penalties' | 'powerPlays' | 'powerPlayTime' | 'shorthanded';
/** As the game writes them («27», «11:54», «82.1%», «0/2»): yours and the rival's. '' = not known. */
export type GameStats = Partial<Record<StatKey, [string, string]>>;
/** Wins, losses in regulation and losses in overtime or a shootout. */
export type Rec = [number, number, number];

/** The six ratings the game's player list shows for a skater. All optional; goalies are kept with none. */
export interface Ratings {
  acceleration?: number;
  speed?: number;
  deking?: number;
  passing?: number;
  slapShot?: number;
  wristShot?: number;
}

export interface Contract {
  /** Annual salary in millions of dollars */
  salary: number;
  yearsLeft: number;
  status: ContractStatus;
}

/** From the lowest to the highest: Specialist, All-Star and Elite, as the game writes them. */
export type XFactorTier = 'Specialist' | 'All-Star' | 'Elite';
export interface XFactor { name: string; /** Missing when the photo does not let it be read */ tier?: XFactorTier }

export interface Player {
  id: string;
  name: string;
  primaryPosition: Position;
  secondaryPositions: Position[];
  age: number;
  overall: number;
  /** The overall is this app's estimate, from real numbers: the game's replaces it */
  estimated?: true;
  potential?: string; // A, B, C, D, or a number
  shoots: Hand;
  level: Level;
  contract: Contract;
  ratings: Ratings;
  notes?: string;
  /** Injured in your save: out of the lines until you mark him as healthy. `sub`: who takes his spot (player id) */
  injured?: { sub?: string };
  /** He has X-Factors in the game. Empty: we know that he does, but not which ones */
  xFactors?: XFactor[];
  /** Season of the save when you last read or typed him; without it, he is as the first season began */
  seen?: number;
  /** Where the player is: undefined = your team, 'FA' = free agent, 'RET' = retired, otherwise another team's name */
  team?: string;
}

/** A change of team you made by hand (signing, trade or edit), for the transaction log. */
export interface LogEntry {
  id: string;
  /** Day of your save (YYYY-MM-DD) */
  d: string;
  kind: 'sign' | 'trade' | 'edit';
  /** Teams by abbreviation, 'FA' for free agents, 'RET' for retired. `level` and `contract`: before the change, to undo it. */
  players: { id: string; name: string; pos: Position; from: string; to: string; level: Level; contract: Contract }[];
}

/** Eastern or Western Conference. */
export type LeagueKey = 'E' | 'W';

/** A playoff game of your save, seen from the team you had. */
export interface PlayoffGame { date: string; team: string; rival: string; away: boolean; goals: number; rivalGoals: number; /** Decided in overtime */ ot?: 1 }

/** Playoffs of your save. */
export interface SavePlayoffs {
  /**
   * Teams by seed (8 per conference, '' = unknown; see src/playoffs.ts). Until there are, the bracket follows the standings;
   * they are noted with the first result or when you correct them.
   */
  seeds?: Partial<Record<LeagueKey, string[]>>;
  /**
   * The seeds were noted along with a result, not corrected by hand: the bracket still follows the
   * standings, and these are only used when the standings no longer have the whole conference.
   */
  auto?: boolean;
  /** Seeds the standings gave when you corrected yours (or chose to keep them), not to ask again. */
  seen?: Partial<Record<LeagueKey, string[]>>;
  /** Games won by each team, by series key (see src/playoffs.ts). */
  series?: Record<string, { a: string; b: string; x: number; y: number }>;
  /** Games of your own series. */
  games?: PlayoffGame[];
}

/** How far a team got: Stanley Cup won, lost in the Final, in the conference final, in the second round, in the first, or no playoffs. */
export type SeasonResult = 'champion' | 'final' | 'conference' | 'second' | 'first' | 'out';
/** `team`: abbreviation, when known */
export interface Award { name: string; team?: string }

/** How a team's season ended, in your save or in real life. */
export interface SeasonOutcome {
  w?: number;
  l?: number;
  otl?: number;
  /** Place in its division */
  place?: number;
  result?: SeasonResult;
  /** Team of its last series, and that series' score (the team's wins first) */
  rival?: string;
  score?: [number, number];
  /** Playoff games won and lost */
  po?: [number, number];
  champion?: string;
  /** Hart (most valuable), Norris (defenseman), Vezina (goalie) and Conn Smythe (playoffs) */
  hart?: Award;
  norris?: Award;
  vezina?: Award;
  smythe?: Award;
}

/** What you did in a season. */
export interface SeasonMoves {
  /** Real moves your save has, out of the important ones */
  done: number;
  total: number;
  /** Real trades you skipped */
  skipped: number;
  /** Players who really retired and you kept */
  kept: string[];
  /** Your own trades */
  trades: string[];
  /** Free agents you signed on your own */
  signings: number;
}

/** What is kept when you close a season. */
export interface ClosedSeason extends SeasonOutcome {
  team: string;
  moves: SeasonMoves;
  /** Your starters when it was closed («C Auston Matthews») */
  starters: string[];
  /** Every team's players when it was closed, by abbreviation (names) */
  rosters: Record<string, string[]>;
  note?: string;
}

/** What you ask of a season: rebuild, stay in the race, make the playoffs or win the Stanley Cup. */
export type GoalId = 'rebuild' | 'fight' | 'playoffs' | 'cup';
export interface SeasonGoal {
  id: GoalId;
  /** Games you had played when you set it */
  from: number;
  /** Place of your roster in the league that day, when every team's was known */
  roster?: number;
  /** Young players on your main roster when the season was closed (see src/board.ts) */
  young?: number;
}

export type LeaderStat = 'points' | 'goals' | 'assists' | 'plusMinus' | 'wins' | 'savePct' | 'gaa';
/** One of the best of the league in a stat. `team`: its abbreviation · `value`: as the game writes it */
export interface LeaderLine { name: string; team: string; gp: number; value: string }

export interface Franchise {
  id: string;
  name: string;
  team: string;
  season: number;
  /** Salary cap (or your own limit) in millions */
  budget?: number;
  /** League teams (cities by default, renamable on the device) */
  teams?: import('./league').LeagueTeam[];
  /** Your team within `teams` */
  myTeamId?: string;
  /** Day your save is on (YYYY-MM-DD) */
  currentDate?: string;
  /** Your calendar from the second season on, by team and day: «DET» at home, «@DET» away (see src/mySchedule.ts) */
  schedule?: Record<string, Record<string, string>>;
  /** Results in your save, keyed by gameKey() */
  results?: Record<string, Score>;
  /** Results of the other teams in your save, keyed by leagueKey(): the visitor's goals first */
  leagueResults?: Record<string, Score>;
  /** Team stats of the games in your save, keyed by gameKey() */
  gameStats?: Record<string, GameStats>;
  /** What the game says before your games, keyed by gameKey() */
  previews?: Record<string, GamePreview>;
  /** League leaders of your save by stat, read from a photo (see src/leaders.ts) */
  leaders?: Partial<Record<LeaderStat, { date: string; rows: LeaderLine[] }>>;
  /** Standings of your save, read from a photo or typed: W-L-OTL by team abbreviation */
  saveStandings?: {
    date: string;
    rows: Record<string, Rec>;
    /** The rows are in the order of the table, which settles level teams (see src/saveStandings.ts). Missing in older saves. */
    sorted?: boolean;
    /** Your team's results that `rows` already count (set when typed by hand); later ones are added on top. */
    counted?: { team: string; results: Record<string, Score> };
    /** Every other standings you have read this season, by day, oldest first: they tell how each team moves (see src/progress.ts) */
    before?: { date: string; rows: Record<string, Rec> }[];
  };
  /** Playoffs of the season being played */
  playoffs?: SavePlayoffs;
  /** Goalies you chose for a game instead of the probable ones, by game key (player ids). */
  goalies?: Record<string, { mine?: string; theirs?: string }>;
  /** Your lines as you set them, by slot (LW1, C1… RD3, G1): player ids. An empty slot follows the app's proposal. */
  myLines?: Record<string, string>;
  /** Lines of the rivals, read from a photo or set by hand, by team abbreviation: as `myLines`. */
  rivalLines?: Record<string, Record<string, string>>;
  /** Day of the rosters loaded in the save: real moves up to then are already in it */
  rosterDay?: string;
  /** Real moves of the season you decided on, by move id. `prev`: where each player it took was before (null = your team). `to`: team he signed with in your save, when it was another. */
  moves?: Record<string, { s: 'done' | 'skipped'; prev?: Record<string, string | null>; to?: string }>;
  /** Changes of team you made by hand */
  log?: LogEntry[];
  /** `myLines` of the teams you had before changing team, by team id */
  otherLines?: Record<string, Franchise['myLines']>;
  /** Franchise players you marked, by team id (normalised names). A team that isn't here shows the app's proposal. */
  franchisePlayers?: Record<string, string[]>;
  /** How the assistant weighs now vs. future */
  strategy?: Strategy;
  /** The goal you set for this season, which the board judges you by (see src/board.ts) */
  goal?: SeasonGoal;
  /** Seasons already played in this save */
  past?: { season: number; team?: string; goal?: SeasonGoal; schedule?: Franchise['schedule']; results?: Franchise['results']; gameStats?: Franchise['gameStats']; leagueResults?: Franchise['leagueResults']; leaders?: Franchise['leaders']; saveStandings?: Franchise['saveStandings']; playoffs?: SavePlayoffs; /** Missing in seasons left behind without closing them */ closed?: ClosedSeason }[];
  players: Player[];
  createdAt: string;
  updatedAt: string;
}

export const RATING_GROUPS: { title: string; fields: { key: keyof Ratings; label: string }[] }[] = [
  { title: 'Patinaje', fields: [{ key: 'acceleration', label: 'Aceleración' }, { key: 'speed', label: 'Velocidad' }] },
  {
    title: 'Con el disco',
    fields: [
      { key: 'deking', label: 'Regate' },
      { key: 'passing', label: 'Pase' },
      { key: 'slapShot', label: 'Potencia de slap shot' },
      { key: 'wristShot', label: 'Potencia de wrist shot' },
    ],
  },
];

export const isGoalie = (p: Position) => p === 'G';
export const isDefense = (p: Position) => p === 'LD' || p === 'RD';

export const FREE_AGENT = 'FA';
/** Kept in the franchise, out of every list, so a retirement can be undone. */
export const RETIRED = 'RET';
export const isRetired = (p: Player) => p.team === RETIRED;
export const isMine = (p: Player) => !p.team;
/** Whether enough of these players have an overall to compare them. Players read without one have 0. */
export const areRated = (players: Player[]) => players.filter((p) => p.overall > 0).length >= 12;
/** An overall as it is written everywhere: "~" in front when it is estimated, "—" when there is none. */
export const ovrText = (p?: { overall: number; estimated?: boolean }) => (p?.overall ? `${p.estimated ? '~' : ''}${p.overall}` : '—');
export const isFreeAgent = (p: Player) => p.team === FREE_AGENT;
export const teamLabel = (p: Player) => (!p.team ? t('Mi equipo') : p.team === FREE_AGENT ? t('Agente libre') : p.team === RETIRED ? t('Retirado') : p.team);

export type Strategy = 'win' | 'balanced' | 'rebuild';
export const STRATEGIES: { id: Strategy; label: string; hint: string }[] = [
  { id: 'win', label: 'Ganar ya', hint: 'Prioriza el rendimiento inmediato aunque sean veteranos caros.' },
  { id: 'balanced', label: 'Equilibrado', hint: 'Busca mejorar sin hipotecar el futuro.' },
  { id: 'rebuild', label: 'Reconstruir', hint: 'Prioriza juventud, potencial y contratos baratos.' },
];
