import { depthChart, teamStrength, teamSummary, KEY_SLOTS, ovrAt, playsPosition, REPLACEMENT, SLOTS, type PositionDepth } from './analysis';
import { isMine, type Franchise, type Player, type Position, type Strategy } from './types';
import { t } from './i18n';

const POT_BONUS: Record<string, number> = { A: 6, B: 3, C: 1, D: 0 };
/** Points a young player still has to gain, from his potential: a letter, or a number like his overall. */
function potBonus(p: Player): number {
  const n = Number(p.potential);
  if (n >= 30) return Math.min(8, Math.max(0, (n - p.overall) / 2.5));
  return POT_BONUS[(p.potential ?? '').charAt(0)] ?? 1;
}
/** Worth waiting for: A or B, or a number well above his overall. */
export const hasUpside = (p: Player) => !!p.potential && potBonus(p) >= 3;

/** OVR a player is worth looking ahead: young players with potential count higher, veterans lower. */
export function effectiveOvr(p: Player, strategy: Strategy = 'balanced'): number {
  const youth = p.age <= 25 ? (potBonus(p) * (26 - p.age)) / 4 : 0;
  const decline = p.age >= 31 ? (p.age - 30) * 1.5 : 0;
  const w = strategy === 'win' ? 0.5 : strategy === 'rebuild' ? 1.5 : 1;
  return p.overall + youth * w - decline * w;
}

/**
 * Rough salary (M$/year) for a player of this overall under the $104M cap of 2026-27: the app's own curve,
 * from the $0.85M minimum for depth players to about 10% of the cap at 88 and the 20% maximum near 94.
 */
export const fairSalary = (ovr: number) => Math.min(20.8, Math.max(0.85, ovr <= 76 ? 0.85 + (ovr - 72) * 0.4 : 2.45 + (ovr - 76) ** 1.75 * 0.105));

/**
 * Trade value in points. 90 OVR prime ≈ 97, 85 ≈ 58, 80 ≈ 29, 75 ≈ 10.
 * Cheap contracts add value, overpaid ones take it away (up to 3 years counted).
 */
export function playerValue(p: Player, strategy: Strategy = 'balanced'): number {
  const eff = effectiveOvr(p, strategy);
  const worth = Math.max(0, eff - 68) ** 2 / 5;
  const years = p.contract.status === 'Agente libre' ? 0 : Math.min(p.contract.yearsLeft, 3);
  const surplus = (fairSalary(p.overall) - p.contract.salary) * years * (strategy === 'rebuild' ? 0.5 : 0.3);
  return Math.max(0, worth + surplus);
}

export interface Fit {
  player: Player;
  position: Position | null;
  replaces: Player | null;
  gain: number; // OVR gained at that spot
  score: number;
  reasons: string[];
  /** Tone of each reason, same order: highlights pros and cons in the list */
  tones: ('pro' | 'con' | '')[];
  cost: number; // salary
  overBudget: boolean;
  value: number;
}

/** How much a player would improve your team, given current depth and strategy. */
export function evaluateFit(p: Player, f: Franchise, depth: PositionDepth[] = depthChart(f.players)): Fit {
  const strategy = f.strategy ?? 'balanced';
  let best: { position: Position; replaces: Player | null; gain: number } | null = null;
  for (const d of depth) {
    if (!playsPosition(p, d.position)) continue;
    const weakest = d.starters[KEY_SLOTS[d.position] - 1] ?? null;
    const gain = (p.overall - (weakest?.overall ?? REPLACEMENT)) - (p.overall - ovrAt(p, d.position));
    if (!best || gain > best.gain) best = { position: d.position, replaces: weakest, gain };
  }
  const payroll = teamSummary(f.players.filter(isMine)).payroll;
  const extra = p.contract.salary;
  const overBudget = !!f.budget && payroll + extra > f.budget;
  const value = playerValue(p, strategy);
  const gain = best?.gain ?? 0;

  const reasons: string[] = [];
  const tones: Fit['tones'] = [];
  const add = (r: string, tone: 'pro' | 'con' | '' = '') => { reasons.push(r); tones.push(tone); };
  if (best && gain > 0) {
    add(best.replaces ? t('Mejora a {name} en {pos} (+{n} OVR)', { name: best.replaces.name, pos: best.position, n: gain.toFixed(0) }) : t('Cubre un hueco en {pos}', { pos: best.position }), 'pro');
  } else if (best) {
    add(t('No entra en tus dos primeras líneas en {pos}: te da profundidad', { pos: best.position }), 'con');
  }
  if (p.age <= 25 && hasUpside(p)) add(t('Joven con potencial {p}', { p: p.potential! }));
  if (p.age >= 33) add(t('Veterano ({n} años): rendimiento a corto plazo', { n: p.age }));
  if (p.contract.salary > fairSalary(p.overall) * 1.3) add(t('Caro para su nivel'), 'con');
  else if (p.contract.salary < fairSalary(p.overall) * 0.6 && p.contract.salary > 0) add(t('Contrato barato para su nivel'));
  if (overBudget) add(t('Te pasa del presupuesto ({a} de {b} M$)', { a: (payroll + extra).toFixed(1), b: f.budget! }), 'con');

  // Strategy decides how much "now" (gain) vs "future" (value) matters
  const wNow = strategy === 'win' ? 1.6 : strategy === 'rebuild' ? 0.4 : 1;
  const wFuture = strategy === 'win' ? 0.05 : strategy === 'rebuild' ? 0.25 : 0.12;
  const score = Math.max(gain, -5) * wNow * 3 + value * wFuture * 3 - (overBudget ? 15 : 0);

  return { player: p, position: best?.position ?? null, replaces: best?.replaces ?? null, gain, score, reasons, tones, cost: p.contract.salary, overBudget, value };
}

