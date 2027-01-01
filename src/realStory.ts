/** The front page of the real league up to your day, as in the basketball app. The same stories as in your save, plus the ones that need the result of every real game: big nights, routs, runs at home and on the road, and goal difference. */
import { word } from './gameStory';
import { getLang, tx } from './i18n';
import { myTeam, nickname, teamByAbbr, teamsOf } from './league';
import { leagueKey } from './leagueResults';
import { leagueStory, type Fact, type LeagueStory } from './leagueStory';
import { surname, type LeadersFile } from './realGame';
import { byPts, realLines, realPower } from './realLeague';
import { compareWithReal } from './saveStandings';
import { addDays, gameKey, played, points, realResult, shortDate, wlo, won, type Game, type Schedule } from './schedule';
import type { Franchise, Rec, Score } from './types';

/** Days a big night or a rout is news. */
const RECENT = 7;
const ROUT = 5;
/** Wins in a row at home, or defeats in a row on the road, that are news. */
const VENUE = 6;
/** Games every team needs before its goal difference means something. */
const MARGIN = 15;
/** Points of the chart of places: with one for every week, a whole season does not fit on a phone. */
const TRACK_POINTS = 8;

type Night = { abbr: string; g: Game; score: number; title: string };

const score = (r: Score) => `${Math.max(r[0], r[1])}\u2011${Math.min(r[0], r[1])}`;
export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString(getLang() === 'es' ? 'es-ES' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** What a night is worth on the front page: hat tricks, five points or more, and the shutouts and walls of the goalies. */
function nightsOf(file: LeadersFile | null | undefined, s: Schedule, from: string, to: string): Night[] {
  const out: Night[] = [];
  for (const [date, away, home, ...sides] of file?.games ?? []) {
    if (date <= from || date > to) continue;
    sides.forEach(([scorers, pts, , goalie], i) => {
      const [abbr, rival] = i ? [home, away] : [away, home];
      const g = s[abbr]?.find((x) => x.date === date && x.rival === rival);
      if (!g) return;
      const add = (value: number, title: string) => out.push({ abbr, g, score: value, title });
      const top = scorers[0];
      if (top && top[1] >= 3) add(34 + 14 * (top[1] - 3), tx(`${surname(top[0])} marca ${word(top[1])} goles`, `${surname(top[0])} scores ${word(top[1])} goals`));
      // Two players level as the best of their team would make two headlines.
      if (pts && pts[0] >= 5 && pts.length === 2 && typeof pts[1] === 'string') add(40 + 6 * (pts[0] - 5), tx(`${surname(pts[1])} suma ${word(pts[0])} puntos`, `${surname(pts[1])} has ${word(pts[0])} points`));
      if (goalie) {
        const [who, saves, shots] = goalie;
        if (saves === shots && g.rivalGoals === 0 && saves >= 30) add(saves + 4, tx(`${surname(who)} para los ${saves} tiros`, `${surname(who)} stops all ${saves} shots`));
        else if (saves >= 45) add(saves - 8, tx(`${surname(who)} hace ${saves} paradas`, `${surname(who)} makes ${saves} saves`));
      }
    });
  }
  return out;
}

/** `day`: last day with results that counts. `mine`: the standings of your save, to compare your team. */
export function realLeagueStory(f: Franchise, schedule: Schedule, day: string, file?: LeadersFile | null, mine?: Record<string, Rec>): LeagueStory {
  const teams = teamsOf(f);
  const me = myTeam(f)?.abbr;
  const name = (abbr: string) => { const x = teamByAbbr(f, abbr); return x ? nickname(x) : abbr; };
  // Only what has been played by then, so that nothing later can be told.
  const s: Schedule = Object.fromEntries(teams.map((x) => [x.abbr, (schedule[x.abbr] ?? []).filter((g) => g.date <= day && realResult(g))]));
  const linesAt = (d: string) => realLines(s, addDays(d, 1)).sort(byPts);
  const rowsAt = (d: string): Record<string, Rec> => Object.fromEntries(linesAt(d).map((l) => [l.abbr, [l.w, l.l, l.otl]]));
  const lines = linesAt(day);
  const lineOf = Object.fromEntries(lines.map((l) => [l.abbr, l]));

  /* The real league as if it were a save whose standings and results you had noted every week ------ */
  const first = Object.values(s).reduce((min, l) => (l[0] && l[0].date < min ? l[0].date : min), day);
  const before: { date: string; rows: Record<string, Rec> }[] = [];
  for (let d = addDays(day, -7); d >= first; d = addDays(d, -7)) before.unshift({ date: d, rows: rowsAt(d) });
  const leagueResults: Record<string, Score> = {};
  for (const [abbr, games] of Object.entries(s)) for (const g of games) if (g.away) leagueResults[leagueKey({ date: g.date, away: abbr, home: g.rival })] = realResult(g)!;
  const rows = rowsAt(day);
  const real: Franchise = {
    ...f, currentDate: day, leagueResults,
    results: Object.fromEntries((me ? s[me] : []).map((g) => [gameKey(g), realResult(g)!])),
    saveStandings: { date: day, rows, sorted: true, before },
  };

  /* The best of the whole league, each told once ------------------------------------------------- */
  const wins = Object.entries(s).flatMap(([abbr, games]) => games.filter((g) => won(realResult(g)!)).map((g) => ({ abbr, g })));
  const from = addDays(day, -RECENT);
  const margin = (g: Game) => g.goals! - g.rivalGoals!;
  const widest = Math.max(0, ...wins.map(({ g }) => margin(g)));
  const rout = wins.filter(({ g }) => g.date > from && margin(g) >= ROUT).sort((a, b) => margin(b.g) - margin(a.g) || b.g.date.localeCompare(a.g.date))[0];
  const star = nightsOf(file, s, from, day).sort((a, b) => b.score - a.score || b.g.date.localeCompare(a.g.date))[0];
  // A big night that was also the rout of the week is a single story.
  const same = !!star && star.g === rout?.g;
  const record = tx('La mayor paliza de la temporada en la liga.', 'The widest win of the season in the league.');
  const diff = (abbr: string) => (lineOf[abbr].gf - lineOf[abbr].ga) / (played(lineOf[abbr]) || 1);
  const byDiff = lines.every((l) => played(l) >= MARGIN) ? lines.map((l) => l.abbr).sort((a, b) => diff(b) - diff(a)) : [];

  const facts = (abbr: string): Fact[] => {
    const out: Fact[] = [];
    const x = name(abbr);
    const list = s[abbr] ?? [];
    if (star?.abbr === abbr) {
      const { g } = star, r = realResult(g)!, [on, y] = [shortDate(g.date), name(g.rival)];
      out.push({ kind: 'star', up: true, score: star.score, titles: [star.title], text: (won(r)
        ? tx(`La noche de la semana: el ${on}, en la victoria ${score(r)} de los ${x} ante los ${y}.`, `The night of the week: on ${on}, as the ${x} beat the ${y} ${score(r)}.`)
        : tx(`La noche de la semana: el ${on}, aunque los ${x} perdieron ${score(r)} ante los ${y}.`, `The night of the week: on ${on}, though the ${x} lost ${score(r)} to the ${y}.`)) + (same && margin(g) === widest ? ` ${record}` : '') });
    }
    if (rout?.abbr === abbr && !same) {
      const { g } = rout, n = margin(g), top = n === widest, [on, y] = [shortDate(g.date), name(g.rival)];
      out.push({ kind: 'rout', up: true, score: 30 + 5 * (n - ROUT) + (top ? 6 : 0), titles: [tx(`Los ${x} arrollan a los ${y}`, `The ${x} crush the ${y}`)],
        text: tx(`Ganaron ${score(realResult(g)!)} el ${on}, `, `They won ${score(realResult(g)!)} on ${on}, `) + (top ? tx('la mayor paliza de la temporada en la liga.', 'the widest win of the season in the league.') : tx(`por ${word(n)} goles.`, `by ${word(n)} goals.`)) });
    }
    for (const away of [false, true]) {
      // At home the news is not losing; on the road, not winning.
      const there = list.filter((g) => g.away === away);
      let n = 0;
      while (n < there.length && won(realResult(there[there.length - 1 - n])!) !== away) n++;
      if (n < VENUE) continue;
      const stop = there[there.length - 1 - n];
      const since = stop ? shortDate(stop.date) : '';
      out.push({ kind: 'venue', up: !away, score: 22 + 2 * n,
        titles: [away ? tx(`Los ${x} no ganan fuera de casa`, `The ${x} cannot win on the road`) : tx(`Nadie gana en la pista de los ${x}`, `Nobody wins on the home ice of the ${x}`)],
        text: away
          ? tx(`Han perdido los ${word(n)} últimos partidos fuera${stop ? `: no ganan lejos de su pista desde el ${since}` : ''}.`, `They have lost their last ${word(n)} road games${stop ? `: no win away from home since ${since}` : ''}.`)
          : tx(`Han ganado los ${word(n)} últimos partidos en casa${stop ? `: no pierden allí desde el ${since}` : ''}.`, `They have won their last ${word(n)} home games${stop ? `: no defeat there since ${since}` : ''}.`) });
    }
    if (byDiff[0] === abbr) out.push({ kind: 'margin', up: true, score: 22, titles: [tx(`Nadie domina como los ${x}`, `Nobody dominates like the ${x}`)], text: tx(`Su diferencia de goles es la mejor de la liga: ${signed(diff(abbr))} por partido.`, `Their goal difference is the best in the league: ${signed(diff(abbr))} per game.`) });
    if (byDiff.length && byDiff[byDiff.length - 1] === abbr) out.push({ kind: 'margin', up: false, score: 20, titles: [tx(`Los ${x} lo pasan mal`, `The ${x} are having a hard time`)], text: tx(`Su diferencia de goles es la peor de la liga: ${signed(diff(abbr))} por partido.`, `Their goal difference is the worst in the league: ${signed(diff(abbr))} per game.`) });
    return out;
  };

  /** The game a run started after: «Su última derrota fue el 3 dic, 4-1 ante los Stars.» */
  const beforeRun = (abbr: string, n: number, up: boolean): string => {
    const list = s[abbr], stop = list[list.length - 1 - n];
    if (!stop) return up ? tx('Aún no han perdido esta temporada.', 'They have not lost yet this season.') : tx('Aún no han ganado esta temporada.', 'They have not won yet this season.');
    const [on, y, sc] = [shortDate(stop.date), name(stop.rival), score(realResult(stop)!)];
    return up ? tx(`Su última derrota fue el ${on}, ${sc} ante los ${y}.`, `Their last defeat was on ${on}, ${sc} against the ${y}.`) : tx(`Su última victoria fue el ${on}, ${sc} ante los ${y}.`, `Their last win was on ${on}, ${sc} against the ${y}.`);
  };

  const page = leagueStory(real, s, rows, {}, {
    facts, beforeRun,
    ranking: (d) => realPower(linesAt(d)),
    why: (abbr) => {
      const ten = lineOf[abbr].last10, whole = played(ten) === 10;
      return `${tx(`${signed(diff(abbr))} goles por partido`, `${signed(diff(abbr))} goals per game`)}, ${wlo(ten)}${whole ? tx(' en los 10 últimos', ' in the last 10') : ''}`;
    },
  });

  // After a handful of games the ranking jumps every night: its arrows would say nothing.
  if (page.young) {
    page.power = page.power.map(({ move: _, ...r }) => r);
    page.since = undefined;
  }
  page.tracks = page.tracks.map((x) => {
    const step = Math.ceil((x.dates.length - 1) / (TRACK_POINTS - 1)) || 1;
    const some = <T,>(list: T[]) => list.filter((_, i) => (list.length - 1 - i) % step === 0);
    return { ...x, dates: some(x.dates), teams: x.teams.map((y) => ({ ...y, places: some(y.places), pts: some(y.pts) })) };
  });

  // Your team, next to the one of your save after the same games.
  const own = me ? mine?.[me] : undefined;
  const cmp = own && compareWithReal(own, s[me!]);
  if (page.mine && cmp && !cmp.partial) {
    const has = points({ w: own[0], l: own[1], otl: own[2] ?? 0 }), n = Math.abs(cmp.diff), more = cmp.diff > 0;
    const pts = (k: number) => tx(k === 1 ? '1 punto' : `${k} puntos`, k === 1 ? '1 point' : `${k} points`);
    page.mine.text += ` ${n
      ? tx(`En tu partida suman ${pts(has)}, ${n} ${more ? 'más' : 'menos'} que en la vida real con los mismos partidos.`, `In your save they have ${pts(has)}, ${n} ${more ? 'more' : 'fewer'} than in real life after the same games.`)
      : tx(`En tu partida suman ${pts(has)}, los mismos que en la vida real con los mismos partidos.`, `In your save they have ${pts(has)}, the same as in real life after the same games.`)}`;
  }
  return page;
}
