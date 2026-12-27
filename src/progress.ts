/** How the teams of your save move through the season, from every standings you have read. */
import { getLang, tx } from './i18n';
import { PLACES, divisionName, placeOf } from './gameStory';
import { LEAGUES, type LeagueTeam } from './league';
import { byPts, conferencePlaces, toRecord } from './realLeague';
import { addDays, played, pointsPct, points, shortDate, wlo, type Record3 } from './schedule';
import type { Franchise, Rec } from './types';

type Rows = Record<string, Rec>;
interface Snapshot { date: string; rows: Rows }

/** How far back a change is still news, and how recent it can be. */
const FROM = 45;
const TO = 6;
/** Games the two stretches of a season need to compare them, the last one and the one before. */
const STRETCH = 6;
const BEFORE = 10;

/** What a team has done since other standings. `up`: for the better; `size`: how much, to choose among teams. */
export interface Change { text: string; up: boolean; size: number }

const linesOf = (rows: Rows) => Object.entries(rows).map(([abbr, r]) => ({ abbr, ...toRecord(r) }));
const minus = (a: Rec, b: Rec): Record3 | undefined => {
  const r = { w: a[0] - b[0], l: a[1] - b[1], otl: (a[2] ?? 0) - (b[2] ?? 0) };
  return r.w >= 0 && r.l >= 0 && r.otl >= 0 && played(r) > 0 ? r : undefined;
};
const placeName = (rank: number, size: number) => (rank === size ? tx('últimos', 'last') : PLACES[getLang()][rank] ?? tx(`${rank}.º`, `number ${rank}`));

/** Every standings you have read this season up to a day, oldest first. */
export const snapshots = (f: Franchise, upTo: string): Snapshot[] => {
  const s = f.saveStandings;
  return s ? [...(s.before ?? []), { date: s.date, rows: s.rows }].filter((x) => x.date && x.date <= upTo) : [];
};

/** The standings right after a game of yours: the ones read when you had played exactly these games. */
export const rowsAfter = (f: Franchise, me: string, games: number): Snapshot | undefined =>
  snapshots(f, '9999').find((x) => x.rows[me] && played(toRecord(x.rows[me])) === games);

