/** The preview of a game told as news: how each team comes into it, in a few sentences made from what your save knows. */
import { getLang, tx } from './i18n';
import { recall, trends } from './gamePlay';
import { nickname, teamByAbbr, type LeagueTeam } from './league';
import { leagueKey } from './leagueResults';
import { byPts, realLines, toRecord } from './realLeague';
import { OPENING_DAY, addDays, played, points, pointsPct, realResult, record, gameKey, shortDate, wlo, won, type Game, type Record3, type Schedule } from './schedule';
import { MIN_GAMES } from './headline';
import { ownCalendar } from './mySchedule';
import { placeText } from './preview';
import { progress } from './progress';
import type { Franchise, GamePreview, PreviewStat, Rec, Score } from './types';

/** How a team is doing lately. */
export type Mood = 'up' | 'down' | null;
export interface Played { game: Game; result: Score }
export interface TeamForm {
  /** Its last games in a row whose result is known, oldest first */
  games: Played[];
  /** They are real life's: your save does not have enough of this team */
  real: boolean;
  /** `games` go back to its first game of the season */
  whole: boolean;
}
export interface TeamStory { team?: LeagueTeam; abbr: string; title: string; last: Score[]; real: boolean; text: string }
export interface GameStory { lead: string; me: TeamStory; rival: TeamStory; /** What to add so that the rival's part is about your save */ missing: boolean }

/** Results of a rival your save needs before they say how it is doing. */
const ENOUGH = 3;

/** The last games in a row with a result, oldest first. */
export function lastOnes(games: Game[], resultOf: (g: Game) => Score | null | undefined): Played[] {
  const out: Played[] = [];
  for (let i = games.length - 1; i >= 0; i--) {
    const result = resultOf(games[i]);
    if (!result || result[0] === result[1]) break;
    out.unshift({ game: games[i], result });
  }
  return out;
}

/** Form of both teams before a game. `before`: your games before it, oldest first. */
export function teamForms(f: Franchise, s: Schedule, game: Game, me: string, before: Game[], resultOf: (g: Game) => Score | null): { mine: TeamForm; theirs: TeamForm } {
  const day = f.currentDate ?? OPENING_DAY;
  // Looking at a game further ahead, the ones in between are still to be played.
  const own = before.filter((g) => g.date < day || resultOf(g));
  const mine = lastOnes(own, resultOf);
  const flip = (r?: Score | null): Score | undefined => r ? [r[1], r[0], r[2]] : undefined;
  const saved = (g: Game): Score | undefined => {
    if (g.rival === me) { const x = before.find((y) => y.date === g.date); return flip(x && resultOf(x)); }
    const r = f.leagueResults?.[leagueKey({ date: g.date, away: g.away ? game.rival : g.rival, home: g.away ? g.rival : game.rival })];
    return g.away ? r : flip(r);
  };
  // From the second season on the app does not know the rival's schedule, so neither its last games in a row.
  if (ownCalendar(f)) return { mine: { games: mine, real: false, whole: mine.length === own.length }, theirs: { games: [], real: false, whole: false } };
  const its = (s[game.rival] ?? []).filter((g) => g.date < game.date);
  const past = its.filter((g) => g.date < day || saved(g));
  const theirs = lastOnes(past, saved);
  if (theirs.length >= Math.min(ENOUGH, past.length)) return { mine: { games: mine, real: false, whole: mine.length === own.length }, theirs: { games: theirs, real: false, whole: theirs.length === past.length } };
  const done = its.filter(realResult);
  return { mine: { games: mine, real: false, whole: mine.length === own.length }, theirs: { games: lastOnes(done, realResult), real: true, whole: true } };
}

interface Run { won: boolean; n: number }
/** The results in a row at the end, and the ones just before them. */
export function runs(list: Played[]): [Run, Run] {
  const count = (end: number): Run => {
    let n = 0;
    while (end - n >= 0 && won(list[end - n].result) === won(list[end].result)) n++;
    return { won: end >= 0 && won(list[end].result), n };
  };
  const last = count(list.length - 1);
  return [last, count(list.length - 1 - last.n)];
}

