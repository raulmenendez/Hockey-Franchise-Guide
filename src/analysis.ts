import { isDefense, isMine, levelLabel, POSITIONS, type Player, type Position } from './types';
import { t } from './i18n';

/** First-team spots of each position: four forward lines, three pairs and two goalies. */
export const SLOTS: Record<Position, number> = { C: 4, LW: 4, RW: 4, LD: 3, RD: 3, G: 2 };

/** The ones that decide games: two lines, two pairs and the first goalie. What the advice compares. */
export const KEY_SLOTS: Record<Position, number> = { C: 2, LW: 2, RW: 2, LD: 2, RD: 2, G: 1 };
/** What an empty spot is worth: a player anybody can call up. */
export const REPLACEMENT = 72;

const isWing = (pos: Position) => pos === 'LW' || pos === 'RW';
/** A centre can play on a wing, a winger on the other one and a defenseman on the other side; a goalie only in goal. */
const canFill = (p: Player, pos: Position) =>
  (isWing(pos) && (isWing(p.primaryPosition) || p.primaryPosition === 'C')) || (isDefense(pos) && isDefense(p.primaryPosition));
/** His own position, or one of the secondary ones the game gives him. */
const isNatural = (p: Player, pos: Position) => p.primaryPosition === pos || p.secondaryPositions.includes(pos);
export const playsPosition = (p: Player, pos: Position) => isNatural(p, pos) || canFill(p, pos);
/** What he is worth at a position: a bit less out of his own (the app's own estimate). */
export const ovrAt = (p: Player, pos: Position) => p.overall - (p.primaryPosition === pos ? 0 : isNatural(p, pos) ? 1 : 3);

export interface PositionDepth {
  position: Position;
  players: Player[]; // sorted best first, first team then minors
  starters: Player[];
  starterAvg: number | null;
  flags: string[];
}

/** The rosters that come with the app have no contracts (nothing to pay, no years): that is unknown, not about to end. */
const hasContract = (p: Player) => p.contract.salary > 0 || p.contract.yearsLeft > 0;
const expires = (p: Player) => hasContract(p) && p.contract.yearsLeft <= 1;

/** Depth chart of your own team. Pass any roster to simulate moves (signings, trades). */
export const depthChart = (all: Player[]) => teamDepth(all.filter(isMine));

/** Depth chart of the players of one team, whichever it is. */
export function teamDepth(roster: Player[]): PositionDepth[] {
  const order: string[] = ['NHL', 'AHL', 'Prospecto'];
  const first = roster.filter((p) => p.level === 'NHL');
  // Everybody at his own position first; then the holes go to whoever is left over and can play there.
  const used = new Set<string>();
  const chosen = new Map<Position, Player[]>();
  for (const pos of POSITIONS) {
    const list = first.filter((p) => p.primaryPosition === pos).sort((a, b) => b.overall - a.overall).slice(0, SLOTS[pos]);
    list.forEach((p) => used.add(p.id));
    chosen.set(pos, list);
  }
  for (const pos of POSITIONS) {
    const list = chosen.get(pos)!;
    const spare = first.filter((p) => !used.has(p.id) && playsPosition(p, pos)).sort((a, b) => ovrAt(b, pos) - ovrAt(a, pos));
    while (list.length < SLOTS[pos] && spare.length) { const p = spare.shift()!; used.add(p.id); list.push(p); }
    list.sort((a, b) => ovrAt(b, pos) - ovrAt(a, pos));
  }
  const raw = POSITIONS.map((position) => {
    const starters = chosen.get(position)!;
    const rest = roster
      .filter((p) => !starters.includes(p) && isNatural(p, position))
      .sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level) || ovrAt(b, position) - ovrAt(a, position));
    const starterAvg = starters.length ? starters.reduce((s, p) => s + p.overall, 0) / starters.length : null;
    return { position, players: [...starters, ...rest], starters, starterAvg, flags: [] as string[] };
  });

  const avgs = raw.map((r) => r.starterAvg).filter((x): x is number => x !== null);
  const teamAvg = avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : 0;

  for (const r of raw) {
    const slots = SLOTS[r.position];
    if (r.starters.length < slots) { const n = slots - r.starters.length; r.flags.push(n === 1 ? t('Falta 1 en el primer equipo') : t('Faltan {n} en el primer equipo', { n })); };
    if (r.starterAvg !== null && r.starterAvg < teamAvg - 5) r.flags.push(t('Por debajo del nivel del equipo'));
    if (r.starters.slice(0, r.position === 'G' ? 1 : 2).some((p) => p.age >= 33)) r.flags.push(t('Titular veterano (33+)'));
    if (r.starters.some((p) => expires(p) && p.contract.status !== 'RFA'))
      r.flags.push(t('Contrato de titular acaba pronto'));
    const prospect = r.players.find((p) => p.level !== 'NHL' && p.primaryPosition === r.position);
    if (prospect?.overall && r.starterAvg !== null && prospect.overall >= r.starterAvg - 3)
      r.flags.push(t('{name} ({level}) está casi listo', { name: prospect.name, level: levelLabel(prospect.level) }));
  }
  return raw;
}

