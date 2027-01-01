import { ChevronDown, ChevronRight, Cross } from 'lucide-react';
import { useId, type CSSProperties, type ReactNode } from 'react';
import { gameColors } from './GameHeader';
import { inkOn, isHex } from './SeasonMonth';
import type { TableTeam } from './TableArt';

/**
 * The rosters in the colours of the teams: a row per team that unfolds its starting five, and the full roster of one
 * team under its band. Also the free agents, the draft and the stories: the first one in large and a row for each of the others. Nothing here knows about the sport: texts, numbers and actions come in through the props.
 */
export const paint = (team: TableTeam) => {
  const c = isHex(team.color) ? team.color : '#334155';
  const c2 = isHex(team.color2) ? team.color2 : '#64748b';
  return { '--c': c, '--c2': c2, '--on': inkOn(c), '--on2': inkOn(c2), '--len': Math.max(7, team.name.length) } as CSSProperties;
};

/** Colours of the main button: those of the team that acts. */
export const actStyle = (color?: string) => (isHex(color) ? ({ '--rt-act': color, '--rt-act-on': inkOn(color) } as CSSProperties) : undefined);

export const longestWord = (name: string) => Math.max(...name.split(' ').map((w) => w.length));

/** Heading of a group of teams, such as a division. */
export const RosterHead = ({ title, note }: { title: string; note?: string }) => (
  <div className="rt-h">
    <h2>{title}</h2>
    {note && <small>{note}</small>}
  </div>
);

/** Rows of teams, or the sheet of one of them. */
export const RosterBox = ({ children }: { children: ReactNode }) => <div className="rt">{children}</div>;

interface RowProps {
  team: TableTeam;
  /** Under the name: one text while folded, another one while open */
  line: string;
  openLine: string;
  /** Amber mark, such as how many players are missing */
  badge?: string;
  injured?: { n: number; label: string };
  /** Beside the name */
  mark?: ReactNode;
  /** Green mark, such as what your team gains */
  gain?: string;
  gainTitle?: string;
  /** Number in large, on the right */
  value?: ReactNode;
  valueTitle?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export function RosterRow({ team, line, openLine, badge, injured, mark, gain, gainTitle, value, valueTitle, open, onToggle, children }: RowProps) {
  const bodyId = useId();
  return (
    <div className={`rt-item ${open ? 'open' : ''}`} style={paint(team)}>
      <h3>
        <button type="button" className="rt-row" onClick={onToggle} aria-expanded={open} aria-controls={bodyId}>
          <span className="rt-slab">{team.logo ? <img src={team.logo} alt="" draggable={false} /> : team.abbr}</span>
          <span className="rt-name">
            <b>
              {team.name} {mark}
            </b>
            <small>{open ? openLine : line}</small>
          </span>
          {injured && injured.n > 0 && (
            <span className="rt-hurt" title={injured.label}>
              <Cross size={12} aria-label={injured.label} />
              {injured.n}
            </span>
          )}
          {gain && (
            <span className="rt-gain" title={gainTitle}>
              {gain}
            </span>
          )}
          {badge && <span className="rt-miss">{badge}</span>}
          {value != null && <strong title={valueTitle}>{value}</strong>}
          <ChevronDown size={17} aria-hidden="true" />
        </button>
      </h3>
      <div id={bodyId} className="rt-body" hidden={!open}>
        {open && children}
      </div>
    </div>
  );
}

export interface RosterLine {
  id: string;
  pos: string;
  name: string;
  /** Beside the name, such as who he starts for */
  note?: string;
  mark?: ReactNode;
  /** In grey before the number in large */
  extra?: string;
  value?: ReactNode;
  onClick?: () => void;
}

export const RosterList = ({ players, team }: { players: RosterLine[]; /** When they are not from the team of the row */ team?: TableTeam }) => (
  <ul className="rt-list" style={team && paint(team)}>
    {players.map((p) => (
      <li key={p.id}>
        <span className="rt-pos">{p.pos}</span>
        <b>
          {p.onClick ? (
            <button type="button" onClick={p.onClick}>
              {p.name}
            </button>
          ) : (
            p.name
          )}
          {p.note && <small> {p.note}</small>}
        </b>
        {p.mark}
        {p.extra && <em>{p.extra}</em>}
        {p.value != null && <strong>{p.value}</strong>}
      </li>
    ))}
  </ul>
);

export const RosterMore = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="rt-foot" onClick={onClick}>
    <span>{label}</span>
    <ChevronRight size={17} aria-hidden="true" />
  </button>
);

