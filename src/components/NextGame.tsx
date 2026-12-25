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
 * One of your next games with the rival's logo. Used only when some rival in the list has a logo:
 * otherwise each app shows its own small labels. Same file in the baseball, hockey and basketball apps.
 */
export default function NextGame({ abbr, name, color, color2, logo, away, date }: NextGameProps) {
  return (
    <span className="nx" title={name}>
      <span className="nx-logo">
        {logo
          ? <img src={logo} alt="" draggable={false} />
          : <span className="nx-chip" style={{ background: color ?? '#555', boxShadow: `inset 0 -2px 0 ${color2 ?? 'transparent'}` }} aria-hidden>{abbr}</span>}
      </span>
      <b className="nx-abbr">{away && <i>@</i>}{abbr}</b>
      <span className="nx-date">{date}</span>
    </span>
  );
}
