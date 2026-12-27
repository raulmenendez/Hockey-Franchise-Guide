import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { LEAGUE, useLeagueLogo } from '../leagueLogo';
import { inkOn, isHex } from './SeasonMonth';
import '../bracketArt.css';

/**
 * The playoff bracket in the colours of the teams: each series is a tile cut on the diagonal, with the score below, and
 * the last one is a cover in the middle. This file and bracketArt.css are the same in the Baseball, Hockey and Basketball
 * apps: change them in the three. What differs by sport (teams, names, how many series per round) comes in through the props.
 */
export interface ArtTeam { id: string; abbr: string; name: string; logo?: string; color?: string; color2?: string; seed?: string }

export interface ArtSeries {
  key: string;
  a?: ArtTeam;
  b?: ArtTeam;
  /** Games won by each. */
  x: number;
  y: number;
  /** Id of the team that won it. */
  winner?: string;
  /** All it says, for screen readers */
  label: string;
}

/** Half of the bracket: its rounds, from the first one to the conference final. */
export interface ArtSide { name: string; rounds: ArtSeries[][] }

interface Props {
  /** The first one goes at the top on phones and on the left on a wide screen, and its champion is `a` in the final. */
  sides: [ArtSide, ArtSide];
  final: ArtSeries;
  finalName: string;
  /** Name of the columns on a wide screen, from left to right: three on each side of the final, which has its own. */
  heads: string[];
  /** Your team. */
  me?: string | null;
  onOpen: (key: string) => void;
}

const WIDE = 680;
const isIn = (s: ArtSeries, me?: string | null) => !!me && (s.a?.id === me || s.b?.id === me);
const out = (s: ArtSeries, team?: ArtTeam) => !!s.winner && s.winner !== team?.id;
const paint = (team: ArtTeam): CSSProperties => {
  const c = isHex(team.color) ? team.color : '#334155';
  const c2 = isHex(team.color2) ? team.color2 : '#64748b';
  return { '--c1': c, '--c2': c2, '--ink': inkOn(c), '--ink2': inkOn(c2) } as CSSProperties;
};
/** Your series, green or red once it is over. */
const tone = (s: ArtSeries, me?: string | null) => (!isIn(s, me) || !s.winner ? '' : s.winner === me ? 'w' : 'l');

function Mark({ team }: { team: ArtTeam }) {
  return team.logo ? <img className="bk-logo" src={team.logo} alt="" draggable={false} /> : <b className="bk-abbr">{team.abbr}</b>;
}

interface TileProps { s: ArtSeries; me?: string | null; style: CSSProperties; onOpen: (key: string) => void }

function Tile({ s, me, style, onOpen, className, children }: TileProps & { className: string; children: ReactNode }) {
  return (
    <button type="button" className={`bk-tile ${className} ${isIn(s, me) ? 'mine' : ''}`} style={style} disabled={!s.a || !s.b} aria-label={s.label} title={s.label} onClick={() => onOpen(s.key)}>
      {children}
    </button>
  );
}

/** Phones: both logos and the score. `seeds`: whose seed is shown, the first time each team appears. */
function Cross({ s, me, seeds, ...rest }: TileProps & { seeds: [boolean, boolean] }) {
  const known = !!s.a && !!s.b;
  return (
    <Tile s={s} me={me} className={`bk-cross ${known ? '' : 'open'}`} {...rest}>
      {([s.a, s.b] as const).map((team, i) => (
        <span key={i} className={`bk-half ${i ? 'r' : ''} ${team ? '' : 'none'} ${out(s, team) ? 'out' : ''}`} style={team && paint(team)}>
          {team ? <Mark team={team} /> : <i>?</i>}
          {team?.seed && seeds[i] && <small>{team.seed}</small>}
        </span>
      ))}
      {known && <span className={`bk-foot ${tone(s, me)}`}>{s.x}-{s.y}</span>}
    </Tile>
  );
}

