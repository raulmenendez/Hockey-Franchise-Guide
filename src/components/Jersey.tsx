import { useEffect, useState } from 'react';
import { norm } from '../players';
import { loadRosters, type RosterFile } from '../rosters';
import { contrast } from '../teamTheme';
import type { LeagueTeam } from '../league';

/** A hockey sweater in the colours of a team, drawn in a 100 × 100 box: in colour at home and white away, as in the NHL. */
export function Sweater({ color = '#334155', color2 = '#94a3b8', label, home }: { color?: string; color2?: string; label: string; home: boolean }) {
  const light = contrast(color, '#ffffff') < 2.2;
  const kit = home
    ? { body: color, edge: color, ink: light ? '#111827' : '#ffffff', outline: color2, trim: color2 }
    : { body: '#ffffff', edge: '#cbd5e1', ink: light ? color2 : color, outline: light ? color : color2, trim: light ? color2 : color };
  return (
    <>
      <path d="M33 7L42 7Q50 17 58 7L67 7L82 15Q90 20 92 33L98 73L83 77L77 47L77 96L23 96L23 47L17 77L2 73L8 33Q10 20 18 15Z" fill={kit.body} stroke={kit.edge} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M23 82H77M4 62L19.5 65.5M96 62L80.5 65.5" fill="none" stroke={kit.trim} strokeWidth="6" />
      <path d="M33 7L42 7Q50 17 58 7L67 7" fill="none" stroke={kit.trim} strokeWidth="4" strokeLinejoin="round" />
      <text x="50" y="66" textAnchor="middle" fontWeight="800" fontSize={label.length > 2 ? 26 : label.length > 1 ? 40 : 44} fill={kit.ink} stroke={kit.outline} strokeWidth="3" paintOrder="stroke" style={{ fontFamily: 'var(--f-cond)' }}>{label}</text>
    </>
  );
}

export const JerseyArt = ({ team, label, home, size }: { team?: LeagueTeam; label: string; home: boolean; size: number }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true"><Sweater color={team?.color} color2={team?.color2} label={label} home={home} /></svg>
);

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

/**
 * What goes on the back of a player: his real number, from the rosters of the app, or his initials when it is not there.
 * Names come whole («Connor McDavid») or short («C. McDavid»), and the short ones only count in their own team.
 */
export function useJerseyLabel() {
  const [file, setFile] = useState<RosterFile | null>(null);
  useEffect(() => { let on = true; loadRosters().then((x) => on && setFile(x)); return () => { on = false; }; }, []);
  return (name: string, abbr?: string): string => {
    const at = file?.fields.indexOf('num') ?? -1;
    if (!file || at < 0) return initials(name);
    const own = (abbr && file.teams[abbr]) || [];
    const [first, ...rest] = name.split(' ');
    const short = /^\S\.$/.test(first);
    const is = (row: (string | number | null)[]) => {
      const full = String(row[0]);
      if (!short) return norm(full) === norm(name);
      return norm(full[0]) === norm(first[0]) && norm(full.slice(full.indexOf(' ') + 1)) === norm(rest.join(' '));
    };
    const found = own.filter(is);
    const row = found.length === 1 ? found[0] : short ? undefined : Object.values(file.teams).flat().find(is);
    return row?.[at] ? String(row[at]) : initials(name);
  };
}