/** Numbers of the players of one team. */
export function teamSummary(roster: Player[]) {
  const first = roster.filter((p) => p.level === 'NHL');
  const rated = first.filter((p) => p.overall > 0);
  const payroll = first.reduce((s, p) => s + (p.contract.salary || 0), 0);
  const avgAge = first.length ? first.reduce((s, p) => s + p.age, 0) / first.length : 0;
  const avgOvr = rated.length ? rated.reduce((s, p) => s + p.overall, 0) / rated.length : 0;
  const expiring = first.filter(expires).length;
  return { firstCount: first.length, contracts: first.some(hasContract), payroll, avgAge, avgOvr, expiring };
}

/** How much each spot of a position weighs in the team: first lines play more, and nobody plays more than the goalie. */
const WEIGHTS: Record<Position, number[]> = {
  C: [1.5, 1.25, 0.9, 0.6], LW: [1.3, 1.1, 0.8, 0.5], RW: [1.3, 1.1, 0.8, 0.5], LD: [1.5, 1.2, 0.8], RD: [1.5, 1.2, 0.8], G: [4, 0.8],
};

/** Overall of the projected lines, weighted by ice time (the app's own weights): one number for "how good is the team now". */
export function teamStrength(depth: PositionDepth[]): number {
  let sum = 0, n = 0;
  for (const d of depth) WEIGHTS[d.position].forEach((w, i) => { sum += (d.starters[i] ? ovrAt(d.starters[i], d.position) : REPLACEMENT) * w; n += w; });
  return n ? sum / n : 0;
}

/* Lines ------------------------------------------------------------------------ */

/** A spot of the lines: position and line number («LW1», «RD3», «G2»). */
export type Slot = `${Position}${number}`;
export interface LineSpot { slot: Slot; position: Position; player?: Player; /** You put him there */ picked: boolean; /** The injured player whose spot he takes */ replaces?: Player }
export interface Line { kind: 'forward' | 'defense' | 'goalie'; n: number; spots: LineSpot[]; /** Average overall of the players who have one */ ovr: number | null }

const SHAPE: { kind: Line['kind']; positions: Position[]; lines: number }[] = [
  { kind: 'forward', positions: ['LW', 'C', 'RW'], lines: 4 },
  { kind: 'defense', positions: ['LD', 'RD'], lines: 3 },
  { kind: 'goalie', positions: ['G'], lines: 2 },
];

/**
 * Lines of a team: the ones you set (`picks`: slot → player id), and the best by overall in the spots you left.
 * The injured are out: whoever you chose instead takes their spot, or else the best one left.
 */
export function teamLines(roster: Player[], picks: Record<string, string> = {}): Line[] {
  if (!roster.some((p) => p.injured)) return arrange(roster, picks);
  const healthy = roster.filter((p) => !p.injured);
  const spots = { ...picks };
  const covers = new Map<string, Player>();
  for (const { slot, player } of arrange(roster, picks).flatMap((l) => l.spots)) {
    const sub = player?.injured?.sub;
    if (!sub || covers.has(sub) || !healthy.some((p) => p.id === sub)) continue;
    for (const s of Object.keys(spots)) if (spots[s] === sub) delete spots[s];
    spots[slot] = sub;
    covers.set(sub, player!);
  }
  return arrange(healthy, spots).map((l) => ({ ...l, spots: l.spots.map((x) => {
    const replaces = x.player && covers.get(x.player.id);
    return replaces ? { ...x, picked: false, replaces } : x;
  }) }));
}

function arrange(roster: Player[], picks: Record<string, string>): Line[] {
  const byId = new Map(roster.map((p) => [p.id, p]));
  const placed = new Set(Object.values(picks).filter((id) => byId.has(id)));
  const depth = new Map(teamDepth(roster.filter((p) => !placed.has(p.id))).map((d) => [d.position, [...d.starters]]));
  return SHAPE.flatMap(({ kind, positions, lines }) => Array.from({ length: lines }, (_, i): Line => {
    const spots = positions.map((position): LineSpot => {
      const slot: Slot = `${position}${i + 1}`;
      const mine = byId.get(picks[slot] ?? '');
      return { slot, position, player: mine ?? depth.get(position)?.shift(), picked: !!mine };
    });
    const rated = spots.map((x) => x.player?.overall ?? 0).filter((x) => x > 0);
    return { kind, n: i + 1, spots, ovr: rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : null };
  }));
}
