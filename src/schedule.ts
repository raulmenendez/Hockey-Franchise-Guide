import { getLang, t } from './i18n';
import { newestSchedule } from './liveResults';
import type { Score } from './types';

/** Real 2026-27 schedule (the first season of the franchise plays it) and helpers around it. */

export interface Game {
  date: string; // YYYY-MM-DD
  rival: string; // abbreviation
  away: boolean;
  goals: number | null; // real result, your team
  rivalGoals: number | null;
  /** How the real game ended beyond regulation */
  ot?: 'OT' | 'SO';
  /** Goalies who really got the decision */
  goalie?: string;
  rivalGoalie?: string;
  attendance?: number;
  /** Where it is played; unknown for a few abroad */
  arena?: string;
}

export type Schedule = Record<string, Game[]>;

type RawGame = [day: string, away: string, home: string, awayGoals: number | null, homeGoals: number | null, ot: '' | 'OT' | 'SO', awayGoalie: string, homeGoalie: string, attendance?: number, /** Only when it is not the home team's; '' = not known */ arena?: string];
export interface RawSchedule { season: number; arenas: Record<string, string>; games: RawGame[] }

let cache: { raw: RawSchedule; schedule: Schedule } | null = null;

/** Loaded on demand so the file isn't part of the first download. Only the first season has one: later ones are made up by the game (src/mySchedule.ts). With the newest results this device has read (src/liveResults.ts). */
export function loadSchedule(): Promise<Schedule> {
  return import('./data/schedule-2026.json').then((m) => {
    const raw = newestSchedule((m.default ?? m) as unknown as RawSchedule);
    if (cache?.raw === raw) return cache.schedule;
    const out: Schedule = {};
    for (const [date, away, home, x, y, end, ga, gh, crowd, place] of raw.games) {
      const at = { attendance: crowd || undefined, arena: (place ?? raw.arenas[home]) || undefined };
      const ot = end || undefined;
      (out[away] ??= []).push({ date, rival: home, away: true, goals: x, rivalGoals: y, ot, goalie: ga || undefined, rivalGoalie: gh || undefined, ...at });
      (out[home] ??= []).push({ date, rival: away, away: false, goals: y, rivalGoals: x, ot, goalie: gh || undefined, rivalGoalie: ga || undefined, ...at });
    }
    for (const list of Object.values(out)) list.sort((p, q) => p.date.localeCompare(q.date));
    cache = { raw, schedule: out };
    return out;
  });
}

/** Two teams never meet twice on the same day. */
export const gameKey = (g: Game) => `${g.date}-${g.rival}`;

/** A season is named by the year it starts in: 2026 is 2026-27. */
export const SEASON = 2026;
export const seasonName = (season: number) => `${season}-${String((season + 1) % 100).padStart(2, '0')}`;
export const GAMES = 84;
export const OPENING_DAY = '2026-09-29';
export const SEASON_END = '2027-04-10';

/** Key dates of the 2026-27 season (sources: NHL announcements and the Wikipedia page of the season). */
export const KEY_DATES = [
  { date: '2026-09-29', label: 'Inicio', long: 'Arranca la temporada', tip: 'Revisa tus líneas y los huecos de tu equipo antes del primer partido.' },
  { date: '2027-02-06', label: 'All-Star', long: 'Fin de semana de las Estrellas', tip: 'Buen momento para valorar si compras o vendes antes del cierre de traspasos.' },
  { date: '2027-03-01', label: 'Traspasos', long: 'Cierre de traspasos', tip: 'Último día para traspasos: evalúa las ofertas en Traspasos.' },
  { date: '2027-04-10', label: 'Fin', long: 'Fin de la temporada regular', tip: 'Prepara los contratos que acaban y la agencia libre.' },
  { date: '2027-04-12', label: 'Playoffs', long: 'Empiezan los playoffs (fecha aproximada)', tip: '' },
  { date: '2027-07-01', label: 'Libres', long: 'Se abre la agencia libre', tip: 'Repasa los contratos que han acabado y a quién necesitas.' },
] as const;
export type KeyDate = Omit<(typeof KEY_DATES)[number], 'date'> & { date: string };

/** Key dates of a season of the save. After the first one they are approximate: the same weekday closest to the date of 2026-27. */
export function keyDates(season: number): readonly KeyDate[] {
  if (season === SEASON) return KEY_DATES;
  return KEY_DATES.map((k) => {
    const same = `${Number(k.date.slice(0, 4)) + season - SEASON}${k.date.slice(4)}`;
    if (k.label === 'Libres') return { ...k, date: same };
    const off = (new Date(same + 'T12:00:00').getDay() - new Date(k.date + 'T12:00:00').getDay() + 7) % 7;
    return { ...k, date: addDays(same, off > 3 ? 7 - off : -off) };
  });
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const MONTHS = { es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
const MONTHS_LONG = {
  es: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const WEEKDAYS = { es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
export const monthName = (m: number) => MONTHS_LONG[getLang()][m - 1];
/** "12 jul" / "Jul 12" */
export const shortDate = (iso: string) => {
  const d = Number(iso.slice(8, 10)), m = MONTHS[getLang()][Number(iso.slice(5, 7)) - 1];
  return getLang() === 'en' ? `${m} ${d}` : `${d} ${m}`;
};
export const monthShort = (iso: string) => MONTHS[getLang()][Number(iso.slice(5, 7)) - 1];
export const weekday = (iso: string) => WEEKDAYS[getLang()][new Date(iso + 'T12:00:00').getDay()];
export const longDate = (iso: string) =>
  new Date(iso + 'T12:00:00').toLocaleDateString(getLang() === 'en' ? 'en-US' : 'es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
/** Text of a key date in the current language. */
export const keyText = (k: KeyDate) => ({ label: t(k.label), long: t(k.long), tip: k.tip ? t(k.tip) : '' });

export interface Record3 { w: number; l: number; otl: number }

export const won = (r: Score) => r[0] > r[1];
/** Lost in overtime or a shootout: one point. */
export const lostInOt = (r: Score) => r[0] < r[1] && !!r[2];
/** Two points a win, one for a loss after regulation. */
export const points = (r: Record3) => 2 * r.w + r.otl;
export const played = (r: Record3) => r.w + r.l + r.otl;
/** Share of the points in play (0 to 1). */
export const pointsPct = (r: Record3) => (played(r) ? points(r) / (2 * played(r)) : 0);
/** «24-10-4» */
export const wlo = (r: Record3) => `${r.w}-${r.l}-${r.otl}`;

/** Record of a list of games, using real results or your save's results. */
export function record(games: Game[], pick: (g: Game) => Score | null): Record3 {
  const out = { w: 0, l: 0, otl: 0 };
  for (const g of games) {
    const r = pick(g);
    if (!r || r[0] === r[1]) continue;
    if (won(r)) out.w++; else if (r[2]) out.otl++; else out.l++;
  }
  return out;
}

export const realResult = (g: Game): Score | null => (g.goals == null || g.rivalGoals == null ? null : g.ot ? [g.goals, g.rivalGoals, 1] : [g.goals, g.rivalGoals]);
