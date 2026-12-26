import type { Franchise, Player } from './types';
import { FREE_AGENT, RETIRED, areRated } from './types';
import { t } from './i18n';
import { myTeam, nickname, teamByAbbr, teamsOf } from './league';
import { norm } from './players';
import { SEASON } from './schedule';

/** Real moves of the 2026-27 season and its draft (scripts/build-moves.mjs), to copy them in the save. */
/** Besides players: money, a draft pick («2027-2»: year and round) or something not detailed. */
export type Extra = 'cash' | 'other' | `${number}-${number}`;
export interface Trade {
  id: string; d: string; k: 't';
  /** What each team receives: [team, [[name, position]], extras] */
  legs: [string, [string, string][], Extra[]][];
}
/** s = signing, w = waiver claim, r = release, f = became a free agent (not listed, only used to follow the player) */
export interface Single { id: string; d: string; k: 's' | 'w' | 'r'; n: string; p: string; to?: string; from?: string }
/** x = retires. `from`: last team. */
export interface Retirement {
  id: string; d: string; k: 'x'; n: string; p: string; from?: string; to?: undefined;
}
export type Move = Trade | Single | Retirement;
export interface MovesFile { built: string; from: string; moves: Move[] }

/** [pick, round, team, name, position, club, country] */
export type DraftPick = [number, number, string, string, string, string, string];
export interface DraftFile { built: string; picks: DraftPick[] }

export const cached = <T,>(file: string) => {
  let cache: Promise<T | null> | null = null;
  return () => (cache ??= fetch(`${import.meta.env.BASE_URL}data/${file}`).then((r) => (r.ok ? (r.json() as Promise<T>) : null)).catch(() => null)
    // Offline the first time: try again when it is needed again
    .then((x) => { if (!x) cache = null; return x; }));
};
export const loadMoves = cached<MovesFile>('moves-2026.json');
export const loadDraft = cached<DraftFile>('draft-2026.json');

/** Opening Day of the season after the real one: from then on, there is nothing real left to follow. */
const NEXT_OPENING_DAY = '2027-09-28';
/** Whether the save is still in its first season (or the winter after it), the one the real moves belong to. */
export const inRealSeason = (f: Franchise) => f.season === SEASON && (f.currentDate ?? '') < NEXT_OPENING_DAY;

/** Section of the app that lists a move */
export type MovesSection = 'trades' | 'signings' | 'retirements';
export const sectionOf = (m: Move): MovesSection => (m.k === 't' ? 'trades' : m.k === 'x' ? 'retirements' : 'signings');

/** Players a move takes somewhere: [name, position, team it goes to ('FA' when released, 'RET' when retired)]. */
export const movedPlayers = (m: Move): [string, string, string][] =>
  m.k === 't' ? m.legs.flatMap(([team, list]) => list.map(([n, p]): [string, string, string] => [n, p, team]))
    : [[m.n, m.p, m.k === 'x' ? RETIRED : m.k === 'r' ? FREE_AGENT : m.to!]];
export const teamsIn = (m: Move): string[] => (m.k === 't' ? m.legs.map((l) => l[0]) : [m.to, m.from].filter((x): x is string => !!x));

/**
 * done / skipped: what you marked. included: your save already has it (the starting roster was made
 * after the move). absent: none of its players is in your save. pending: still to be done.
 */
export type MoveStatus = 'done' | 'skipped' | 'included' | 'absent' | 'pending';

export interface MoveIndex {
  status: (m: Move) => MoveStatus;
  /** Player of the save with this name */
  player: (name: string) => Player | undefined;
  /** 2 = star, 1 = starter level, 0 = depth, from the overall of its best player */
  level: (m: Move) => 0 | 1 | 2;
  /** Whether the save has overalls: without them no move can be told to be small */
  rated: boolean;
}

/** A step of a player: move number, day, and the teams he left and joined. */
interface Step { i: number; d: string; from: string; to: string }

/** Where a player is, as an abbreviation ('FA' for free agents). */
export const abbrOf = (f: Franchise) => {
  const me = myTeam(f)?.abbr ?? '';
  const byName = new Map(teamsOf(f).map((t) => [t.name, t.abbr]));
  return (p: Player) => (!p.team ? me : p.team === FREE_AGENT ? FREE_AGENT : byName.get(p.team) ?? p.team);
};

