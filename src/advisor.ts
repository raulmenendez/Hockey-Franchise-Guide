import { KEY_SLOTS, REPLACEMENT, ovrAt, playsPosition, teamDepth, teamStrength, type PositionDepth } from './analysis';
import { leagueStars } from './stars';
import { effectiveOvr, evaluateTrade, fairSalary, hasUpside, playerValue, type TradeResult } from './market';
import { myTeam, teamsOf, type LeagueTeam } from './league';
import { isUpToDate, knowsContract, teamsRead } from './season';
import { played as gamesPlayed, pointsPct } from './schedule';
import { toRecord } from './realLeague';
import { FREE_AGENT, POSITIONS, levelLabel, isFreeAgent, isMine, isRetired, type Franchise, type Player, type Position, type Strategy } from './types';
import { t } from './i18n';

/**
 * The signings advisor: which positions of your team to improve first, whom to go after (free agents
 * and trades), what to offer for each and whom to sell. It only uses the players of the save, so it
 * works the same in any season; from the second one on it trusts the rosters you have read.
 *
 * The other side of a trade follows how real teams think, not the logic of the game (EA does not
 * publish it): rebuilding teams want youth, contenders want help now, division rivals do not help
 * you, stars are untouchable, and centres, right-shot defensemen and goalies cost more.
 */

/** contending / rebuilding, from its W-L in your league, or its roster while there are few games */
export type Direction = 'contending' | 'middle' | 'rebuilding';

export interface FreeOption { kind: 'free'; player: Player; gain: number; stale: boolean; notes: string[] }
export interface TradeOption {
  kind: 'trade'; player: Player; gain: number; stale: boolean; notes: string[];
  team: LeagueTeam; direction: Direction; offer: Player[]; result: TradeResult;
}
export type Option = FreeOption | TradeOption;

export interface Need {
  position: Position;
  starters: Player[];
  /** Level of your starters there, and of the average team of your league */
  level: number;
  league: number;
  /** Your place among the 32 at that position */
  rank: number;
  of: number;
  /** Clearly below the league, or a hole: the rest are just where there is most to gain */
  urgent: boolean;
  reasons: string[];
  options: Option[];
}

export interface Sale { player: Player; reason: string; teams: LeagueTeam[] }
export interface Renewal { player: Player; keep: boolean; reason: string }

export interface Advice {
  needs: Need[];
  sales: Sale[];
  renewals: Renewal[];
  /** Teams of the best options whose roster has not been read this season, to photograph them first */
  toRead: LeagueTeam[];
  /** Rival rosters read this season */
  read: number;
  mineRead: boolean;
  freeRead: boolean;
  contracts: boolean;
  potentials: boolean;
}

const UNTOUCHABLE = 91;
const MAX_NEEDS = 5;
/** How much each position moves the team: the goalie most, then the centres. */
const WEIGHT: Record<Position, number> = { G: 1.4, C: 1.15, LD: 1.05, RD: 1.05, LW: 1, RW: 1 };
/** Positions other teams charge more for */
const SCARCE: Position[] = ['C', 'RD', 'G'];

/** Only the first two lines and pairs and the first goalie are worth a trade. */
const slotsOf = (pos: Position) => KEY_SLOTS[pos];
const levelOf = (d: PositionDepth) => {
  const n = slotsOf(d.position);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += d.starters[i]?.overall ?? REPLACEMENT;
  return sum / n;
};
/** Who a newcomer would take the place of */
const lastStarter = (d: PositionDepth) => d.starters[slotsOf(d.position) - 1];
const gainAt = (p: Player, d: PositionDepth) => ovrAt(p, d.position) - (lastStarter(d)?.overall ?? REPLACEMENT);
const suits = (p: Player, pos: Position) => playsPosition(p, pos);

interface TeamView { team: LeagueTeam; players: Player[]; depth: Map<Position, PositionDepth>; level: Map<Position, number>; direction: Direction; stale: boolean; untouchable: Set<string> }

/** Rated players by team name ('' for yours), as they are now. In a team read this season, whoever was not in the photos has left. */
function rosters(f: Franchise, read: Set<string>) {
  const by = new Map<string, Player[]>();
  for (const p of f.players) {
    if (isRetired(p) || isFreeAgent(p) || p.overall <= 0) continue;
    if (p.team && read.has(p.team) && !isUpToDate(f, p)) continue;
    const k = p.team ?? '';
    const l = by.get(k);
    if (l) l.push(p); else by.set(k, [p]);
  }
  return by;
}

