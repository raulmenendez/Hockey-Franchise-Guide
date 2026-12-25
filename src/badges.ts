import type { Tab } from './components/Header';
import { myTeam } from './league';
import { isKeyMove, type Move, type MoveIndex } from './moves';
import type { Franchise } from './types';
import { t } from './i18n';

/** A nav badge, as in the basketball app: a count of things to do or see, or just a dot. */
export type NavBadge = { count: number; label?: string } | { dot: true; label?: string };
export type NavBadges = Partial<Record<Tab, NavBadge>>;

export interface PendingMoves {
  /** Both lists together, oldest first */
  all: Move[];
  trades: number;
  signings: number;
  retirements: number;
}

/** Real moves already due by the day of your save that you have neither done nor skipped (the important ones and your team's). */
export function pendingMoves(f: Franchise, moves: Move[], index: MoveIndex, day: string): PendingMoves {
  const me = myTeam(f)?.abbr;
  const all = moves.filter((m) => m.d <= day && isKeyMove(m, index, me) && index.status(m) === 'pending')
    .sort((a, b) => a.d.localeCompare(b.d));
  const trades = all.filter((m) => m.k === 't').length;
  const retirements = all.filter((m) => m.k === 'x').length;
  return { all, trades, signings: all.length - trades - retirements, retirements };
}

/** What each section has to say. Free agents and the photo reader are tools, not to-do lists: they never get a badge. */
export function navBadges(f: Franchise, pending: PendingMoves, starsMoved: boolean, news: { rumors: number; results: number }): NavBadges {
  const out: NavBadges = {};
  const total = pending.all.length;
  if (pending.trades) out.trades = { count: pending.trades };
  else if (news.rumors) out.trades = { dot: true, label: 'Rumores nuevos' };
  if (pending.signings) out.signings = { count: pending.signings };
  if (pending.retirements) out.retirements = { count: pending.retirements };
  if (total) out.agenda = f.currentDate ? { count: total } : { dot: true, label: 'Marca por qué día vas' };
  if (starsMoved) out.roster = { dot: true, label: 'Hay estrellas que ya han cambiado de equipo' };
  if (news.results) out.standings = { count: news.results, label: news.results === 1 ? '1 resultado real nuevo' : '{n} resultados reales nuevos' };
  return out;
}

export const badgeText = (n: number) => (n > 99 ? '99+' : String(n));

/** Spoken text, e.g. "6 pendientes". */
export function badgeLabel(b: NavBadge): string {
  if ('dot' in b) return t(b.label ?? 'Hay novedades');
  if (b.label) return t(b.label, { n: b.count });
  return b.count === 1 ? t('1 pendiente') : t('{n} pendientes', { n: b.count });
}