/** `rows`: the standings of `day`; what they are compared with was read before it. */
export function progress(f: Franchise, teams: LeagueTeam[], rows: Rows | undefined, day: string) {
  const old = rows ? snapshots(f, addDays(day, -TO)).filter((x) => x.date >= addDays(day, -FROM)) : [];
  const teamOf = (abbr: string) => teams.find((x) => x.abbr === abbr);
  const spot = (r: Rows, abbr: string) => placeOf(teams, teamOf(abbr), linesOf(r));
  const inside = (r: Rows, abbr: string): boolean | undefined => {
    const league = teamOf(abbr)?.league;
    const all = teams.filter((x) => x.league === league);
    // The first weeks say little about who gets into the playoffs.
    if (!league || !all.every((x) => r[x.abbr] && played(toRecord(r[x.abbr])) >= BEFORE)) return undefined;
    const { divisions, wild } = conferencePlaces(linesOf(r), teams, league);
    return divisions.flat().includes(abbr) || wild.includes(abbr);
  };

  /** The biggest move in its division: «El 20 nov eran séptimos de la División Central y ahora son terceros, con 44 puntos.» */
  const climb = (abbr: string): Change | undefined => {
    const now = rows && spot(rows, abbr);
    if (!now) return undefined;
    let best: { date: string; rank: number } | undefined;
    for (const x of old) {
      const rank = spot(x.rows, abbr)?.rank;
      if (rank && rank !== now.rank && Math.abs(rank - now.rank) >= Math.abs((best?.rank ?? now.rank) - now.rank)) best = { date: x.date, rank };
    }
    if (!best) return undefined;
    const size = Math.abs(best.rank - now.rank);
    // One place is only news at the top.
    if (size < 2 && now.rank !== 1 && best.rank !== 1) return undefined;
    const div = divisionName(now.division);
    return {
      up: now.rank < best.rank, size,
      text: tx(`El ${shortDate(best.date)} eran ${placeName(best.rank, now.size)} de la ${div} y ahora son ${placeName(now.rank, now.size)}, con ${now.pts} puntos.`,
        `On ${shortDate(best.date)} they were ${placeName(best.rank, now.size)} in the ${div} and now they are ${placeName(now.rank, now.size)}, with ${now.pts} points.`),
    };
  };

  /** Into or out of the playoff places, since the last standings that said the opposite. */
  const playoffs = (abbr: string): Change | undefined => {
    const now = rows && inside(rows, abbr);
    if (now === undefined) return undefined;
    const was = old.filter((x) => inside(x.rows, abbr) === !now).pop();
    if (!was) return undefined;
    const date = shortDate(was.date);
    return {
      up: now, size: 1,
      text: now ? tx(`El ${date} estaban fuera de los puestos de playoffs y ahora están dentro.`, `On ${date} they were out of the playoff places and now they are in.`)
        : tx(`El ${date} estaban en puestos de playoffs y ahora están fuera.`, `On ${date} they were in the playoff places and now they are out.`),
    };
  };

  /** A stretch much better or worse than what came before: «Desde el 29 nov llevan un 8-1-1; antes iban 10-14-3.» */
  const pace = (abbr: string): Change | undefined => {
    let best: Change | undefined;
    for (const x of old) {
      const [a, b] = [rows![abbr], x.rows[abbr]];
      const since = a && b && minus(a, b);
      if (!since || played(since) < STRETCH || played(toRecord(b)) < BEFORE) continue;
      const diff = pointsPct(since) - pointsPct(toRecord(b));
      if (Math.abs(diff) < 0.25 || (best && Math.abs(diff) <= best.size)) continue;
      best = {
        up: diff > 0, size: Math.abs(diff),
        text: tx(`Desde el ${shortDate(x.date)} llevan un ${wlo(since)}; antes iban ${wlo(toRecord(b))}.`, `They are ${wlo(since)} since ${shortDate(x.date)}; before that they were ${wlo(toRecord(b))}.`),
      };
    }
    return best;
  };

  /** Its record since the last standings of about a week ago. */
  const lately = (abbr: string): { date: string; record: Record3 } | undefined => {
    for (const x of [...old].reverse()) {
      const r = rows?.[abbr] && x.rows[abbr] && minus(rows[abbr], x.rows[abbr]);
      if (r && played(r) >= 2) return { date: x.date, record: r };
    }
    return undefined;
  };

  return { climb, playoffs, pace, lately };
}

/** Places of the teams of a division, standings by standings. */
export interface Track { id: string; league: string; division: string; dates: string[]; /** Best first, as they are now */ teams: { abbr: string; places: number[]; pts: number[] }[] }

/** Games before which the order of a division is mostly chance. */
const SETTLED = 5;

/** How each division has moved, for the ones read whole at least twice. `rows`: your standings today. */
export function tracks(f: Franchise, teams: LeagueTeam[], rows: Rows | undefined, day: string): Track[] {
  const all = snapshots(f, day);
  // Today's have the results you noted since the last photo.
  if (rows && all.length) all[all.length - 1] = { date: all[all.length - 1].date, rows };
  return LEAGUES.flatMap((league) => [...new Set(teams.filter((x) => x.league === league).map((x) => x.division))].flatMap((division) => {
    const own = teams.filter((x) => x.league === league && x.division === division).map((x) => x.abbr);
    const read = all.filter((x) => own.every((a) => x.rows[a] && played(toRecord(x.rows[a])) >= SETTLED))
      .map((x) => ({ date: x.date, list: linesOf(x.rows).filter((r) => own.includes(r.abbr)).sort(byPts) }));
    if (read.length < 2 || own.length < 2) return [];
    return [{
      id: `${league} ${division}`, league, division, dates: read.map((x) => x.date),
      teams: read[read.length - 1].list.map(({ abbr }) => ({
        abbr, places: read.map((x) => x.list.findIndex((r) => r.abbr === abbr) + 1), pts: read.map((x) => points(x.list.find((r) => r.abbr === abbr)!)),
      })),
    }];
  }));
}
