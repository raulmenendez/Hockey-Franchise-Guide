import { Check, ChevronDown } from 'lucide-react';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { type MoveSide, sideColors } from './MoveArt';
import { inkOn } from './SeasonMonth';
import SwipeRow from './SwipeRow';

/** Moves in short rows, in the colours of their teams. Tap a row to open its card in place. Every text comes in through the props. */
export interface MoveRow {
  id: string;
  /** The teams, from the one he leaves to the one that gets him */
  teams: MoveSide[];
  name: string;
  date: string;
  /** Trade, signing… */
  what: string;
  /** How big it was, only for the ones that stand out */
  tag?: string;
  /** The whole card, for the open row */
  card: ReactNode;
  onDone: () => void;
  onSkip: () => void;
}

interface MoveRowsProps {
  rows: MoveRow[];
  /** Rows on screen before asking for the rest */
  max: number;
  labels: { done: string; skip: string; markDone: (name: string) => string; showRest: (n: number) => string; showFewer: string };
}

function Slab({ teams }: { teams: MoveSide[] }) {
  const colors = sideColors(teams);
  return (
    <span className={`mr-slab n${teams.length}`} aria-hidden="true">
      {teams.map((s, i) => {
        const c = colors[i].color;
        return (
          <i key={i} style={{ '--c': c, '--on': inkOn(c) } as CSSProperties}>
            {s.team?.logo ? <img src={s.team.logo} alt="" draggable={false} /> : (s.team?.abbr ?? '–')}
          </i>
        );
      })}
    </span>
  );
}

export function MoveRows({ rows, max, labels }: MoveRowsProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const long = rows.length > max + 1;
  const shown = long && !all ? rows.slice(0, max) : rows;
  return (
    <div className="mr">
      <ul>
        {shown.map((m) => {
          const on = open === m.id;
          return (
            <SwipeRow key={m.id} doneLabel={labels.done} skipLabel={labels.skip} onDone={m.onDone} onSkip={m.onSkip}>
              <div className="mr-row">
                <button type="button" className="mr-open" aria-expanded={on} onClick={() => setOpen(on ? null : m.id)}>
                  <Slab teams={m.teams} />
                  <span className="mr-tx">
                    <b>{m.name}</b>
                    <small>
                      <em>{m.date}</em>
                      <span>{m.what}</span>
                      {m.tag && <strong>{m.tag}</strong>}
                    </small>
                  </span>
                </button>
                <button type="button" className="mr-ok" aria-label={labels.markDone(m.name)} title={labels.done} onClick={m.onDone}>
                  <Check size={21} strokeWidth={3} />
                </button>
              </div>
              {on && <div className="mr-in">{m.card}</div>}
            </SwipeRow>
          );
        })}
      </ul>
      {long && (
        <button type="button" className="mr-all" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? labels.showFewer : labels.showRest(rows.length - max)}
          <ChevronDown size={19} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
