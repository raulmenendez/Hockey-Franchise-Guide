import type { CSSProperties } from 'react';
import { inkOn, isHex } from './SeasonMonth';
import '../nextGames.css';

interface NextGameProps {
  abbr: string;
  /** Full team name, shown on hover */
  name?: string;
  color?: string;
  color2?: string;
  /** Logo the player imported; without it the team keeps its colour label */
  logo?: string;
  away?: boolean;
  date: string;
}

/**
 * One of your next games: a tile in the rival's colours with its logo, like the days of the week in the header. Used only
 * when some rival in the list has a logo: otherwise each app shows its own small labels. Same file in the baseball, hockey
 * and basketball apps.
 */
export default function NextGame({ abbr, name, color, color2, logo, away, date }: NextGameProps) {
  const c = isHex(color) ? color : '#334155';
  return (
    <span className="nx" title={name} style={{ '--c1': c, '--c2': isHex(color2) ? color2 : '#64748b', '--on': inkOn(c) } as CSSProperties}>
      <span className="nx-art">{logo ? <img src={logo} alt="" draggable={false} /> : <i aria-hidden>{abbr}</i>}</span>
      <b className="nx-abbr">{away && '@'}{abbr}</b>
      <span className="nx-date">{date}</span>
    </span>
  );
}