/** One team's sheet: its band, and under it whatever the app puts there. */
export const RosterSheet = ({ team, city, line, children }: { team: TableTeam; city: string; line: string; children?: ReactNode }) => (
  <article className="rt" style={paint(team)}>
    <div className="rt-band">
      {team.logo ? <img src={team.logo} alt="" draggable={false} /> : <i aria-hidden="true">{team.abbr}</i>}
      <h2>
        <small>{city}</small> <strong>{team.name}</strong>
      </h2>
      {/* Breaks between the facts, not inside one */}
      <p>{line.split(' · ').map((x) => x.replace(/ /g, '\u00a0')).join(' · ')}</p>
    </div>
    {children}
  </article>
);

interface HeroProps {
  /** Whose colours it wears; its logo goes on the right unless there is a number to show */
  team: TableTeam;
  /** Number in large on the right, in place of the logo */
  big?: ReactNode;
  kicker: string;
  name: ReactNode;
  /** To fit the longest word of the name on one line; without it, the name is a headline and goes smaller */
  longest?: number;
  line?: ReactNode;
  children?: ReactNode;
}

/** The one who matters most on the page, such as the first pick or the best free agent. */
export const RosterHero = ({ team, big, kicker, name, longest, line, children }: HeroProps) => (
  <article className="rt" style={{ ...paint(team), '--word': Math.max(6, longest ?? 0) } as CSSProperties}>
    <div className={`rt-band hero ${longest ? '' : 'news'}`}>
      {big != null ? <i>{big}</i> : team.logo ? <img src={team.logo} alt="" draggable={false} /> : <i aria-hidden="true">{team.abbr}</i>}
      <h2>
        <small>{kicker}</small> <strong>{name}</strong>
      </h2>
      {line && <p>{line}</p>}
    </div>
    {children && <div className="rt-body">{children}</div>}
  </article>
);

/** A pick of the draft: logo of the team, number and player. */
export const RosterPick = ({ team, title, num, name, sub, notes, action }: { team: TableTeam; title: string; num: number; name: ReactNode; sub: string; notes?: ReactNode; action?: ReactNode }) => (
  <li className="rt-pl pick" style={paint(team)}>
    <span className="rt-slab" title={title}>
      {team.logo ? <img src={team.logo} alt={title} draggable={false} /> : team.abbr}
    </span>
    <em>{num}</em>
    <span className="rt-name">
      <b>{name}</b>
      <small>{sub}</small>
      {notes && <small className="rt-notes-in">{notes}</small>}
    </span>
    {action}
  </li>
);

/** A headline about one or more teams; the whole row opens it. */
export const RosterNews = ({ team, title, href, lang, sub, meta, action }: { team: TableTeam; title: string; href: string; lang?: string; sub: string; meta: ReactNode; action?: ReactNode }) => (
  <li className="rt-pl news" style={paint(team)}>
    <span className="rt-slab">{team.logo ? <img src={team.logo} alt="" draggable={false} /> : team.abbr}</span>
    <span className="rt-name">
      <a href={href} target="_blank" rel="noopener noreferrer" lang={lang}>
        {title}
      </a>
      <small>{sub}</small>
      <small className="rt-meta">{meta}</small>
    </span>
    {action}
  </li>
);

/** Filter in a single line, with how many there are of each. */
export const RosterChips = ({ items, value, onPick }: { items: { id: string; label: string; n: number }[]; value: string; onPick: (id: string) => void }) => (
  <div className="rt-chips">
    {items.map((x) => (
      <button key={x.id} type="button" aria-pressed={x.id === value} disabled={x.n === 0} onClick={() => onPick(x.id)}>
        {x.label} <small>{x.n}</small>
      </button>
    ))}
  </div>
);

export const RosterSection = ({ children }: { children: ReactNode }) => <h3 className="rt-sec">{children}</h3>;

