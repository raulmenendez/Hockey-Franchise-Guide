import type { LeagueTeam } from '../league';
import { Sweater } from './Jersey';

/** Own drawings for the start screen and the setup page: a sweater, a stick and the ice, with no logos and no faces. */
const Stick = ({ x, y, r, flip }: { x: number; y: number; r: number; flip?: boolean }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${flip ? -1 : 1} 1)`}>
    <path d="M0-120L0 78Q1 90 14 91L44 88" fill="none" stroke="#1c1917" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M0-120L0 78Q1 90 14 91L44 88" fill="none" stroke="#d6a25c" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M20 91L44 88M0-120V-84" stroke="#1c1917" strokeWidth="8" strokeLinecap="round" />
  </g>
);
const Disc = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-20-5V6A20 8 0 0 0 20 6V-5Z" fill="#0c0a09" stroke="#57534e" strokeWidth="1.5" />
    <ellipse cy="-5" rx="20" ry="8" fill="#292524" stroke="#78716c" strokeWidth="1.5" />
  </g>
);

/** The sweater of a team, with its letters, over two crossed sticks. */
export const TeamArt = ({ team }: { team?: LeagueTeam }) => (
  <svg viewBox="0 0 206 200" aria-hidden="true">
    <Stick x={62} y={104} r={28} flip />
    <Stick x={144} y={104} r={-28} />
    <g transform="translate(25 14) scale(1.56)"><Sweater color={team?.color} color2={team?.color2} label={team?.abbr ?? ''} home /></g>
    <Disc x={103} y={182} />
  </svg>
);

/** Centre ice with a stick and a puck. */
export const IceArt = () => (
  <svg viewBox="0 0 206 200" aria-hidden="true">
    <path d="M60-20H640V240H-20Z" fill="#eaf4fb" />
    <path d="M118-20H132L92 240H78Z" fill="#c8102e" />
    <path d="M560-20H590L550 240H520Z" fill="#1d4ed8" />
    <circle cx="105" cy="102" r="62" fill="none" stroke="#1d4ed8" strokeWidth="5" />
    <Stick x={120} y={74} r={-24} />
    <Disc x={176} y={150} />
  </svg>
);