/** The longest stretch (6 to 10 games) with a single win or a single loss: [whether the odd one is a win, games]. */
function oddOne(list: Played[]): [boolean, number] | null {
  for (let n = Math.min(10, list.length); n >= 6; n--) {
    const wins = list.slice(-n).filter((x) => won(x.result)).length;
    if (wins === 1 || wins === n - 1) return [wins === 1, n];
  }
  return null;
}

const last10 = (list: Played[]) => { const by = new Map(list.slice(-10).map((x) => [x.game, x.result])); return record([...by.keys()], (g) => by.get(g)!); };

export function moodOf({ games }: TeamForm): Mood {
  if (!games.length) return null;
  const [run] = runs(games);
  if (run.n >= 3) return run.won ? 'up' : 'down';
  const odd = oddOne(games);
  if (odd) return odd[0] ? 'down' : 'up';
  const r = last10(games);
  return played(r) < 8 ? null : pointsPct(r) >= 0.7 ? 'up' : pointsPct(r) <= 0.3 ? 'down' : null;
}

/* Words ---------------------------------------------------------------------------- */

const WORDS = {
  es: ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
};
export const word = (n: number) => WORDS[getLang()][n] ?? String(n);
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const PLACES = {
  es: ['', 'líderes', 'segundos', 'terceros', 'cuartos', 'quintos', 'sextos', 'séptimos', 'octavos'],
  en: ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'],
};
/** A score that never breaks in two lines. */
export const score = (r: Score) => `${r[0]}\u2011${r[1]}${r[2] ? tx(', prór.', ', OT') : ''}`;
const CITIES_ES: Record<string, string> = { 'New York': 'Nueva York', 'New Jersey': 'Nueva Jersey', Philadelphia: 'Filadelfia' };
export const cityOf = (team: LeagueTeam | undefined, abbr: string) => {
  const city = team?.city === 'Vegas' ? 'Las Vegas' : team?.city ?? team?.name ?? abbr;
  return tx(CITIES_ES[city] ?? city, city);
};

/** The headline of a team's part. */
function titleOf(form: TeamForm): string {
  const { games } = form;
  if (!games.length) return form.whole ? tx('Empiezan la temporada', 'Their season starts here') : tx('Faltan sus últimos resultados', 'Their latest results are missing');
  const [run, prior] = runs(games);
  const odd = oddOne(games);
  if (odd && run.n < 5) return odd[0] ? tx(`Una victoria en ${word(odd[1])} partidos`, `One win in ${word(odd[1])} games`) : tx(`Solo una derrota en ${word(odd[1])} partidos`, `Just one loss in ${word(odd[1])} games`);
  if (run.won && run.n >= 2 && prior.n >= 3) return tx(`${cap(word(run.n))} victorias para salir del pozo`, `${cap(word(run.n))} wins to climb out of the hole`);
  if (run.n >= 2) return run.won ? tx(`${cap(word(run.n))} victorias seguidas`, `${cap(word(run.n))} wins in a row`) : tx(`${cap(word(run.n))} derrotas seguidas`, `${cap(word(run.n))} losses in a row`);
  if (prior.n >= 3) return run.won ? tx(`Fin a una racha de ${word(prior.n)} derrotas`, `A ${word(prior.n)}-game losing streak is over`) : tx(`Se acabó la racha de ${word(prior.n)} victorias`, `The ${word(prior.n)}-game winning streak is over`);
  if (games.length < 5) return run.won ? tx('Ganaron su último partido', 'They won their last game') : tx('Perdieron su último partido', 'They lost their last game');
  const r = last10(games);
  return pointsPct(r) >= 0.6 ? tx('En buen momento', 'In good form') : pointsPct(r) <= 0.4 ? tx('Les cuesta sumar', 'Short on points') : tx('Entre victorias y derrotas', 'Up and down');
}

