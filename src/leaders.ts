/** League leaders of your save, read from «League Leaders»: the ten best of each stat. */
import type { Franchise, LeaderLine, LeaderStat } from './types';
import { myTeam, nickname, teamByAbbr } from './league';
import { t } from './i18n';

/** `screen`: what the game calls it in «… LEADERS» · `low`: the fewer the better · `decimals`: how many figures go after the point. */
export const LEADER_STATS: { key: LeaderStat; label: string; short: string; screen: string[]; low?: true; decimals?: 2 | 3 }[] = [
  { key: 'points', label: 'Puntos', short: 'Pts', screen: ['POINTS', 'POINT'] },
  { key: 'goals', label: 'Goles', short: 'Gol.', screen: ['GOALS', 'GOAL', 'GOALSCORING'] },
  { key: 'assists', label: 'Asistencias', short: 'A', screen: ['ASSISTS', 'ASSIST'] },
  { key: 'plusMinus', label: '+/−', short: '+/−', screen: ['PLUSMINUS'] },
  { key: 'wins', label: 'Victorias de portero', short: 'V', screen: ['WINS', 'WIN', 'GOALIEWINS'] },
  { key: 'savePct', label: '% de paradas', short: '%', screen: ['SAVE', 'SAVEPERCENTAGE', 'SAVEPCT', 'SV'], decimals: 3 },
  { key: 'gaa', label: 'Goles en contra por partido', short: 'GAA', screen: ['GAA', 'GOALSAGAINSTAVERAGE', 'GOALSAGAINST'], low: true, decimals: 2 },
];
export const leaderStat = (key: LeaderStat) => LEADER_STATS.find((s) => s.key === key)!;

/** A value as it is saved, or null when it is not one of that stat. */
export function cleanLeader(stat: LeaderStat, text: string): string | null {
  const s = text.replace(/\s/g, '').replace(',', '.').replace('−', '-');
  const { decimals } = leaderStat(stat);
  if (decimals === 3) return /^(0?|1)\.\d{3}$/.test(s) ? s.replace(/^0/, '') : null;
  if (decimals === 2) return /^\d\.\d{2}$/.test(s) ? s : null;
  if (stat === 'plusMinus') return /^[+-]?\d{1,3}$/.test(s) ? (/^\d/.test(s) && Number(s) ? `+${s}` : s) : null;
  return /^\d{1,3}$/.test(s) ? String(Number(s)) : null;
}

/** Place of each line: the ones level with the one above share it. */
export const placesIn = (rows: LeaderLine[]) => rows.map((r) => rows.findIndex((x) => x.value === r.value) + 1);

/** The stats that have been read, in the order of LEADER_STATS. */
export const leadersRead = (f: Franchise) => LEADER_STATS.filter((s) => f.leaders?.[s.key]?.rows.length);

/** A team is news with this many among the ten. */
const MANY = 3;
/** What stands out of a list: your players in it or, without any, the team with the most. */
export function leadersNote(f: Franchise, rows: LeaderLine[]): string {
  const me = myTeam(f)?.abbr;
  const places = placesIn(rows);
  const mine = rows.flatMap((r, i) => (r.team === me ? [t('{name} ({n}.º)', { name: r.name, n: places[i] })] : []));
  if (mine.length) return t('De tu equipo: {list}.', { list: mine.join(', ') });
  const count = new Map<string, number>();
  for (const r of rows) count.set(r.team, (count.get(r.team) ?? 0) + 1);
  const most = Math.max(0, ...count.values());
  const teams = [...count].filter(([, n]) => n === most).map(([abbr]) => { const team = teamByAbbr(f, abbr); return team ? nickname(team) : abbr; });
  const none = me ? t('Ninguno es de tu equipo.') : '';
  if (most < MANY || teams.length > 2) return none;
  const top = teams.length === 1 ? t('Los {team} tienen {n} entre los {total} primeros.', { team: teams[0], n: most, total: rows.length })
    : t('Los {a} y los {b} tienen {n} cada uno entre los {total} primeros.', { a: teams[0], b: teams[1], n: most, total: rows.length });
  return `${top} ${none}`.trim();
}
