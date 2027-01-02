import { ArrowRight, Check, ChevronUp, MoreHorizontal, RotateCcw } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { gameColors } from './GameHeader';
import { inkOn, isHex } from './SeasonMonth';
import type { TableTeam } from './TableArt';

/**
 * A move (trade, signing or retirement) in the colours of its teams, cut on the diagonal like the header of a game.
 * What differs by sport, and every text, comes in through the props.
 */
export interface MoveSide {
  /** Without it, a grey half: a free agent, or a player from overseas */
  team?: TableTeam;
  /** Small line over the name */
  over: string;
  /** In large: the player a team gets, or the team itself */
  name: string;
  /** What else the team gets */
  rest?: string;
}

export interface MoveArtProps {
  /** One per team */
  sides: MoveSide[];
  /** The player goes from the first side to the second one. */
  arrow?: boolean;
  date: string;
  /** Its day has gone by in your save */
  late?: boolean;
  /** Beside the date */
  what: ReactNode;
  /** How big it was; 2 stands out */
  tag?: { text: string; level: 0 | 1 | 2 };
  /** Under the colours; a trade does not need it, except for screen readers. */
  title: ReactNode;
  titleHidden?: boolean;
  subtitle?: string;
  info?: ReactNode;
  /** Opens the move in its section */
  onOpen?: () => void;
  /** Under ⋯ */
  more?: ReactNode;
  status: 'pending' | 'executed' | 'skipped';
  /** Without them there are no buttons: it is still to come. */
  onDone?: () => void;
  onSkip?: () => void;
  onRestore?: () => void;
  labels: { done: string; doneShort: string; skip: string; skipped: string; restore: string; showMore: string; hideMore: string };
}

const NOBODY = { color: '#5b6371', color2: '#8a8f9c' };
/** Three in a row fit with the logo on top; from four on, two to a row. */
const rowsOf = (sides: MoveSide[]) => (sides.length <= 3 ? [sides] : Array.from({ length: Math.ceil(sides.length / 2) }, (_, i) => sides.slice(i * 2, i * 2 + 2)));
const longestWord = (s: string) => Math.max(...s.split(/[\s-]+/).map((w) => w.length));

const Logo = ({ team }: { team: TableTeam }) => (team.logo ? <img src={team.logo} alt="" draggable={false} /> : <i className="mv-x" aria-hidden>{team.abbr}</i>);

/** The two colours of each side. Two neighbours in nearly the same colour: the second one takes its other colour. */
export function sideColors(sides: MoveSide[]) {
  const paint = sides.map((s) => (isHex(s.team?.color) ? { color: s.team!.color, color2: s.team!.color2 } : NOBODY));
  const colors: string[] = [];
  paint.forEach((c, i) => colors.push(i ? gameColors({ color: colors[i - 1] }, c)[1] : c.color!));
  return colors.map((color, i) => ({ color, color2: paint[i].color2 ?? NOBODY.color2 }));
}

function Row({ sides, arrow }: { sides: MoveSide[]; arrow?: boolean }) {
  const colors = sideColors(sides);
  return (
    <div className={`mv-art n${sides.length}`}>
      {sides.map((s, i) => (
        <div key={i} className="mv-half" style={{ '--c': colors[i].color, '--c2': colors[i].color2, '--on': inkOn(colors[i].color), '--len': longestWord(s.name) } as CSSProperties}>
          {s.team && <Logo team={s.team} />}
          <span>
            <small>{s.over}</small>
            <b>{s.name}</b>
          </span>
        </div>
      ))}
      {arrow && <span className="mv-to" aria-hidden><ArrowRight size={17} strokeWidth={3} /></span>}
    </div>
  );
}

export default function MoveArt({ sides, arrow, date, late, what, tag, title, titleHidden, subtitle, info, onOpen, more, status, onDone, onSkip, onRestore, labels }: MoveArtProps) {
  const [open, setOpen] = useState(false);
  const decided = status !== 'pending';
  const extras = sides.filter((s) => s.rest);
  const buttons = decided ? onRestore : onDone;
  return (
    <article className={`mv ${status} ${onOpen ? 'opens' : ''}`}>
      <div className="mv-top">
        <b className={late ? 'late' : ''}>{date}</b>
        <span className="mv-what">{what}</span>
        {decided && <span className="mv-st">{status === 'executed' && <Check size={14} aria-hidden />}{status === 'executed' ? labels.doneShort : labels.skipped}</span>}
        {tag && <span className={`mv-lvl l${tag.level}`}>{tag.text}</span>}
      </div>
      {rowsOf(sides).map((r, i) => <Row key={i} sides={r} arrow={arrow} />)}
      <div className="mv-body">
        <h3 className={titleHidden ? 'sr-only' : ''}>
          {onOpen ? <button type="button" onClick={onOpen}>{title}</button> : title}
          {subtitle && <small>{subtitle}</small>}
        </h3>
        {info && <p className="mv-info">{info}</p>}
        {extras.length > 0 && (
          <ul className="mv-get">
            {extras.map((s, i) => <li key={i} title={s.over}>{s.team && <Logo team={s.team} />}<span>{s.rest}</span></li>)}
          </ul>
        )}
        {open && <div className="mv-more">{more}</div>}
        {(buttons || more) && (
          <div className="mv-act">
            {decided ? (
              onRestore && <button type="button" className="no" onClick={onRestore}><RotateCcw size={16} aria-hidden />{labels.restore}</button>
            ) : (
              <>
                {onDone && <button type="button" className="go" onClick={onDone}><Check size={16} aria-hidden />{labels.done}</button>}
                {onSkip && <button type="button" className="no" onClick={onSkip}>{labels.skip}</button>}
              </>
            )}
            {more && (
              <button type="button" className="mo" aria-expanded={open} aria-label={open ? labels.hideMore : labels.showMore} title={open ? labels.hideMore : labels.showMore} onClick={() => setOpen((v) => !v)}>
                {open ? <ChevronUp size={17} aria-hidden /> : <MoreHorizontal size={17} aria-hidden />}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