/** Wide screens: a strip per team, with its name and its wins. */
function Strips({ s, me, width, names, ...rest }: TileProps & { width: number; /** Full names, not abbreviations */ names: boolean }) {
  return (
    <Tile s={s} me={me} className={`bk-strips ${width < 112 ? 'slim' : ''}`} {...rest}>
      {([[s.a, s.x], [s.b, s.y]] as const).map(([team, wins], i) => (
        <span key={i} className={`bk-strip ${team ? '' : 'none'} ${out(s, team) ? 'out' : ''}`} style={team && paint(team)}>
          {team && <>
            {team.logo && <Mark team={team} />}
            {team.seed && width >= 104 && <small>{team.seed}</small>}
            <span>{names ? team.name : team.abbr}</span>
            {s.a && s.b && <b>{wins}</b>}
          </>}
        </span>
      ))}
    </Tile>
  );
}

/** The last series: in the colours of the league until its teams are known. */
function Final({ s, me, names, title, slim, style, onOpen }: TileProps & { names: [string, string]; title: string; /** Little room across */ slim?: boolean }) {
  const cup = useLeagueLogo();
  const known = !!s.a && !!s.b;
  const champion = s.winner ? (s.winner === s.a?.id ? s.a : s.b) : undefined;
  const league = [LEAGUE.color, LEAGUE.slab];
  return (
    <Tile s={s} me={me} className={`bk-final ${champion ? 'done' : ''} ${slim ? 'slim' : ''}`} style={style} onOpen={onOpen}>
      <span className="bk-title">{champion ? <>🏆 {champion.name}</> : title}</span>
      <span className="bk-duel">
        {([s.a, s.b] as const).map((team, i) => (
          <span key={i} className={`bk-half ${i ? 'r' : ''} ${out(s, team) ? 'out' : ''}`} style={team ? paint(team) : { '--c1': league[i], '--ink': inkOn(league[i]) } as CSSProperties}>
            {team ? <Mark team={team} /> : <em>{names[i]}</em>}
          </span>
        ))}
        {known
          ? <span className={`bk-score ${tone(s, me)}`}><span>{s.x}-{s.y}</span></span>
          : !s.a && !s.b && (cup ? <img className="bk-cup" src={cup} alt="" draggable={false} /> : <span className="bk-cup">🏆</span>)}
      </span>
    </Tile>
  );
}

/** Line from a series to the next one: grey, darker once it is decided, in your colour only where your team went through. */
const wire = (s: ArtSeries, d: string, me?: string | null) => <path key={s.key} d={d} className={!s.winner ? '' : s.winner === me ? 'mine' : 'done'} />;
/** Your lines go over the others. */
const mineLast = (list: { s: ArtSeries; d: string }[], me?: string | null) =>
  [...list].sort((p, q) => Number(p.s.winner === me) - Number(q.s.winner === me)).map(({ s, d }) => wire(s, d, me));

/** Where the winner of a series goes: the next round has half the series, or as many when others were waiting there. */
const step = (from: ArtSeries[], to: ArtSeries[] | undefined, i: number) => {
  if (!to) return { next: 0, half: 0 };
  return from.length === to.length ? { next: i, half: 1 } : { next: i >> 1, half: i % 2 };
};

/** Phones: one side at the top going down, the other at the bottom going up, the final in the middle. */
function Tall({ sides, final, finalName, me, onOpen, width: W }: Props & { width: number }) {
  const heights = [70, 74, 80];
  const gap = 16;
  const finalH = 136;
  const half = heights.reduce((n, h) => n + h + gap, 0);
  const H = half * 2 + finalH;
  const widthOf = (n: number, r: number) => (n >= 4 ? W / 4 - 6 : r === 2 ? Math.min(150, W * 0.4) : Math.min(132, W / 2 - 14));
  const lines: { s: ArtSeries; d: string }[] = [];
  const tiles: ReactNode[] = [];
  sides.forEach((side, k) => {
    const up = k === 1;
    const seen = new Set<string>();
    side.rounds.forEach((list, r) => {
      const h = heights[r];
      const from = heights.slice(0, r).reduce((n, x) => n + x + gap, 0);
      const top = up ? H - from - h : from;
      const w = widthOf(list.length, r);
      const next = side.rounds[r + 1];
      list.forEach((s, i) => {
        const cx = ((i + 0.5) * W) / list.length;
        const first = (team?: ArtTeam) => !!team && !seen.has(team.id) && !!seen.add(team.id);
        tiles.push(<Cross key={s.key} s={s} me={me} seeds={[first(s.a), first(s.b)]} onOpen={onOpen} style={{ left: cx - w / 2, top, width: w, height: h }} />);
        const to = step(list, next, i);
        const nw = next ? widthOf(next.length, r + 1) : W;
        const nx = next ? ((to.next + 0.5) * W) / next.length + (to.half ? 1 : -1) * nw * 0.25 : W * (up ? 0.75 : 0.25);
        const y = up ? top : top + h;
        const d = up ? -1 : 1;
        lines.push({ s, d: `M${cx} ${y}v${(d * gap) / 2}H${nx}v${(d * gap) / 2}` });
      });
    });
  });
  const last = half - gap - heights[2];
  return (
    <div className="bk-draw" style={{ width: W, height: H }}>
      <svg width={W} height={H} aria-hidden>{mineLast(lines, me)}</svg>
      <b className="bk-side" style={{ top: last, height: heights[2], width: W * 0.29 }}>{sides[0].name}</b>
      <b className="bk-side" style={{ top: half + finalH + gap, height: heights[2], width: W * 0.29 }}>{sides[1].name}</b>
      {tiles}
      <Final s={final} me={me} names={[sides[0].name, sides[1].name]} title={finalName} onOpen={onOpen} style={{ left: 0, top: half, width: W, height: finalH }} />
    </div>
  );
}