export function indexMoves(f: Franchise, moves: Move[]): MoveIndex {
  const players = new Map<string, Player>();
  for (const p of f.players) {
    const k = norm(p.name);
    const old = players.get(k);
    if (!old || p.overall > old.overall) players.set(k, p); // same name twice: the better known one
  }
  const player = (name: string) => players.get(norm(name));
  const at = abbrOf(f);
  // Every player's steps, in order, to know if the save is already past a move.
  const path = new Map<string, Step[]>();
  const order = new Map<string, number>();
  moves.forEach((m, i) => {
    order.set(m.id, i);
    for (const [n, , to] of movedPlayers(m)) {
      const from = m.k === 't' ? m.legs.find((l) => l[0] !== to)?.[0] : m.from;
      const k = norm(n);
      path.set(k, [...(path.get(k) ?? []), { i, d: m.d, from: from ?? FREE_AGENT, to }]);
    }
  });
  /** Is this player, where the save has him now, already past his step number `s`? */
  const past = (steps: Step[], s: number, now: string): boolean => {
    if (steps.some((x, j) => j >= s && x.to === now)) return true;
    if (steps[s].from === now) return false;
    // Neither where he left from nor where he went: he is still before an earlier step, or has moved on.
    // Nobody has moved on yet from a move later than the rosters loaded in the save.
    return (!f.rosterDay || steps[s].d <= f.rosterDay) && (s === 0 || past(steps, s - 1, now));
  };
  const status = (m: Move): MoveStatus => {
    const mark = f.moves?.[m.id];
    if (mark) return mark.s;
    const here = movedPlayers(m).map(([n]) => ({ n, p: player(n) })).filter((x): x is { n: string; p: Player } => !!x.p);
    if (!here.length) return 'absent';
    if (m.k === 'x') return at(here[0].p) === RETIRED ? 'included' : 'pending';
    // The best player decides: depth pieces are often missing or out of date in the rosters.
    const { n, p } = here.reduce((a, b) => (b.p.overall > a.p.overall ? b : a));
    const steps = path.get(norm(n))!;
    return past(steps, steps.findIndex((x) => x.i === order.get(m.id)), at(p)) ? 'included' : 'pending';
  };
  const level = (m: Move) => {
    const best = Math.max(0, ...movedPlayers(m).map(([n]) => player(n)?.overall ?? 0));
    return best >= 86 ? 2 : best >= 80 ? 1 : 0;
  };
  return { status, player, level, rated: areRated(f.players) };
}

/** Important move: a top-six player or a star changes team, somebody retires, or it is your own team's. The rest are depth moves. */
export const isKeyMove = (m: Move, index: MoveIndex, me?: string) => m.k === 'x' || !index.rated || index.level(m) > 0 || (!!me && teamsIn(m).includes(me));

/** Its best player: [name, position, where he goes]. */
export function headliner(m: Move, index: MoveIndex): [string, string, string] {
  const ovr = (n: string) => index.player(n)?.overall ?? 0;
  return movedPlayers(m).reduce((a, b) => (!a[0] || ovr(b[0]) > ovr(a[0]) ? b : a), ['', '', ''] as [string, string, string]);
}

/** Its best player and where he goes: «Connor Hellebuyck → Devils». */
export function moveTitle(f: Franchise, m: Move, index: MoveIndex): string {
  if (m.k === 'x') return t('{name} se retira', { name: m.n });
  const [n, , to] = headliner(m, index);
  if (!n) return teamsIn(m).join(' / ');
  const team = teamByAbbr(f, to);
  return `${n} → ${to === FREE_AGENT ? t('Agente libre') : team ? nickname(team) : to}`;
}

/** Marks a move as done in the game and takes its players to their new teams in the app. */
export function doMove(f: Franchise, m: Move, index: MoveIndex): Franchise {
  const me = myTeam(f)?.abbr;
  const prev: Record<string, string | null> = {};
  const to = new Map<string, string | undefined>();
  for (const [n, , team] of movedPlayers(m)) {
    const p = index.player(n);
    if (!p) continue;
    const dest = team === FREE_AGENT || team === RETIRED ? team : team === me ? undefined : teamByAbbr(f, team)?.name;
    if (dest === undefined && team !== me) continue;
    if (p.team === dest) continue;
    prev[p.id] = p.team ?? null;
    to.set(p.id, dest);
  }
  return {
    ...f,
    moves: { ...f.moves, [m.id]: { s: 'done', prev } },
    players: f.players.map((p) => (to.has(p.id) ? { ...p, team: to.get(p.id) } : p)),
  };
}

/** He signed with another team in your save: the move counts as done, with him there. */
export function signElsewhere(f: Franchise, m: Single, abbr: string, index: MoveIndex): Franchise {
  const next = doMove(f, { ...m, to: abbr }, index);
  return { ...next, moves: { ...next.moves, [m.id]: { ...next.moves![m.id], to: abbr } } };
}

export const skipMove = (f: Franchise, id: string): Franchise => ({ ...f, moves: { ...f.moves, [id]: { s: 'skipped' } } });

/** Back to pending: the players the move took return to where they were, unless they moved again since. */
export function undoMove(f: Franchise, id: string, m?: Move): Franchise {
  const { [id]: mark, ...rest } = f.moves ?? {};
  const prev = mark?.prev ?? {};
  const at = abbrOf(f);
  const dest = new Map(m ? movedPlayers(m).map(([n, , to]) => [norm(n), mark?.to ?? to]) : []);
  return {
    ...f,
    moves: rest,
    players: f.players.map((p) => (p.id in prev && dest.get(norm(p.name)) === at(p) ? { ...p, team: prev[p.id] ?? undefined } : p)),
  };
}