export function rankCandidates(f: Franchise, candidates: Player[]): Fit[] {
  const depth = depthChart(f.players);
  return candidates.map((p) => evaluateFit(p, f, depth)).sort((a, b) => b.score - a.score);
}

export interface TradeResult {
  give: Player[];
  get: Player[];
  valueGive: number;
  valueGet: number;
  strengthBefore: number;
  strengthAfter: number;
  payrollBefore: number;
  payrollAfter: number;
  ageBefore: number;
  ageAfter: number;
  positionChanges: { position: Position; before: number | null; after: number | null }[];
  verdict: 'good' | 'fair' | 'bad';
  headline: string;
  reasons: string[];
}

/** Simulates the trade on your roster and judges it on value, team strength now, payroll and strategy. */
export function evaluateTrade(f: Franchise, give: Player[], get: Player[]): TradeResult {
  const strategy = f.strategy ?? 'balanced';
  const giveIds = new Set(give.map((p) => p.id));
  const getIds = new Set(get.map((p) => p.id));
  const before = f.players;
  const after = f.players
    .filter((p) => !giveIds.has(p.id))
    .map((p) => (getIds.has(p.id) ? { ...p, team: undefined, level: p.level } : p))
    .concat(get.filter((p) => !f.players.some((x) => x.id === p.id)).map((p) => ({ ...p, team: undefined })));

  const dB = depthChart(before), dA = depthChart(after);
  const sB = teamSummary(before.filter(isMine)), sA = teamSummary(after.filter(isMine));
  const strengthBefore = teamStrength(dB), strengthAfter = teamStrength(dA);
  const valueGive = give.reduce((s, p) => s + playerValue(p, strategy), 0);
  const valueGet = get.reduce((s, p) => s + playerValue(p, strategy), 0);

  const positionChanges = dB
    .map((d, i) => ({ position: d.position, before: d.starterAvg, after: dA[i].starterAvg }))
    .filter((c) => Math.abs((c.after ?? 0) - (c.before ?? 0)) >= 0.5);

  const dStrength = strengthAfter - strengthBefore;
  const dValue = valueGet - valueGive;
  const dPayroll = sA.payroll - sB.payroll;
  const reasons: string[] = [];

  reasons.push(`${t('Nivel del equipo ahora')}: ${strengthBefore.toFixed(1)} → ${strengthAfter.toFixed(1)} (${dStrength >= 0 ? '+' : ''}${dStrength.toFixed(1)})`);
  reasons.push(`${t('Valor de los jugadores: das {a} y recibes {b} puntos', { a: valueGive.toFixed(0), b: valueGet.toFixed(0) })} (${dValue >= 0 ? '+' : ''}${dValue.toFixed(0)})`);
  reasons.push(`${t('Nómina')}: ${sB.payroll.toFixed(1)} → ${sA.payroll.toFixed(1)} M$ (${dPayroll >= 0 ? '+' : ''}${dPayroll.toFixed(1)})${f.budget && sA.payroll > f.budget ? ` · ${t('te pasas del presupuesto de {n} M$', { n: f.budget })}` : ''}`);
  reasons.push(`${t('Edad media')}: ${sB.avgAge.toFixed(1)} → ${sA.avgAge.toFixed(1)}`);
  const newHoles = dA.filter((d, i) => d.starters.length < dB[i].starters.length && d.starters.length < SLOTS[d.position]);
  if (newHoles.length) reasons.push(t('Te deja huecos en {list}', { list: newHoles.map((d) => d.position).join(', ') }));

  // Each strategy weighs "now" vs "future" differently
  const wNow = strategy === 'win' ? 12 : strategy === 'rebuild' ? 3 : 7;
  const wValue = strategy === 'win' ? 0.4 : strategy === 'rebuild' ? 1 : 0.7;
  const overBudget = !!f.budget && sA.payroll > f.budget && dPayroll > 0;
  const score = dStrength * wNow + dValue * wValue - (overBudget ? 10 : 0) - newHoles.length * 10;
  const relative = score / Math.max(20, valueGive);

  const verdict: TradeResult['verdict'] = relative > 0.15 ? 'good' : relative < -0.15 ? 'bad' : 'fair';
  const headline =
    verdict === 'good' ? t(dStrength > 0 && dValue >= 0 ? 'Te conviene: mejoras ahora y en valor' : dStrength > 0 ? 'Te conviene para ganar ya' : 'Te conviene a futuro')
      : verdict === 'bad' ? t(dStrength < 0 && dValue < 0 ? 'No te conviene: pierdes nivel y valor' : dStrength < 0 ? 'No te conviene: empeora el equipo' : 'No te conviene: das más de lo que recibes')
        : t('Equilibrado: depende de lo que busques');
  return {
    give, get, valueGive, valueGet, strengthBefore, strengthAfter,
    payrollBefore: sB.payroll, payrollAfter: sA.payroll, ageBefore: sB.avgAge, ageAfter: sA.avgAge,
    positionChanges, verdict, headline, reasons,
  };
}

export const othersOf = (players: Player[]) => players.filter((p) => !isMine(p));
