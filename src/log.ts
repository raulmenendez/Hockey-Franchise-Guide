import { abbrOf } from './moves';
import { myTeam, teamByAbbr } from './league';
import { OPENING_DAY } from './schedule';
import { newId } from './storage';
import { FREE_AGENT, RETIRED, type Franchise, type LogEntry, type Player } from './types';

/** Team of a log entry (abbreviation or 'FA') as players store it: undefined = your team. */
const teamOf = (f: Franchise, key: string) =>
  key === (myTeam(f)?.abbr ?? '') ? undefined : key === FREE_AGENT || key === RETIRED ? key : teamByAbbr(f, key)?.name ?? key;

/** Adds to the transaction log the players who are in another team after a change you made by hand. */
export function logChange(before: Franchise, after: Franchise, kind: LogEntry['kind']): Franchise {
  const at = abbrOf(before);
  const old = new Map(before.players.map((p) => [p.id, p]));
  const players = after.players.flatMap((p) => {
    const was = old.get(p.id);
    if (!was || at(was) === at(p)) return [];
    return [{ id: p.id, name: p.name, pos: p.primaryPosition, from: at(was), to: at(p), level: was.level, contract: was.contract }];
  });
  if (!players.length) return after;
  return { ...after, log: [...(after.log ?? []), { id: newId(), d: before.currentDate ?? OPENING_DAY, kind, players }] };
}

/** Removes an entry; its players return to where they were, unless they moved again since. */
export function undoLog(f: Franchise, id: string): Franchise {
  const entry = f.log?.find((x) => x.id === id);
  if (!entry) return f;
  const at = abbrOf(f);
  const moved = new Map(entry.players.map((x) => [x.id, x]));
  return {
    ...f,
    log: f.log!.filter((x) => x.id !== id),
    players: f.players.map((p): Player => {
      const x = moved.get(p.id);
      return x && x.to === at(p) ? { ...p, team: teamOf(f, x.from), level: x.level, contract: x.contract } : p;
    }),
  };
}
