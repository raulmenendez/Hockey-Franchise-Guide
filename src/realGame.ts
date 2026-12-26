import { useEffect, useState } from 'react';
import { addDays, played, realResult, record, won, type Game, type Record3, type Schedule } from './schedule';
import { cached } from './moves';
import { realLines, type RealGame, type RealLine } from './realLeague';

/**
 * The page of a real game (Liga → Liga real → Resultados), as in the basketball app: its leaders, how both teams
 * are left after it and who leads them by then. The leaders come from scripts/build-games.mjs.
 */

/** Best value and who had it; a number when more than two share it. */
export interface Mark { value: number; names: string[]; shared?: number }
type RawMark = [value: number, ...who: (string | number)[]] | null;
type RawSide = [scorers: [string, number][], points: RawMark, shots: RawMark, goalie: [string, number, number] | null, goals: RawMark, assists: RawMark, total: RawMark];
interface LeadersFile { built: string; games: [string, string, string, RawSide, RawSide][] }
const loadLeaders = cached<LeadersFile>('games-2026.json');
/** The file with the leaders: undefined while it loads, null when it could not be read. */
export function useLeaders(): LeadersFile | null | undefined {
  const [file, setFile] = useState<LeadersFile | null | undefined>(undefined);
  useEffect(() => { let on = true; loadLeaders().then((x) => on && setFile(x)); return () => { on = false; }; }, []);
  return file;
}

export interface Leaders {
  scorers: { name: string; goals: number }[];
  points?: Mark;
  shots?: Mark;
  goalie?: { name: string; saves: number; against: number };
  /** Of the season, up to this game. */
  season: { goals?: Mark; assists?: Mark; points?: Mark };
}

const markOf = (m: RawMark): Mark | undefined =>
  m ? (typeof m[1] === 'number' ? { value: m[0], names: [], shared: m[1] } : { value: m[0], names: m.slice(1) as string[] }) : undefined;

const leadersOf = ([scorers, points, shots, goalie, goals, assists, total]: RawSide): Leaders => ({
  scorers: scorers.map(([name, n]) => ({ name, goals: n })),
  points: markOf(points), shots: markOf(shots),
  goalie: goalie ? { name: goalie[0], saves: goalie[1], against: goalie[2] } : undefined,
  season: { goals: markOf(goals), assists: markOf(assists), points: markOf(total) },
});

/** Leaders of the visitor and of the home team, or null when the file does not have the game. */
export function gameLeaders(file: LeadersFile | null | undefined, g: RealGame): [Leaders, Leaders] | null {
  const row = file?.games.find((x) => x[0] === g.date && x[1] === g.away && x[2] === g.home);
  return row ? [leadersOf(row[3]), leadersOf(row[4])] : null;
}

/** The one to name of a team: who had the most points or, when many share them, the goalie. */
export function starOf({ points, goalie }: Leaders): { names: string[]; value: number; what: 'points' | 'saves' } | null {
  if (points && !points.shared) return { names: points.names, value: points.value, what: 'points' };
  return goalie ? { names: [goalie.name], value: goalie.saves, what: 'saves' } : null;
}

/** "J. Markström" → "Markström" */
export const surname = (name: string) => name.replace(/^\S+\.\s+/, '');

export interface RealSide {
  abbr: string;
  /** Standing after this game. */
  line: RealLine;
  /** Streak before it ("W3"). */
  streakBefore: string;
}

export interface RealGameInfo {
  away: RealSide;
  home: RealSide;
  arena?: string;
  attendance?: number;
  /** Games between them up to this one, seen by the visitor. */
  series: Record3;
}

export function realGameInfo(s: Schedule, g: RealGame): RealGameInfo {
  const two: Schedule = { [g.away]: s[g.away] ?? [], [g.home]: s[g.home] ?? [] };
  const after = realLines(two, addDays(g.date, 1));
  const before = realLines(two, g.date);
  const side = (abbr: string): RealSide => ({ abbr, line: after.find((l) => l.abbr === abbr)!, streakBefore: before.find((l) => l.abbr === abbr)!.streak });
  const row = two[g.home].find((x) => x.date === g.date && x.rival === g.away);
  return {
    away: side(g.away), home: side(g.home), arena: row?.arena, attendance: row?.attendance,
    series: record(two[g.away].filter((x) => x.rival === g.home && x.date <= g.date), realResult),
  };
}

/** The same game in the schedule of your team, to see or note your result. */
export const myGameOf = (s: Schedule, me: string | undefined, g: RealGame): Game | undefined =>
  me === g.away || me === g.home ? s[me]?.find((x) => x.date === g.date && x.rival === (me === g.away ? g.home : g.away)) : undefined;

const run = (streak: string) => (streak[0] === 'W' ? Number(streak.slice(1)) : 0);

/** The story of the game in one line, from the winner's side: a text to translate and what goes in it. */
export function realHeadline(g: RealGame, info: RealGameInfo, leaders: [Leaders, Leaders] | null, nameOf: (abbr: string) => string): { text: string; vars: Record<string, string | number> } {
  const awayWon = won([g.awayGoals, g.homeGoals]);
  const [w, l] = awayWon ? [info.away, info.home] : [info.home, info.away];
  const mine = leaders?.[awayWon ? 0 : 1];
  const margin = Math.abs(g.awayGoals - g.homeGoals);
  const vars = { me: nameOf(w.abbr), them: nameOf(l.abbr) };
  const top = mine?.scorers[0];
  if (top && top.goals >= 3) return { text: '{p} marca {n} goles y los {me} ganan a los {them}', vars: { ...vars, p: surname(top.name), n: top.goals } };
  const goalie = mine?.goalie;
  if (goalie && Math.min(g.awayGoals, g.homeGoals) === 0 && goalie.saves === goalie.against) return { text: '{p} para {n} tiros y deja a cero a los {them}', vars: { ...vars, p: surname(goalie.name), n: goalie.saves } };
  if (run(l.streakBefore) >= 5) return { text: 'Los {me} cortan la racha de {n} victorias de los {them}', vars: { ...vars, n: run(l.streakBefore) } };
  if (g.ot === 'SO') return { text: 'Los {me} ganan a los {them} en los penaltis', vars };
  if (g.ot) return { text: 'Los {me} ganan a los {them} en la prórroga', vars };
  if (margin >= 5) return { text: 'Los {me} arrollan a los {them} por {n} goles', vars: { ...vars, n: margin } };
  if (run(w.line.streak) >= 5) return { text: 'Los {me} ganan a los {them} y suman {n} victorias seguidas', vars: { ...vars, n: run(w.line.streak) } };
  const star = mine?.points;
  if (star && star.value >= 3 && star.names.length === 1) return { text: '{p} guía a los {me} ante los {them} con {n} puntos', vars: { ...vars, p: surname(star.names[0]), n: star.value } };
  if (margin === 1) return { text: 'Los {me} ganan a los {them} por un solo gol', vars };
  return { text: awayWon ? 'Los {me} ganan en la pista de los {them}' : 'Los {me} ganan en casa a los {them}', vars };
}

/** Goals per game, scored and against. */
export const perGame = (line: RealLine) => ({ gf: line.gf / (played(line) || 1), ga: line.ga / (played(line) || 1) });
