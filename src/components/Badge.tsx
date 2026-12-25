import { badgeLabel, badgeText, type NavBadge } from '../badges';

/** Red badge of the navigation: with the count, or empty when there is no number to give. */
export default function Badge({ badge }: { badge?: NavBadge }) {
  if (!badge) return null;
  return (
    <>
      <span className={`nbadge ${'dot' in badge ? 'dot' : ''}`} aria-hidden>{'dot' in badge ? '' : badgeText(badge.count)}</span>
      <span className="sr-only">, {badgeLabel(badge)}</span>
    </>
  );
}