/** Tablet and PC: a side on each edge and the final, wider, in the middle. */
function Wide({ sides, final, finalName, heads, me, onOpen, width: W }: Props & { width: number }) {
  const gap = 16;
  const fw = Math.min(270, W * 0.2);
  const cw = (W - fw) / 6;
  const bw = cw - gap;
  const top = 32;
  const boxH = 72;
  // Full names only when the longest one fits.
  const names = bw >= 80 + 8.6 * Math.max(...sides.flatMap((x) => x.rounds.flat().flatMap((s) => [s.a, s.b].map((team) => team?.name.length ?? 0))));
  const H = top + Math.max(...sides.map((x) => x.rounds[0].length), 2) * (boxH + 14) + (sides[0].rounds[0].length < 3 ? 24 : 0);
  const mid = (top + H) / 2;
  const yOf = (n: number, i: number) => top + ((i + 0.5) * (H - top)) / n;
  const lines: { s: ArtSeries; d: string }[] = [];
  const tiles: ReactNode[] = [];
  sides.forEach((side, k) => {
    const right = k === 1;
    side.rounds.forEach((list, r) => {
      // The outer edge of the first column is the edge of the bracket.
      const left = right ? W - r * cw - bw : r * cw;
      const next = side.rounds[r + 1];
      list.forEach((s, i) => {
        const y = yOf(list.length, i);
        tiles.push(<Strips key={s.key} s={s} me={me} width={bw} names={names} onOpen={onOpen} style={{ left, top: y - boxH / 2, width: bw, height: boxH }} />);
        const to = step(list, next, i);
        const ny = next ? yOf(next.length, to.next) + (to.half ? 1 : -1) * (boxH / 4) : mid;
        const d = right ? -1 : 1;
        lines.push({ s, d: `M${right ? left : left + bw} ${y}h${(d * gap) / 2}V${ny}h${(d * gap) / 2}` });
      });
    });
  });
  const finalH = Math.min(176, H - top);
  return (
    <div className="bk-draw" style={{ width: W, height: H }}>
      <svg width={W} height={H} aria-hidden>{mineLast(lines, me)}</svg>
      {heads.map((h, i) => {
        const left = i < 3 ? i * cw : W - (5 - i) * cw - bw;
        return <span key={i} className="bk-head" style={{ left: left - gap / 2, width: cw }}>{h}</span>;
      })}
      {tiles}
      <Final s={final} me={me} names={[sides[0].name, sides[1].name]} title={finalName} slim onOpen={onOpen} style={{ left: 3 * cw, top: mid - finalH / 2, width: fw, height: finalH }} />
    </div>
  );
}

export default function BracketArt(props: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Its padding leaves room for the ring of your series.
    const update = () => setWidth(el.clientWidth - 8);
    update();
    const o = new ResizeObserver(update);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return <div ref={ref} className="bk">{width > 0 && (width < WIDE ? <Tall {...props} width={Math.min(width, 480)} /> : <Wide {...props} width={width} />)}</div>;
}