/** Average overall of the lines of each team, weighted by ice time, by abbreviation. Teams with too few players to tell are left out. */
export function teamOvrs(f: Franchise): Record<string, number> {
  const me = myTeam(f);
  const by = rosters(f, teamsRead(f));
  const out: Record<string, number> = {};
  for (const team of teamsOf(f)) {
    const first = (by.get(team.id === me?.id ? '' : team.name) ?? []).filter((p) => p.level === 'NHL');
    if (first.length >= 18) out[team.abbr] = teamStrength(teamDepth(first));
  }
  return out;
}

function teamViews(f: Franchise, read: Set<string>): TeamView[] {
  const me = myTeam(f);
  const by = rosters(f, read);
  const faces = new Map(leagueStars(f).map((s) => [s.team.id, new Set(s.franchise.map((p) => p.id))]));
  const views = teamsOf(f).map((team) => {
    const key = team.id === me?.id ? '' : team.name;
    const players = by.get(key) ?? [];
    const depth = new Map(teamDepth(players).map((d) => [d.position, d]));
    const level = new Map([...depth].map(([pos, d]) => [pos, levelOf(d)]));
    return { team, players, depth, level, direction: 'middle' as Direction, stale: !read.has(key), untouchable: faces.get(team.id) ?? new Set<string>() };
  }).filter((v) => v.players.length >= 10 || v.team.id === me?.id);
  // By record once there are games to judge it; before, by what the roster is worth.
  const rows = f.saveStandings?.rows ?? {};
  const played = views.every((v) => { const r = rows[v.team.abbr]; return r && gamesPlayed(toRecord(r)) >= 20; });
  const strength = (v: TeamView) => {
    if (played) return pointsPct(toRecord(rows[v.team.abbr]));
    let s = 0;
    for (const [pos, x] of v.level) s += x * slotsOf(pos) * WEIGHT[pos];
    return s;
  };
  const order = views.map((v) => ({ v, s: strength(v) })).sort((a, b) => b.s - a.s);
  const third = Math.floor(order.length / 3);
  order.forEach(({ v }, i) => { v.direction = third && i < third ? 'contending' : third && i >= order.length - third ? 'rebuilding' : 'middle'; });
  return views;
}

const SELLER: Record<Direction, Strategy> = { contending: 'win', middle: 'balanced', rebuilding: 'rebuild' };

/** What another team sees in a player of yours: veterans fade for everybody, and depth in the farm team impresses nobody. */
function valueFor(p: Player, eye: Strategy): number {
  const v = Math.min(playerValue(p, eye), playerValue(p, 'balanced') * 1.15);
  return (p.level !== 'NHL' && p.age >= 25 ? v * 0.7 : v) * (p.age >= 35 ? 0.5 : 1);
}
/** Would he play in one of its first two lines or pairs? */
const startsAt = (p: Player, d: PositionDepth | undefined) => !!d && gainAt(p, d) > 0;

/** Something of yours to offer: what your team loses without him. */
interface Asset { p: Player; loss: number }

/** Youngsters to build on are not offered: how young depends on how much you are willing to wait. */
const FUTURE: Record<Strategy, number> = { win: 0, balanced: 21, rebuild: 23 };

function assets(mine: TeamView, strategy: Strategy): Asset[] {
  const out: Asset[] = [];
  for (const p of mine.players) {
    if (mine.untouchable.has(p.id)) continue;
    if (strategy !== 'win' && p.age > 0 && ((p.age <= FUTURE[strategy] && p.overall >= 74) || (p.age <= 24 && hasUpside(p)))) continue;
    let loss = 0;
    for (const d of mine.depth.values()) {
      if (!d.starters.slice(0, slotsOf(d.position)).includes(p)) continue;
      const next = d.players.find((x) => !d.starters.slice(0, slotsOf(d.position)).includes(x) && x.primaryPosition === d.position);
      loss = Math.max(loss, Math.max(0, p.overall - Math.max(REPLACEMENT, next?.overall ?? 0)) * WEIGHT[d.position]);
    }
    out.push({ p, loss });
  }
  return out;
}

/**
 * What to offer for a player: up to 3 of yours worth about what his team asks, preferring those your
 * team misses least. Several small pieces are not worth a big one, so each extra player counts less.
 */
