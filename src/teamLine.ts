import type { Franchise } from './types';
import { savedResult } from './gameday';
import { LEAGUES, myTeam, teamsOf } from './league';
import { toRecord } from './realLeague';
import { saveRows } from './saveStandings';
import { played, record, type Game, type Record3 } from './schedule';

export interface TeamLine {
  /** Missing until there is a game to count */
  record?: Record3;
  /** Place in the conference: only when the standings of your save have all its teams */
  place?: number;
  east: boolean;
}

/** How your team is doing, for the header: the record of your standings or, without them, of the results you noted. */
export function teamLine(f: Franchise, games: Game[], rows = saveRows(f, games)): TeamLine {
  const me = myTeam(f);
  if (!me) return { east: true };
  const mine = rows?.[me.abbr];
  const rec = mine ? toRecord(mine) : record(games, (g) => savedResult(f, g));
  const conference = teamsOf(f).filter((x) => x.league === me.league).map((x) => x.abbr);
  const place = rows && mine && conference.every((x) => rows[x]) ? Object.keys(rows).filter((x) => conference.includes(x)).indexOf(me.abbr) + 1 : undefined;
  const any = played(rec) > 0;
  return { record: any ? rec : undefined, place: any ? place : undefined, east: me.league === LEAGUES[0] };
}