/** Their last game, and whether they play two days in a row. */
function lastGame(f: Franchise, form: TeamForm, schedule: Game[], day: string): string {
  const name = (g: Game) => { const x = teamByAbbr(f, g.rival); return x ? nickname(x) : g.rival; };
  const where = (g: Game) => (g.away ? tx(`en ${cityOf(teamByAbbr(f, g.rival), g.rival)}`, `in ${cityOf(teamByAbbr(f, g.rival), g.rival)}`) : tx(`en casa ante los ${name(g)}`, `at home against the ${name(g)}`));
  const last = form.games[form.games.length - 1];
  const eve = schedule.find((g) => g.date === addDays(day, -1));
  const out: string[] = [];
  if (last && eve && last.game.date === eve.date) {
    return won(last.result)
      ? tx(`Ganaron ayer ${where(eve)} (${score(last.result)}) y juegan su segundo partido en dos días.`, `They won ${where(eve)} yesterday (${score(last.result)}) and play for the second day in a row.`)
      : tx(`Perdieron ayer ${where(eve)} (${score(last.result)}) y juegan su segundo partido en dos días.`, `They lost ${where(eve)} yesterday (${score(last.result)}) and play for the second day in a row.`);
  }
  if (last) {
    const [run, prior] = runs(form.games);
    const at = `${where(last.game)} (${score(last.result)})`;
    const on = form.real ? tx(` el ${shortDate(last.game.date)}`, ` on ${shortDate(last.game.date)}`) : '';
    if (run.won && run.n >= 2 && prior.n >= 3) out.push(tx(`Venían de ${word(prior.n)} derrotas seguidas y han ganado los ${word(run.n)} últimos partidos, el más reciente ${at}${on}.`, `They had lost ${word(prior.n)} in a row and have won their last ${word(run.n)}, the latest ${at}${on}.`));
    else out.push(won(last.result) ? tx(`Su último partido fue una victoria ${at}${on}.`, `Their last game was a win ${at}${on}.`) : tx(`Su último partido fue una derrota ${at}${on}.`, `Their last game was a loss ${at}${on}.`));
  }
  if (eve) out.push(tx(`Según el calendario jugaron ayer ${where(eve)}, así que sería su segundo partido en dos días.`, `By the schedule they played ${where(eve)} yesterday, so this would be their second game in two days.`));
  return out.join(' ');
}

interface Place { rank: number; size: number; division: string; pts: number }
/** Place in its division, once every team of it has played enough. */
export function placeOf(teams: LeagueTeam[], team: LeagueTeam | undefined, rows: (Record3 & { abbr: string; rw?: number })[]): Place | undefined {
  if (!team) return undefined;
  const own = teams.filter((x) => x.league === team.league && x.division === team.division);
  const list = rows.filter((r) => own.some((x) => x.abbr === r.abbr) && played(r) >= MIN_GAMES).sort(byPts);
  const at = list.findIndex((r) => r.abbr === team.abbr);
  return list.length < own.length || at < 0 ? undefined : { rank: at + 1, size: own.length, division: team.division, pts: points(list[at]) };
}
export const shortDivision = (d: string) => tx(d, ({ Atlántico: 'Atlantic', Metropolitana: 'Metropolitan', Pacífico: 'Pacific' } as Record<string, string>)[d] ?? d);
/** «División Pacífico» */
export const divisionName = (d: string) => tx(`División ${d}`, `${shortDivision(d)} Division`);
/** `pts`: false when the points are already said. */
export function placeLine(p: Place, real: boolean, pts = true): string {
  const last = p.rank === p.size;
  const div = divisionName(p.division);
  const text = tx(`${real ? 'en la vida real ' : ''}son ${last ? 'últimos' : PLACES.es[p.rank] ?? `${p.rank}.º`} de la ${div}${pts ? `, con ${p.pts} puntos` : ''}.`,
    `${real ? 'in real life ' : ''}they are ${last ? 'last' : PLACES.en[p.rank] ?? placeText(p.rank)} in the ${div}${pts ? `, with ${p.pts} points` : ''}.`);
  return cap(text);
}

/** The number of the game's own preview where they stand out the most, for good or bad. */
function statLine(p: GamePreview | undefined, side: 0 | 1): string {
  const all = (Object.entries(p?.stats ?? {}) as [PreviewStat, NonNullable<NonNullable<GamePreview['stats']>[PreviewStat]>][])
    .map(([key, pair]) => ({ key, ...pair[side] })).filter((x) => x.value && x.rank && (x.rank <= 8 || x.rank >= 25));
  const best = all.sort((a, b) => Math.abs(b.rank! - 16.5) - Math.abs(a.rank! - 16.5))[0];
  if (!best) return '';
  const { value: v } = best;
  const n = placeText(best.rank!);
  switch (best.key) {
    case 'goalsFor': return tx(`Marcan ${v} goles por partido, el ${n} mejor ataque de la liga.`, `They score ${v} goals per game, ${n} in the league.`);
    case 'goalsAgainst': return tx(`Encajan ${v} goles por partido, la ${n.replace('º', 'ª')} mejor defensa de la liga.`, `They allow ${v} goals per game, ${n} in the league.`);
    case 'powerPlay': return tx(`Aciertan el ${v} en superioridad, ${n} de la liga.`, `Their power play works ${v} of the time, ${n} in the league.`);
    default: return tx(`Aguantan el ${v} de las inferioridades, ${n} de la liga.`, `They kill ${v} of their penalties, ${n} in the league.`);
  }
}