function buildOffer(target: Player, seller: TeamView, pool: Asset[], strategy: Strategy, replaced: Player | undefined, maxLoss: number, rival: boolean): Player[] | null {
  const eye = SELLER[seller.direction];
  const price = playerValue(target, eye) * (SCARCE.includes(target.primaryPosition) ? 1.1 : 1) * (target.overall >= 88 ? 1.15 : 1) * (rival ? 1.15 : 1);
  if (price < 4) return null;
  const cands = pool
    .map(({ p, loss }) => {
      // He is worth more to a team he would start for.
      const wanted = startsAt(p, seller.depth.get(p.primaryPosition));
      return { p, loss: p === replaced ? 0 : loss, theirs: valueFor(p, eye) * (wanted ? 1.15 : 0.9), mine: playerValue(p, strategy) };
    })
    .filter((c) => c.loss <= maxLoss && c.theirs >= Math.max(3, price * 0.12) && c.theirs <= price * 1.3)
    .sort((a, b) => a.loss - b.loss || b.theirs - a.theirs)
    .slice(0, 18);
  let best: { offer: Player[]; cost: number } | null = null;
  const consider = (list: typeof cands) => {
    const v = list.map((c) => c.theirs).sort((a, b) => b - a);
    const total = v.reduce((s, x, i) => s + x * [1, 0.85, 0.7][i], 0);
    if (total < price || total > price * 1.3 || v[0] < price * (price >= 60 ? 0.55 : 0.4)) return;
    const cost = list.reduce((s, c) => s + c.loss * 5 + c.mine, 0) + (list.length - 1) * 3;
    if (!best || cost < best.cost) best = { offer: list.map((c) => c.p), cost };
  };
  for (let i = 0; i < cands.length; i++) {
    consider([cands[i]]);
    for (let j = i + 1; j < cands.length; j++) {
      consider([cands[i], cands[j]]);
      for (let k = j + 1; k < cands.length; k++) consider([cands[i], cands[j], cands[k]]);
    }
  }
  return (best as { offer: Player[] } | null)?.offer ?? null;
}

/** Fair salary looking ahead */
const worthOf = (p: Player) => Math.max(1, fairSalary(effectiveOvr(p, 'balanced')));

const NOW: Record<Strategy, number> = { win: 1.4, balanced: 1, rebuild: 0.6 };