interface PlayerProps {
  /** Without it, the colours of the sheet it is in */
  team?: TableTeam;
  num: ReactNode;
  name: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  /** The name is a sentence, such as a headline */
  say?: boolean;
  /** The slab holds more than a number, such as a season */
  wide?: boolean;
  /** Length of the bar under the name, from 0 to 1 */
  bar?: number;
  /** In grey, such as the teams left out */
  dim?: boolean;
  /** Opens it from the whole row */
  onClick?: () => void;
  children?: ReactNode;
}

export const RosterPlayer = ({ team, num, name, sub, value, say, wide, bar, dim, onClick, children }: PlayerProps) => (
  <li className={['rt-pl', say && 'say', wide && 'wide', dim && 'dim', onClick && 'opens'].filter(Boolean).join(' ')} style={team && paint(team)}>
    <span className="rt-slab">{num}</span>
    <span className="rt-name">
      <b>
        {onClick ? (
          <button type="button" onClick={onClick}>
            {name}
          </button>
        ) : (
          name
        )}
      </b>
      {bar != null && <i className="rt-bar" aria-hidden="true" style={{ width: `${bar * 100}%` }} />}
      {sub && <small>{sub}</small>}
    </span>
    {value != null && <strong>{value}</strong>}
    {children}
  </li>
);

/** What goes on the slab of a team: its logo, or its letters without one. */
export const crestOf = (team: TableTeam) => (team.logo ? <img src={team.logo} alt="" draggable={false} /> : team.abbr);

export interface DuelSide {
  /** Without it, a grey half: still to be known */
  team?: TableTeam;
  /** Half in this colour instead of the one of the team */
  color?: string;
  over?: string;
  name: string;
  /** One line for each */
  sub?: string[];
  /** The name is a number, in large */
  big?: boolean;
  lost?: boolean;
  /** Makes the half a button, pressed when it won */
  onClick?: () => void;
  won?: boolean;
}

const NOBODY = '#5b6371';

/** Two teams, or the same one in two worlds, on both sides of a diagonal. */
export function RosterDuel({ a, b }: { a: DuelSide; b: DuelSide }) {
  const [left, right] = gameColors({ ...a.team, ...(a.color && { color: a.color }) }, { ...b.team, ...(b.color && { color: b.color }) });
  const half = (x: DuelSide, color: string) => {
    const c = x.team ? color : NOBODY;
    const props = { className: `rt-half ${x.lost ? 'lost' : ''}`, style: { '--c': c, '--on': inkOn(c), '--word': Math.max(6, longestWord(x.name)) } as CSSProperties };
    const inside = (
      <>
        {x.team && <span className="rt-crest">{crestOf(x.team)}</span>}
        <span className="rt-side">
          {x.over && <small>{x.over}</small>}
          <b className={x.big ? 'big' : ''}>{x.name}</b>
          {x.sub?.map((line) => <small key={line}>{line}</small>)}
        </span>
      </>
    );
    return x.onClick ? (
      <button type="button" aria-pressed={Boolean(x.won)} onClick={x.onClick} {...props}>
        {inside}
      </button>
    ) : (
      <div {...props}>{inside}</div>
    );
  };
  return (
    <div className="rt-duel">
      {half(a, left)}
      {half(b, right)}
    </div>
  );
}

/** A few numbers in a line, each with what it is under it. */
export const RosterNums = ({ items }: { items: [value: string, label: string][] }) => (
  <dl className="rt-nums">
    {items.map(([value, label]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

/** Bars to compare a few numbers; the first one in the colour of the team. */
export const RosterBars = ({ team, items }: { team: TableTeam; items: { label: string; n: number; text: string }[] }) => {
  const max = Math.max(1, ...items.map((x) => x.n));
  return (
    <dl className="rt-bars" style={paint(team)}>
      {items.map((x) => (
        <div key={x.label}>
          <dt>{x.label}</dt>
          <dd>
            <i className="rt-bar" aria-hidden="true" style={{ width: `${(x.n / max) * 100}%` }} />
            <b>{x.text}</b>
          </dd>
        </div>
      ))}
    </dl>
  );
};