function peopleLine(f: Franchise, team: LeagueTeam | undefined, mine: boolean, p: GamePreview | undefined): string[] {
  const out: string[] = [];
  const leader = p?.leaders?.[mine ? 0 : 1];
  if (leader?.name && leader.points) out.push(tx(`${leader.name} lidera al equipo con ${leader.points} puntos.`, `${leader.name} leads the team with ${leader.points} points.`));
  const hurt = f.players.filter((x) => x.injured && (mine ? !x.team : team && x.team === team.name)).sort((a, b) => b.overall - a.overall).slice(0, 2).map((x) => x.name);
  if (hurt.length) out.push(tx(`Baja por lesión: ${hurt.join(', ')}.`, `Out injured: ${hurt.join(', ')}.`));
  return out;
}

/** Home record if they play at home, away record if not, when it says something. */
function venueLine(form: TeamForm, home: boolean): string {
  const by = new Map(form.games.filter((x) => x.game.away !== home).map((x) => [x.game, x.result]));
  const r = record([...by.keys()], (g) => by.get(g)!);
  const pct = pointsPct(r);
  // Only the whole season says how they do at home or away.
  if (!form.whole || played(r) < 6 || (pct > 0.4 && pct < 0.6)) return '';
  const real = form.real ? tx(' en la vida real', ' in real life') : '';
  if (home) return pct >= 0.6 ? tx(`En casa son fuertes${real} (${wlo(r)}).`, `They are strong at home${real} (${wlo(r)}).`) : tx(`En casa les cuesta${real} (${wlo(r)}).`, `They struggle at home${real} (${wlo(r)}).`);
  return pct >= 0.6 ? tx(`Fuera de casa se manejan bien${real} (${wlo(r)}).`, `They travel well${real} (${wlo(r)}).`) : tx(`Fuera de casa les cuesta${real} (${wlo(r)}).`, `They struggle on the road${real} (${wlo(r)}).`);
}

/** The opening: how their last meeting went, and what sets this one apart. */
function leadOf(x: { f: Franchise; me: LeagueTeam; rival?: LeagueTeam; game: Game; first: boolean; /** The arena is already told */ venue?: boolean; met?: Played; forms: { mine: TeamForm; theirs: TeamForm } }): string {
  const { me, rival, game, met, forms } = x;
  const [mine, them] = [nickname(me), rival ? nickname(rival) : game.rival];
  const out: string[] = [];
  if (met) {
    const { game: g, result: r } = met;
    const [w, l] = won(r) ? [mine, them] : [them, mine];
    const city = g.away ? cityOf(rival, game.rival) : cityOf(me, me.abbr);
    const goals = score(won(r) ? r : [r[1], r[0], r[2]]);
    out.push(tx(`En su último duelo, el ${shortDate(g.date)} en ${city}, los ${w} ganaron a los ${l} (${goals}).`, `In their last meeting, on ${shortDate(g.date)} in ${city}, the ${w} beat the ${l} (${goals}).`));
    out.push(recall(x.f.gameStats?.[gameKey(g)], r, [mine, them]));
  } else if (x.first) out.push(tx(`Los ${mine} y los ${them} se ven por primera vez esta temporada.`, `The ${mine} and the ${them} meet for the first time this season.`));
  // Real life's form says nothing about how both compare in your save.
  const [a, b] = [moodOf(forms.mine), forms.theirs.real ? null : moodOf(forms.theirs)];
  if (a && b) out.push(a !== b ? tx('Los dos llegan con dinámicas opuestas.', 'They come in heading opposite ways.') : a === 'up' ? tx('Los dos llegan en racha.', 'Both come in hot.') : tx('Ninguno de los dos pasa por un buen momento.', 'Neither is going through a good spell.'));
  else if (game.arena && !x.venue) out.push(tx(`El partido se juega en el ${game.arena}.`, `The game is at ${game.arena}.`));
  if (!out.length) out.push(game.away ? tx(`Los ${mine} visitan a los ${them}.`, `The ${mine} visit the ${them}.`) : tx(`Los ${mine} reciben a los ${them}.`, `The ${mine} host the ${them}.`));
  return out.filter(Boolean).join(' ');
}