export function advise(f: Franchise): Advice {
  const strategy = f.strategy ?? 'balanced';
  const me = myTeam(f);
  const read = teamsRead(f);
  const views = teamViews(f, read);
  const mine = views.find((v) => v.team.id === me?.id);
  const rivals = views.filter((v) => v !== mine);
  const own = f.players.filter(isMine);
  const base = {
    read: rivals.filter((v) => !v.stale).length,
    mineRead: read.has(''),
    freeRead: read.has(FREE_AGENT),
    contracts: own.some(knowsContract),
    potentials: own.some((p) => !!p.potential),
  };
  if (!mine || !mine.players.length) return { needs: [], sales: [], renewals: [], toRead: [], ...base };

  const free = f.players.filter((p) => isFreeAgent(p) && p.overall > 0 && (!read.has(FREE_AGENT) || isUpToDate(f, p)));
  const pool = assets(mine, strategy);
  const payroll = own.filter((p) => p.level === 'NHL').reduce((s, p) => s + p.contract.salary, 0);

  const ranked = [...mine.depth.values()].map((d) => {
    const level = mine.level.get(d.position)!;
    const others = rivals.map((v) => v.level.get(d.position)!);
    const league = others.length ? others.reduce((a, b) => a + b, 0) / others.length : level;
    const starters = d.starters.slice(0, slotsOf(d.position));
    const holes = slotsOf(d.position) - starters.length;
    const old = starters.filter((p) => p.age >= 33);
    const ending = starters.filter((p) => knowsContract(p) && p.contract.yearsLeft <= 1);
    const prospect = d.players.find((p) => p.level !== 'NHL' && p.primaryPosition === d.position && p.overall >= level - 2);
    const reasons: string[] = [];
    if (holes > 0) reasons.push(holes === 1 ? t('Falta 1 en tus dos primeras líneas') : t('Faltan {n} en tus dos primeras líneas', { n: holes }));
    if (old.length) reasons.push(t('{names}: 33 años o más, irá a menos', { names: old.slice(0, 2).map((p) => p.name).join(', ') }));
    if (ending.length) reasons.push(t('Acaba contrato: {names}', { names: ending.slice(0, 2).map((p) => p.name).join(', ') }));
    if (prospect) reasons.push(t('{name} ({level}) está casi listo', { name: prospect.name, level: levelLabel(prospect.level) }));
    const future = (old.length ? 2 : 0) + (ending.length ? 1.5 : 0);
    const score = (league - level + holes * 3 + future * (strategy === 'win' ? 0.4 : strategy === 'rebuild' ? 1.4 : 1) - (prospect ? 2 : 0)) * WEIGHT[d.position];
    return { d, level, league, starters, holes, reasons, score, rank: 1 + others.filter((x) => x > level).length };
  }).sort((a, b) => b.score - a.score);

  const needs: Need[] = [];
  /** Already proposed for a position you need more */
  const taken = new Set<string>();
  for (const n of ranked) {
    if (needs.length >= MAX_NEEDS) break;
    const urgent = n.holes > 0 || n.league - n.level >= 1.5;
    const options = optionsFor(n.d);
    // Where you are fine, only show it if somebody makes you better.
    if (!urgent && !options.length) continue;
    for (const o of options) taken.add(o.player.id);
    needs.push({ position: n.d.position, starters: n.starters, level: n.level, league: n.league, rank: n.rank, of: rivals.length + 1, urgent, reasons: n.reasons, options });
  }

  function optionsFor(d: PositionDepth): Option[] {
    const min = strategy === 'rebuild' ? 1 : 2;
    const worth = (p: Player) => gainAt(p, d) * NOW[strategy] + (effectiveOvr(p, strategy) - p.overall) * 0.8;
    const signing = free
      .filter((p) => !taken.has(p.id) && suits(p, d.position) && gainAt(p, d) >= 1 && !(f.budget && payroll + p.contract.salary > f.budget))
      .sort((a, b) => worth(b) - worth(a))
      .slice(0, 1)
      .map((p): FreeOption => ({ kind: 'free', player: p, gain: gainAt(p, d), stale: !isUpToDate(f, p), notes: notesOn(p, true) }));

    const targets = rivals.flatMap((v) => v.players
      .filter((p) => p.level === 'NHL' && !taken.has(p.id) && suits(p, d.position) && gainAt(p, d) >= min && p.overall < UNTOUCHABLE && !v.untouchable.has(p.id))
      .map((p) => {
        const spot = v.depth.get(p.primaryPosition);
        const spare = spot?.players.find((x) => x !== p && x.primaryPosition === p.primaryPosition && x.level === 'NHL' && !spot.starters.slice(0, slotsOf(spot.position)).includes(x));
        // Players a team can do without come cheaper in any negotiation: second in line, or it is not trying to win now.
        const bench = !!spot && !spot.starters.slice(0, slotsOf(spot.position)).includes(p);
        const easy = bench || (!!spare && p.overall - spare.overall <= 5) || (v.direction === 'rebuilding' && p.age >= 28);
        const rival = v.team.league === me!.league && v.team.division === me!.division;
        const score = worth(p) - playerValue(p) * 0.06 + (easy ? 3 : 0) - (v.direction === 'contending' ? 1.5 : 0) - (rival ? 2.5 : 0) - (v.stale ? 2 : 0);
        return { v, p, bench, rival, score };
      }))
      // A team that rebuilds does so around its young starters.
      .filter(({ v, p, bench }) => bench || v.direction !== 'rebuilding' || p.age > 25)
      .sort((a, b) => b.score - a.score)
      .slice(0, 24);

    const trades: TradeOption[] = [];
    for (const { v, p, bench, rival } of targets) {
      if (trades.length >= 2) break;
      if (trades.some((x) => x.team.id === v.team.id)) continue;
      const offer = buildOffer(p, v, pool, strategy, lastStarter(d), gainAt(p, d) * 0.6, rival);
      if (!offer) continue;
      const result = evaluateTrade(f, offer, [p]);
      if (result.verdict === 'bad' || result.valueGive > result.valueGet * 1.3 + 3 || (strategy !== 'rebuild' && result.strengthAfter < result.strengthBefore)) continue;
      const notes: string[] = [];
      if (v.direction === 'rebuilding') notes.push(t('Están reconstruyendo: les interesan los jóvenes'));
      else if (v.direction === 'contending') notes.push(t('Compiten por ganar ya: piden ayuda inmediata'));
      if (bench) notes.push(t('Allí no juega en las dos primeras líneas'));
      const fills = offer.find((x) => startsAt(x, v.depth.get(x.primaryPosition)));
      if (fills) notes.push(t('{name} entraría allí en las dos primeras líneas ({pos})', { name: fills.name, pos: fills.primaryPosition }));
      if (rival) notes.push(t('Rival de tu división: te pedirán más'));
      trades.push({ kind: 'trade', player: p, gain: gainAt(p, d), stale: v.stale, notes: [...notesOn(p, false), ...notes], team: v.team, direction: v.direction, offer, result });
    }
    return [...signing, ...trades];
  }

  function notesOn(p: Player, signing: boolean): string[] {
    const out: string[] = [];
    if (p.age && p.age <= 25 && hasUpside(p)) out.push(t('Joven con potencial {p}', { p: p.potential! }));
    if (p.age >= 33) out.push(t('Veterano ({n} años): rendimiento a corto plazo', { n: p.age }));
    if (signing) out.push(p.contract.salary ? t('Pide {n} M$ al año', { n: p.contract.salary.toFixed(1) }) : t('No pagues más de {n} M$ al año', { n: worthOf(p).toFixed(0) }));
    return out;
  }

  // Sell before it is too late: value today that your team will not use or that is about to drop.
  const replaceable = (a: Asset) => a.loss <= (strategy === 'rebuild' ? 9 : 4);
  const sales = pool
    .map((a) => {
      const { p } = a;
      const value = playerValue(p, 'win');
      const spot = mine.depth.get(p.primaryPosition);
      const blocked = !!spot && spot.starters.length >= slotsOf(spot.position) && !spot.starters.slice(0, slotsOf(spot.position)).includes(p);
      const reason = value < 12 ? ''
        : knowsContract(p) && p.contract.yearsLeft <= 1 && (strategy !== 'win' || blocked) && replaceable(a) ? t('Acaba contrato: si no lo vas a renovar, saca algo por él antes del cierre de traspasos.')
          : p.age >= 31 && strategy !== 'win' && replaceable(a) ? t('A los {n} años su valor solo puede bajar y tienes recambio.', { n: p.age })
            : blocked && p.level === 'NHL' ? t('Es bueno para jugar tan abajo: vale más en otro equipo.')
              : blocked && p.overall >= 76 && p.age >= 22 ? t('Está listo y no tiene sitio en tu primer equipo.') : '';
      const teams = !reason ? [] : rivals
        .filter((v) => { const d = v.depth.get(p.primaryPosition); return !!d && gainAt(p, d) > 0 && !(p.age >= 31 && v.direction === 'rebuilding'); })
        .sort((x, y) => gainAt(p, y.depth.get(p.primaryPosition)!) - gainAt(p, x.depth.get(p.primaryPosition)!))
        .slice(0, 3).map((v) => v.team);
      return { player: p, reason, teams, value };
    })
    .filter((s) => s.reason && s.teams.length)
    .sort((a, b) => b.value - a.value)
    .slice(0, 4)
    .map(({ player, reason, teams }): Sale => ({ player, reason, teams }));

  const renewals = own
    .filter((p) => knowsContract(p) && p.contract.yearsLeft <= 1 && p.level === 'NHL')
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 8)
    .map((p): Renewal => {
      const a = pool.find((x) => x.p.id === p.id);
      const starts = !a || a.loss >= 2;
      const max = worthOf(p).toFixed(0);
      if (p.age >= 34) return { player: p, keep: false, reason: t('Con {n} años, como mucho 1 año más.', { n: p.age }) };
      if (!starts) return { player: p, keep: false, reason: t('Tienes recambio: déjalo ir o traspásalo.') };
      return { player: p, keep: true, reason: t('Renuévalo por hasta {n} M$ al año{y}.', { n: max, y: p.age >= 31 ? t(' y no más de 2 años') : '' }) };
    });

  const toRead = [...new Map(needs.flatMap((n) => n.options).filter((o): o is TradeOption => o.kind === 'trade' && o.stale).map((o) => [o.team.id, o.team])).values()].slice(0, 5);
  return { needs, sales, renewals, toRead, ...base };
}

/** For the draft: the positions with the least young talent in your organisation, worst first. */
export function thinPositions(f: Franchise): { position: Position; best?: Player }[] {
  const young = f.players.filter((p) => isMine(p) && p.age > 0 && p.age <= 25);
  return POSITIONS.map((position) => ({ position, best: young.filter((p) => p.primaryPosition === position).sort((a, b) => effectiveOvr(b, 'rebuild') - effectiveOvr(a, 'rebuild'))[0] }))
    .sort((a, b) => (a.best ? effectiveOvr(a.best, 'rebuild') : 0) - (b.best ? effectiveOvr(b.best, 'rebuild') : 0));
}
