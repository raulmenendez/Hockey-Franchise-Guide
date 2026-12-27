import type { CSSProperties, ReactNode } from 'react';
import '../gameHeader.css';

/**
 * Header of a game: headline, your team against the rival, score and result button.
 * This file and gameHeader.css are the same in the Baseball, Hockey and Basketball apps: change them
 * in the three. What differs by sport (icon, records, texts) comes in through the props.
 */
export interface GameHeaderSide {
  name: string;
  abbr: string;
  /** The big one, when the app keeps it: it is drawn at up to 190 px. */
  logo?: string;
  color: string;
  color2?: string;
  home: boolean;
  /** W-L as text, when known. */
  record?: string;
  onRecord?: () => void;
  /** Average of the players of the game, when known. */
  average?: number | string;
}

interface GameHeaderProps {
  icon: ReactNode;
  when: string;
  headline: string;
  /** Shown once the game has a result. */
  outcome?: { won: boolean; text: string };
  action?: ReactNode;
  /** Your team: always on the left. */
  me: GameHeaderSide;
  rival: GameHeaderSide;
  /** Yours first. */
  score?: readonly [number, number];
  onScore?: () => void;
  /** Real-life result, series… */
  /** Between the teams and the facts (the playoff series). */
  below?: ReactNode;
  facts?: ReactNode;
  resultIcon?: ReactNode;
  labels: { home: string; away: string; average: string; averageTitle: string; result: string; editResult: string };
}

const WHITE = '#ffffff';
const DARK = '#111111';
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const gap = (a: string, b: string) => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const isHex = (c?: string): c is string => /^#[0-9a-f]{6}$/i.test(c ?? '');

/** Background of each half: when both teams wear nearly the same colour, the rival takes its second one. */
export function gameColors(me: { color?: string; color2?: string }, rival: { color?: string; color2?: string }): [string, string] {
  const a = isHex(me.color) ? me.color : '#334155';
  const b = isHex(rival.color) ? rival.color : '#64748b';
  if (gap(a, b) >= 80) return [a, b];
  return [a, [rival.color2, DARK, WHITE].find((c) => isHex(c) && gap(a, c) >= 80) as string];
}

function Half({ side, bg, mine, score, lost, labels }: { side: GameHeaderSide; bg: string; mine: boolean; score?: number; lost: boolean; labels: GameHeaderProps['labels'] }) {
  return (
    <div className={`gh-half ${mine ? '' : 'right'}`} style={{ color: contrast(bg, WHITE) >= 4.5 ? WHITE : DARK }}>
      <div className="gh-row">
        <span className="gh-crest" aria-hidden>
          {side.logo ? <img src={side.logo} alt="" draggable={false} /> : side.abbr}
        </span>
        {score !== undefined && <span className={`gh-score ${lost ? 'lost' : ''}`}>{score}</span>}
      </div>
      <span className="gh-where">{side.home ? labels.home : labels.away}</span>
      {/* Long names shrink to stay on their side of the diagonal. */}
      <strong className="gh-name" style={{ '--len': side.name.length } as CSSProperties}>{side.name}</strong>
      <span className="gh-meta">
        {side.record && (side.onRecord ? <button type="button" onClick={side.onRecord}>{side.record}</button> : <span>{side.record}</span>)}
        {side.average !== undefined && <span title={labels.averageTitle}>{labels.average} {side.average}</span>}
      </span>
    </div>
  );
}

export default function GameHeader({ icon, when, headline, outcome, action, me, rival, score, onScore, facts, below, resultIcon, labels }: GameHeaderProps) {
  const [mine, theirs] = gameColors(me, rival);
  const resultLabel = outcome ? labels.editResult : labels.result;
  return (
    <div className="gh">
      <div className="gh-top">
        <span className="gh-when">{icon}<span>{when}</span></span>
        {outcome && <span className={`gh-outcome ${outcome.won ? 'w' : 'l'}`}>{outcome.text}</span>}
        {action && <span className="gh-action">{action}</span>}
      </div>
      {/* On one line: the letters shrink to fit, down to a size that still reads well. */}
      <h3 className="gh-head" style={{ '--len': headline.length } as CSSProperties}>{headline}</h3>
      {/* The colours, cut on the diagonal, are painted by the CSS from these two. */}
      <div className={`gh-teams ${score ? `scored d${String(Math.max(...score)).length}` : ''}`} style={{ '--mine': mine, '--theirs': theirs } as CSSProperties}>
        <Half side={me} bg={mine} mine score={score?.[0]} lost={Boolean(score && score[0] < score[1])} labels={labels} />
        <Half side={rival} bg={theirs} mine={false} score={score?.[1]} lost={Boolean(score && score[1] < score[0])} labels={labels} />
        {/* VS at home, @ on the road: your team never changes side. The score takes its place. */}
        {!score && <span className="gh-mark" aria-hidden>{me.home ? 'VS' : '@'}</span>}
      </div>
      {below}
      {(facts || onScore) && (
        <div className="gh-foot">
          <div className="gh-facts">{facts}</div>
          {onScore && <button type="button" className="gh-result" onClick={onScore}>{resultIcon}{resultLabel}</button>}
        </div>
      )}
    </div>
  );
}