/** What your reports say of your last games: how the last one went, unless it is the one the opening tells, and what repeats itself. */
function recentPlay(f: Franchise, form: TeamForm, me: LeagueTeam, rival: string): string[] {
  const stats = (p: Played) => f.gameStats?.[gameKey(p.game)];
  const last = form.games[form.games.length - 1];
  if (!last) return [];
  const team = teamByAbbr(f, last.game.rival);
  return [
    last.game.rival === rival ? '' : recall(stats(last), last.result, [nickname(me), team ? nickname(team) : last.game.rival]),
    ...trends(form.games.map((p) => ({ score: p.result, stats: stats(p) })), word),
  ];
}

export function gameStory(f: Franchise, s: Schedule, x: {
  game: Game; me: LeagueTeam; rival?: LeagueTeam; teams: LeagueTeam[]; before: Game[]; resultOf: (g: Game) => Score | null;
  forms: { mine: TeamForm; theirs: TeamForm }; /** Your standings */ rows?: Record<string, Rec>; preview?: GamePreview; /** The arena is already told */ venue?: boolean;
}): GameStory {
  const { game, me, rival, forms, rows, preview, teams } = x;
  const own = rows && Object.entries(rows).map(([abbr, r]) => ({ abbr, ...toRecord(r) }));
  const today = f.currentDate ?? OPENING_DAY;
  const moves = progress(f, teams, rows, today);
  const story = (side: 'mine' | 'theirs'): TeamStory => {
    const mine = side === 'mine';
    const form = forms[side];
    const [team, abbr] = mine ? [me, me.abbr] : [rival, game.rival];
    const saved = own && placeOf(teams, team, own);
    const place = saved ?? (mine ? undefined : placeOf(teams, team, realLines(s, game.date)));
    const real = form.real && form.games.length > 0;
    // Without the rival's results, its standings say how it is doing in your save.
    const lately = !mine && (real || !form.games.length) ? moves.lately(abbr) : undefined;
    const title = lately && !real ? tx(`Un ${wlo(lately.record)} desde el ${shortDate(lately.date)}`, `${wlo(lately.record)} since ${shortDate(lately.date)}`) : titleOf(form);
    const climb = saved && moves.climb(abbr);
    const pace = moves.pace(abbr);
    return {
      team, abbr, real, last: form.games.slice(-5).map((g) => g.result),
      title: real ? tx(`En la vida real, ${title[0].toLowerCase()}${title.slice(1)}`, `In real life, ${title[0].toLowerCase()}${title.slice(1)}`) : title,
      text: [
        lastGame(f, form, s[abbr] ?? [], game.date),
        ...(mine ? recentPlay(f, form, me, game.rival) : []),
        lately && real ? tx(`En tu partida, desde el ${shortDate(lately.date)} llevan un ${wlo(lately.record)}.`, `In your save they are ${wlo(lately.record)} since ${shortDate(lately.date)}.`) : '',
        climb ? climb.text : place ? placeLine(place, !saved) : '',
        moves.playoffs(abbr)?.text ?? '',
        pace && !lately ? pace.text : '',
        venueLine(form, mine !== game.away),
        statLine(preview, mine ? 0 : 1),
        ...peopleLine(f, team, mine, preview),
      ].filter(Boolean).join(' '),
    };
  };
  const met = x.before.filter((g) => g.rival === game.rival);
  const known = met.filter((g) => x.resultOf(g));
  const last = known[known.length - 1];
  return {
    lead: leadOf({ f, me, rival, game, forms, venue: x.venue, first: !met.length, met: last && last === met.filter((g) => g.date < (f.currentDate ?? OPENING_DAY) || x.resultOf(g)).pop() ? { game: last, result: x.resultOf(last)! } : undefined }),
    me: story('mine'), rival: story('theirs'), missing: forms.theirs.games.length > 0 && (forms.theirs.real || !rows),
  };
}
