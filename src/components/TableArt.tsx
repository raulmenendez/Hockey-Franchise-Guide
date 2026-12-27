import type { CSSProperties, ReactNode } from 'react';
import { inkOn, isHex } from './SeasonMonth';
import '../tableArt.css';

/**
 * The standings and the power rankings in the colours of the teams: place and logo on a slab cut on the diagonal, your
 * team's row all in its colour, and the playoff cut between the rows. This file and tableArt.css are the same in the
 * Baseball, Hockey and Basketball apps: change them in the three. What differs by sport comes in through the props.
 */
export interface TableTeam { id: string; abbr: string; name: string; logo?: string; color?: string; color2?: string }

export interface TableCol {
  head: string;
  /** What the heading means */
  title?: string;
  /** Only with room for it (a phone has it under the name, or not at all) */
  wide?: boolean;
  /** Gives way on the narrowest phones */
  roomy?: boolean;
}

export interface TableRow {
  team: TableTeam;
  place: number;
  /** One per column; the last one is the number that settles the order, in large. */
  cells: ReactNode[];
  /** Under the name on phones, where its column does not fit */
  sub?: string;
  /** Its place in the playoffs, for screen readers */
  spot?: string;
  /** Mark beside the name, such as «WC» */
  tag?: string;
  /** Out of the playoffs as things stand */
  out?: boolean;
  /** More beside the name */
  extra?: ReactNode;
  /** Line drawn below this row */
  cut?: string;
}

interface Props {
  title?: string;
  /** Heading of the names */
  teamHead: string;
  cols: TableCol[];
  rows: TableRow[];
  /** Your team. */
  me?: string | null;
  onOpen?: (id: string) => void;
  openLabel?: string;
  /** Under the last row, inside the frame */
  foot?: ReactNode;
}

const paint = (team: TableTeam): CSSProperties => {
  const c = isHex(team.color) ? team.color : '#334155';
  return { '--c1': c, '--c2': isHex(team.color2) ? team.color2 : '#64748b', '--on': inkOn(c) } as CSSProperties;
};
const hides = (c: TableCol) => `${c.wide ? 'stb-wide' : ''} ${c.roomy ? 'stb-roomy' : ''}`;

/** Compared with real life: green with a plus, red with a minus, «=» when level. */
export function TableDiff({ d }: { d: number }) {
  return <span className={`stb-diff ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '='}</span>;
}

export default function TableArt({ title, teamHead, cols, rows, me, onOpen, openLabel, foot }: Props) {
  return (
    <section className="stb">
      {title && <h2>{title}</h2>}
      <table>
        <thead>
          <tr>
            <th className="stb-spot">#</th>
            <th className="stb-team">{teamHead}</th>
            {cols.map((c, i) => <th key={i} className={`${hides(c)} ${i === cols.length - 1 ? 'stb-main' : ''}`} title={c.title}>{c.head}</th>)}
          </tr>
        </thead>
        {rows.map((r) => (
          <tbody key={r.team.id}>
            <tr className={`${r.team.id === me ? 'me' : ''} ${r.out ? 'out' : ''} ${onOpen ? 'open' : ''}`} style={paint(r.team)} onClick={onOpen && (() => onOpen(r.team.id))} title={openLabel}>
              <td className="stb-spot">
                <span className="stb-slab">
                  <b>{r.place}</b>
                  {r.team.logo ? <img src={r.team.logo} alt="" draggable={false} /> : <i aria-hidden>{r.team.abbr}</i>}
                </span>
                {r.spot && <span className="sr-only"> · {r.spot}</span>}
              </td>
              <td className="stb-team">
                <span className="stb-name">
                  {onOpen ? <button type="button">{r.team.name}</button> : <span>{r.team.name}</span>}
                  {r.tag && <em title={r.spot} aria-hidden>{r.tag}</em>}
                  {r.extra}
                </span>
                {r.sub && <small>{r.sub}</small>}
              </td>
              {r.cells.map((c, i) => <td key={i} className={`${hides(cols[i])} ${i === cols.length - 1 ? 'stb-main' : ''}`}>{i === cols.length - 1 ? <b>{c}</b> : c}</td>)}
            </tr>
            {r.cut && <tr className="stb-cut"><td colSpan={cols.length + 2}><div><b>{r.cut}</b></div></td></tr>}
          </tbody>
        ))}
      </table>
      {foot}
    </section>
  );
}
