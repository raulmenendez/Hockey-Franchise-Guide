/** The news of the playoffs: how your series stands, what each game changes and, when it goes well, who may come next. Only what your save knows. */
import { cap, cityOf, score, word } from './gameStory';
import { tx } from './i18n';
import { nickname, teamsOf, type LeagueTeam } from './league';
import type { Story } from './leagueStory';
import { isWhole, ownCalendar } from './mySchedule';
import { feedersOf, playoffHeadline, seriesAfter, type MyPlayoffs, type PlayoffSpot } from './myPlayoffs';
import { HOME_PATTERN, WINS, allSeries, homeIce, type Series } from './playoffs';
import { toRecord } from './realLeague';
import { gameKey, played, wlo, won, type Game, type Schedule } from './schedule';
import type { Franchise, PlayoffGame, Rec, Score } from './types';

export interface SeriesPart { title: string; text: string; /** The games of the series, yours first */ series?: Score[]; /** Teams it is about */ teams?: string[] }
export interface SeriesNews { lead: string; parts: SeriesPart[] }

type Rows = Record<string, Rec> | undefined;

const sc = (a: number, b: number) => `${a}\u2011${b}`;
const join = (list: string[], last = tx('y', 'and')) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${last} ${list[list.length - 1]}`);
const winsWord = (n: number) => tx(n === 1 ? 'una victoria' : `${word(n)} victorias`, n === 1 ? 'one win' : `${word(n)} wins`);

/** «la segunda ronda» */
function roundName(s: { round: number; league: Series['league'] }): string {
  if (s.round === 1) return tx('la primera ronda', 'the first round');
  if (s.round === 2) return tx('la segunda ronda', 'the second round');
  if (s.round === 3) return s.league === 'E' ? tx('la final del Este', 'the Eastern Conference Final') : tx('la final del Oeste', 'the Western Conference Final');
  return tx('la final de la Stanley Cup', 'the Stanley Cup Final');
}
/** «en la segunda ronda» */
const inRound = (s: Series) => `${tx('en', 'in')} ${roundName(s)}`;
/** What the winner of a series gets. */
const prize = (after?: Series) => (after ? tx(`pasar a ${roundName(after)}`, `reach ${roundName(after)}`) : tx('ganar la Stanley Cup', 'win the Stanley Cup'));

/** What it does by winning it. */
const gets = (after?: Series) => (after ? tx(`pasa a ${roundName(after)}`, `goes through to ${roundName(after)}`) : tx('gana la Stanley Cup', 'wins the Stanley Cup'));

/** Everything the texts of one save share. */
function teller(f: Franchise, p: MyPlayoffs, me: LeagueTeam, rows: Rows, schedule: Schedule) {
  const teams = teamsOf(f);
  const teamOf = (abbr: string) => teams.find((x) => x.abbr === abbr);
  const name = (abbr: string) => { const x = teamOf(abbr); return x ? nickname(x) : abbr; };
  const mine = nickname(me);

  /** The games with a rival in the regular season, when the result of all of them is known. */
  const duels = (abbr: string): string => {
    const games = schedule[me.abbr] ?? [];
    const met = games.filter((g) => g.rival === abbr);
    const results = met.map((g) => f.results?.[gameKey(g)]);
    if (!met.length || (ownCalendar(f) && !isWhole(games)) || results.some((r) => !r)) return '';
    const wins = results.filter((r) => won(r!)).length, n = met.length;
    if (n === 1) return wins ? tx(`Ganaron su único duelo de la temporada regular.`, 'They won their only meeting of the regular season.') : tx('Perdieron su único duelo de la temporada regular.', 'They lost their only meeting of the regular season.');
    return wins === n ? tx(`Ganaron sus ${word(n)} duelos de la temporada regular.`, `They won all ${word(n)} meetings of the regular season.`)
      : wins === 0 ? tx(`Perdieron sus ${word(n)} duelos de la temporada regular.`, `They lost all ${word(n)} meetings of the regular season.`)
      : tx(`Ganaron ${wins === 1 ? 'uno' : word(wins)} de sus ${word(n)} duelos de la temporada regular.`, `They won ${word(wins)} of their ${word(n)} meetings in the regular season.`);
  };
  const recordOf = (abbr: string) => { const r = rows?.[abbr]; const x = r && toRecord(r); return x && played(x) ? wlo(x).replace(/-/g, '\u2011') : undefined; };

  /** The score of a series between two others: «los Stars mandan 3-1 a los Wild» */
  const standing = (s: Series): string => {
    const [a, b, x, y] = s.x >= s.y ? [s.a!, s.b!, s.x, s.y] : [s.b!, s.a!, s.y, s.x];
    if (!(x + y)) return tx(`los ${name(a)} y los ${name(b)} aún no han empezado su serie`, `the ${name(a)} and the ${name(b)} have yet to start their series`);
    return x === y ? tx(`los ${name(a)} y los ${name(b)} van empatados ${sc(x, y)}`, `the ${name(a)} and the ${name(b)} are tied ${sc(x, y)}`)
      : tx(`los ${name(a)} mandan ${sc(x, y)} ante los ${name(b)}`, `the ${name(a)} lead the ${name(b)} ${sc(x, y)}`);
  };

  /** Who waits for the winner of your series; nothing in the Final. `through`: you are already there. */
  const nextRival = (s: Series, through: boolean): SeriesPart | undefined => {
    const after = seriesAfter(s, p.bracket);
    if (!after) return undefined;
    const known = [after.a, after.b].find((x) => x && x !== me.abbr);
    const open = known ? [] : feedersOf(after, p.bracket).filter((x) => x.key !== s.key);
    const teamsIn = known ? [known] : open.flatMap((x) => [x.a!, x.b!]);
    if (!teamsIn.length) return undefined;
    const where = roundName(after);
    const text: string[] = [];
    if (known) text.push(through ? tx(`En ${where} les tocan los ${name(known)}.`, `In ${where} they face the ${name(known)}.`) : tx(`Si pasan, en ${where} ya les esperan los ${name(known)}.`, `If they advance, the ${name(known)} are already waiting in ${where}.`));
    else if (open.length === 1) text.push(tx(`El rival en ${where} saldrá de otra serie: ${standing(open[0])}.`, `Their rival in ${where} will come from another series: ${standing(open[0])}.`));
    else text.push(tx(`El rival en ${where} saldrá de ${word(open.length)} series: ${join(open.map(standing))}.`, `Their rival in ${where} will come from ${word(open.length)} series: ${join(open.map(standing))}.`));
    // With more than two teams left it would be a list of numbers.
    if (teamsIn.length <= 2) {
      const with_ = teamsIn.map((abbr) => ({ abbr, rec: recordOf(abbr) })).filter((x) => x.rec);
      if (with_.length === 1) text.push(tx(`En la temporada regular, los ${name(with_[0].abbr)} hicieron ${with_[0].rec}.`, `In the regular season the ${name(with_[0].abbr)} went ${with_[0].rec}.`));
      else if (with_.length) text.push(tx(`En la temporada regular, los ${name(with_[0].abbr)} hicieron ${with_[0].rec} y los ${name(with_[1].abbr)}, ${with_[1].rec}.`, `In the regular season the ${name(with_[0].abbr)} went ${with_[0].rec} and the ${name(with_[1].abbr)}, ${with_[1].rec}.`));
      const ice = teamsIn.map((abbr) => homeIce({ ...after, a: me.abbr, b: abbr }, p.bracket, rows));
      const his = teamsIn.filter((_, i) => ice[i] === teamsIn[i]);
      if (ice.every((x) => x === me.abbr)) text.push(tx(`Los ${mine} ${known && through ? 'tienen' : 'tendrían'} la ventaja de pista.`, `The ${mine} ${known && through ? 'have' : 'would have'} home ice.`));
      else if (ice.every(Boolean)) text.push(his.length === teamsIn.length
        ? tx(`La ventaja de pista ${known && through ? 'es' : 'sería'} del rival.`, `Home ice ${known && through ? 'belongs' : 'would belong'} to the rival.`)
        : tx(`Los ${mine} solo tendrían la ventaja de pista ante los ${name(teamsIn.find((x) => !his.includes(x))!)}.`, `The ${mine} would only have home ice against the ${name(teamsIn.find((x) => !his.includes(x))!)}.`));
      if (known) text.push(duels(known));
    }
    const title = known ? through ? tx(`Siguiente rival: los ${name(known)}`, `Next rival: the ${name(known)}`) : tx(`Si pasan, esperan los ${name(known)}`, `If they advance, the ${name(known)} await`)
      : open.length === 1 ? tx(`Posible rival: ${name(open[0].a!)} o ${name(open[0].b!)}`, `Possible rival: ${name(open[0].a!)} or ${name(open[0].b!)}`)
      : tx('Los posibles rivales', 'The possible rivals');
    return { title, text: text.filter(Boolean).join(' '), teams: teamsIn.length <= 4 ? teamsIn : undefined };
  };

  /** How a series was won, for the way here: «a los Jets (4-2)» */
  const beaten = (abbr: string, before: number) => allSeries(p.bracket).filter((s) => s.round < before && s.winner === abbr)
    .map((s) => { const x = s.a === abbr; return tx(`a los ${name(x ? s.b! : s.a!)} (${sc(WINS, x ? s.y : s.x)})`, `the ${name(x ? s.b! : s.a!)} (${sc(WINS, x ? s.y : s.x)})`); });

  return { name, mine, teamOf, duels, recordOf, standing, nextRival, beaten };
}

/** What the games of a series say, yours first. */
function gamesText(games: PlayoffGame[], mine: string, over: boolean): string[] {
  const out: string[] = [];
  const n = games.length;
  if (n < 2) return out;
  const isWin = (g: PlayoffGame) => g.goals > g.rivalGoals;
  let run = 1;
  while (run < n && isWin(games[n - 1 - run]) === isWin(games[n - 1])) run++;
  // A sweep so far is already in the score.
  if (run >= 2 && run < n) out.push(isWin(games[n - 1]) ? tx(`Los ${mine} han ganado los ${word(run)} últimos.`, `The ${mine} have won the last ${word(run)}.`) : tx(`Los ${mine} han perdido los ${word(run)} últimos.`, `The ${mine} have lost the last ${word(run)}.`));
  if (n >= 3 && games.every((g) => isWin(g) === !g.away)) out.push(tx(`${over ? 'Siempre' : 'Hasta ahora siempre'} ha ganado el de casa.`, 'The home team has won every game.'));
  else if (n >= 3 && games.every((g) => isWin(g) === g.away)) out.push(tx('Siempre ha ganado el de fuera.', 'The road team has won every game.'));
  const ot = games.filter((g) => g.ot).length, tight = games.filter((g) => Math.abs(g.goals - g.rivalGoals) === 1).length;
  if (ot) out.push(tx(ot === 1 ? 'Uno de los partidos se decidió en la prórroga.' : `${cap(word(ot))} partidos se decidieron en la prórroga.`, `${cap(word(ot))} of the games went to overtime.`));
  else if (tight >= 2) out.push(tx(`${cap(word(tight))} partidos se decidieron por un solo gol.`, `${cap(word(tight))} of the games were decided by a single goal.`));
  const [a, b] = [games.reduce((s, g) => s + g.goals, 0), games.reduce((s, g) => s + g.rivalGoals, 0)];
  out.push(a === b ? tx(`En goles van igualados, ${sc(a, b)}.`, `They are level on goals, ${sc(a, b)}.`) : tx(`En goles van ${sc(a, b)}.`, `They have scored ${a} and allowed ${b}.`));
  return out;
}

/** What a preview says of a series that stands at w-l. */
function stakes(w: number, l: number, mine: string, them: string, s: Series, after: Series | undefined): string {
  const need = WINS - 1;
  const round = roundName(s);
  if (!w && !l) return tx(`Los ${mine} y los ${them} empiezan ${round}, al mejor de siete.`, `The ${mine} and the ${them} open ${round}, a best of seven.`);
  if (w === need && l === need) return tx(`La serie llega al séptimo partido: el que gane ${gets(after)} y el que pierda se va a casa.`, `The series goes to a seventh game: the winner ${gets(after)} and the loser goes home.`);
  if (w === need) return tx(`Los ${mine} mandan ${sc(w, l)} ${inRound(s)} y pueden cerrarla en este partido: les falta una victoria para ${prize(after)}.`, `The ${mine} lead ${sc(w, l)} ${inRound(s)} and can close it out in this game: they are one win away from ${after ? roundName(after) : 'the title'}.`);
  if (l === need) return tx(`Los ${mine} pierden ${sc(w, l)} ${inRound(s)} y no les queda margen: otra derrota acaba con su temporada.`, `The ${mine} trail ${sc(w, l)} ${inRound(s)} with no margin left: one more loss ends their season.`);
  if (w === l) return w === 2 ? tx(`${cap(round)} está empatada ${sc(w, l)}: el que gane este partido se queda a una victoria de ${prize(after)}.`, `${cap(round)} is tied ${sc(w, l)}: whoever wins this game is one win away.`)
    : tx(`${cap(round)} está empatada ${sc(w, l)} y este partido vuelve a poner a uno por delante.`, `${cap(round)} is tied ${sc(w, l)} and this game puts one of them back in front.`);
  const [up, down] = [sc(w + 1, l), sc(w, l + 1)];
  if (w > l) return tx(`Los ${mine} mandan ${sc(w, l)} ${inRound(s)}. ${w === 2 ? 'Si ganan, se quedan a una victoria de cerrar la serie' : `Si ganan, se ponen ${up}`}; si pierden, ${w === l + 1 ? `los ${them} empatan` : `la serie se queda ${down}`}.`, `The ${mine} lead ${sc(w, l)} ${inRound(s)}. ${w === 2 ? 'A win leaves them one away from closing the series' : `A win makes it ${up}`}; with a loss ${w === l + 1 ? `the ${them} draw level` : `it is ${down}`}.`);
  return tx(`Los ${mine} van por detrás ${inRound(s)} (${sc(w, l)}). Si ganan, ${w + 1 === l ? 'empatan la serie' : `la dejan ${up}`}; si pierden, ${l === 2 ? 'se quedan a una derrota de irse a casa' : `se ponen ${down}`}.`, `The ${mine} trail ${inRound(s)} (${sc(w, l)}). A win ${w + 1 === l ? 'ties the series' : `makes it ${up}`}; a loss ${l === 2 ? 'leaves them one away from going home' : `makes it ${down}`}.`);
}

/** The news of a playoff game: its preview, or its report once you note the result. */
export function seriesNews(f: Franchise, p: MyPlayoffs, x: { game: Game; spot: PlayoffSpot; result: Score | null; me: LeagueTeam; rows?: Rows; schedule: Schedule }): SeriesNews {
  const { game, spot, result: r, me, rows } = x;
  const s = spot.series;
  const say = teller(f, p, me, rows, x.schedule);
  const { mine, name } = say;
  const them = name(game.rival);
  const after = seriesAfter(s, p.bracket);
  const view = p.viewOf(s);
  // Only when every game was noted, and not just the score of the series.
  const known = view.played.length === view.score[0] + view.score[1];
  const upTo = known ? view.played.filter((g) => (r ? g.date <= game.date : true)) : [];
  const chips = upTo.map((g) => [g.goals, g.rivalGoals, ...(g.ot ? [1] : [])] as Score);
  const latest = !p.games.some((g) => g.date > game.date && p.results[gameKey(g)]);
  const [w, l] = r ? (won(r) ? [spot.before[0] + 1, spot.before[1]] : [spot.before[0], spot.before[1] + 1]) : spot.before;
  const over = w >= WINS || l >= WINS;

  /* The opening. */
  let lead: string;
  if (r) {
    const win = won(r);
    const place = game.away ? tx(`en ${cityOf(say.teamOf(game.rival), game.rival)}`, `in ${cityOf(say.teamOf(game.rival), game.rival)}`) : tx('en casa', 'at home');
    const ot = r[2] ? tx(' en la prórroga', ' in overtime') : '';
    const what = win ? tx(`Los ${mine} ganaron a los ${them} ${place}${ot} (${score([r[0], r[1]])})`, `The ${mine} beat the ${them} ${place}${ot} (${score([r[0], r[1]])})`)
      : tx(`Los ${mine} perdieron ante los ${them} ${place}${ot} (${score([r[0], r[1]])})`, `The ${mine} lost to the ${them} ${place}${ot} (${score([r[0], r[1]])})`);
    const then = w >= WINS ? after ? tx(`cierran la serie por ${sc(w, l)}: pasan a ${roundName(after)}`, `close out the series ${sc(w, l)}: they are through to ${roundName(after)}`) : tx(`son campeones: ganan la final por ${sc(w, l)} y levantan la Stanley Cup`, `are champions: they take the Final ${sc(w, l)} and lift the Stanley Cup`)
      : l >= WINS ? tx(`quedan eliminados ${inRound(s)} (${sc(w, l)}). Su temporada acaba aquí`, `are out ${inRound(s)}, ${sc(w, l)}. Their season ends here`)
      : w === l ? tx(`la serie queda empatada ${sc(w, l)}`, `the series is tied ${sc(w, l)}`)
      : w > l ? tx(`mandan ${sc(w, l)} ${inRound(s)}`, `lead ${sc(w, l)} ${inRound(s)}`) : tx(`van por detrás ${inRound(s)}, ${sc(w, l)}`, `trail ${inRound(s)}, ${sc(w, l)}`);
    lead = `${what} ${tx('y', 'and')} ${then}.`;
  } else lead = stakes(w, l, mine, them, s, after);

  /* The series. */
  const series = gamesText(upTo, mine, over);
  if (!over) {
    if (r && w >= l) {
      if (w === WINS - 1 && l === WINS - 1) series.push(tx('Todo se decide en el séptimo.', 'It all comes down to the seventh.'));
      else if (w === WINS - 1) series.push(tx(`Les falta una victoria para ${prize(after)}.`, `They need one more win to ${prize(after)}.`));
      else series.push(tx(`Les faltan ${winsWord(WINS - w)} para ${prize(after)}.`, `They need ${winsWord(WINS - w)} to ${prize(after)}.`));
    }
    if (l > w && WINS - w >= 2) {
      const [need, left] = [WINS - w, HOME_PATTERN.length - w - l];
      series.push(need === left ? tx(`Para darle la vuelta necesitan ganar los ${word(need)} que quedan.`, `To turn it around they must win all ${word(need)} left.`)
        : tx(`Para darle la vuelta necesitan ganar ${word(need)} de los próximos ${word(left)}.`, `To turn it around they must win ${word(need)} of the next ${word(left)}.`));
    }
    const next = view.home[w + l], seventh = view.home[HOME_PATTERN.length - 1];
    if (r && latest && next !== undefined) series.push(next ? tx('El próximo partido se juega en casa.', 'The next game is at home.') : tx(`El próximo partido se juega en ${cityOf(say.teamOf(game.rival), game.rival)}.`, `The next game is in ${cityOf(say.teamOf(game.rival), game.rival)}.`));
    if (w + l < HOME_PATTERN.length - 1 && seventh !== undefined) series.push(seventh ? tx('Un séptimo partido sería en casa.', 'A seventh game would be at home.') : tx(`Un séptimo partido sería en ${cityOf(say.teamOf(game.rival), game.rival)}.`, `A seventh game would be in ${cityOf(say.teamOf(game.rival), game.rival)}.`));
  }
  const parts: SeriesPart[] = [{
    title: over ? tx(`La serie acaba ${sc(w, l)}`, `The series ends ${sc(w, l)}`) : w + l ? tx(`La serie va ${sc(w, l)}`, `The series stands ${sc(w, l)}`) : tx('La serie', 'The series'),
    text: series.join(' '), series: chips.length ? chips : undefined,
  }];

  /* Who may come next, when it goes well. The other series are today's: not for an old game. */
  if (latest && l < WINS && (w > l || w === WINS - 1)) {
    const next = say.nextRival(s, w >= WINS);
    if (next) parts.push(next);
  }

  /* What came before the series. */
  if (!r && w + l === 0) {
    const text: string[] = [];
    if (s.round > 1) {
      const [a, b] = [say.beaten(me.abbr, s.round), say.beaten(game.rival, s.round)];
      if (a.length) text.push(tx(`Los ${mine} han eliminado ${join(a)}.`, `The ${mine} have knocked out ${join(a)}.`));
      if (b.length) text.push(tx(`Los ${them} vienen de dejar fuera ${join(b)}.`, `The ${them} have knocked out ${join(b)}.`));
    }
    const [a, b] = [say.recordOf(me.abbr), say.recordOf(game.rival)];
    if (a && b) text.push(tx(`En la temporada regular, los ${mine} hicieron ${a} y los ${them}, ${b}.`, `In the regular season the ${mine} went ${a} and the ${them}, ${b}.`));
    text.push(say.duels(game.rival));
    parts.push({ title: tx('Cómo llegan', 'How they got here'), text: text.filter(Boolean).join(' ') });
  }
  return { lead, parts: parts.filter((x) => x.text || x.series) };
}

/** Points a series deserves on the front page. */
function weight(s: Series, upset: boolean): number {
  const [hi, lo] = [Math.max(s.x, s.y), Math.min(s.x, s.y)];
  if (s.winner) return (upset ? 85 : 60) + (lo === 0 ? 10 : 0) + s.round;
  if (hi === WINS - 1) return (lo === WINS - 1 ? 95 : upset ? 80 : 65) + s.round;
  return 30 + hi * 5 + (upset ? 10 : 0) + s.round;
}

export interface PlayoffPage { /** Yours, or the best of the others */ lead?: Story; /** Who may come next */ next?: Story & { teams?: string[] }; more: Story[]; /** Series still to start */ waiting: [string, string][] }

/** The front page in the playoffs; nothing until it is known who plays whom. */
export function playoffPage(f: Franchise, p: MyPlayoffs, me: LeagueTeam, rows: Rows, schedule: Schedule): PlayoffPage | undefined {
  const { bracket: b, run } = p;
  const all = allSeries(b).filter((s) => s.a && s.b);
  if (!all.length) return undefined;
  const say = teller(f, p, me, rows, schedule);
  const { mine, name } = say;
  const s = run.series;
  const alive = run.stage === 'playing' || run.stage === 'waiting';

  let own: Story | undefined;
  let next: PlayoffPage['next'];
  if (s && run.view) {
    const { view } = run;
    const spot: PlayoffSpot = { series: s, n: view.score[0] + view.score[1] + 1, before: view.score };
    const after = seriesAfter(s, b);
    const past = say.beaten(me.abbr, s.round);
    const known = view.played.length === view.score[0] + view.score[1];
    const news = known ? gamesText(view.played, mine, !!s.winner).slice(0, 2) : [];
    if (run.stage === 'playing') own = {
      abbr: me.abbr, title: playoffHeadline({ me: mine, them: name(view.rival), spot, result: null, away: !!view.next?.game.away }),
      text: [stakes(...view.score, mine, name(view.rival), s, after), ...news].join(' '),
    };
    else if (run.stage === 'champion') own = {
      abbr: me.abbr, title: tx(`¡Los ${mine} ganan la Stanley Cup!`, `The ${mine} win the Stanley Cup!`),
      text: tx(`Ganan la final a los ${name(view.rival)} por ${sc(...view.score)}. En el camino dejaron fuera ${join(past)}.`, `They beat the ${name(view.rival)} ${sc(...view.score)} in the Final. On the way they knocked out ${join(past)}.`),
    };
    else own = {
      abbr: me.abbr, title: tx(`Los ${mine} se despiden ${inRound(s)}`, `The ${mine} go out ${inRound(s)}`),
      text: [tx(`Caen ante los ${name(view.rival)}: la serie acaba ${sc(...view.score)}.`, `They lose to the ${name(view.rival)}: the series ends ${sc(...view.score)}.`), past.length ? tx(`Antes habían eliminado ${join(past)}.`, `They had knocked out ${join(past)}.`) : ''].filter(Boolean).join(' '),
    };
    if (run.stage === 'playing' && (view.score[0] > view.score[1] || view.score[0] === WINS - 1)) {
      const part = say.nextRival(s, false);
      if (part) next = { abbr: part.teams?.[0] ?? me.abbr, ...part };
    }
  } else if (run.stage === 'waiting' && s) {
    const from = allSeries(b).filter((x) => x.winner === me.abbr).sort((x, y) => y.round - x.round)[0];
    const past = say.beaten(me.abbr, s.round);
    own = { abbr: me.abbr, title: tx(`Los ${mine}, a la espera de rival en ${roundName(s)}`, `The ${mine} await their rival in ${roundName(s)}`), text: tx(`Ya han eliminado ${join(past)}.`, `They have already knocked out ${join(past)}.`) };
    const part = from && say.nextRival(from, true);
    if (part) next = { abbr: part.teams?.[0] ?? me.abbr, ...part };
  }

  // The others: the ones being played and the ones just over, until their winner starts the next one.
  const feeders = new Set(alive ? run.feeders.map((x) => x.key) : []);
  const started = (x: Series) => x.x + x.y > 0;
  // The only series your next rival can come from is already told there.
  const told = next && run.feeders.length === 1 ? run.feeders[0].key : undefined;
  const others = all.filter((x) => x.key !== s?.key && x.key !== told && started(x) && !(x.winner && (x.winner === me.abbr || (seriesAfter(x, b) && started(seriesAfter(x, b)!)))));
  const stories = others.map((x) => {
    const [a, z, hi, lo] = x.x >= x.y ? [x.a!, x.b!, x.x, x.y] : [x.b!, x.a!, x.y, x.x];
    const [A, Z] = [name(a), name(z)];
    const ice = homeIce(x, b, rows);
    const upset = !!ice && hi > lo && ice === z;
    const after = seriesAfter(x, b);
    const title = x.winner ? !after ? tx(`Los ${A} ganan la Stanley Cup`, `The ${A} win the Stanley Cup`) : lo === 0 ? tx(`Los ${A} barren a los ${Z}`, `The ${A} sweep the ${Z}`) : upset ? tx(`Sorpresa: los ${A} eliminan a los ${Z}`, `Upset: the ${A} knock out the ${Z}`) : tx(`Los ${A} dejan fuera a los ${Z}`, `The ${A} knock out the ${Z}`)
      : lo === WINS - 1 ? tx(`${A} y ${Z} se lo juegan en el séptimo`, `${A} and ${Z} go to a seventh game`)
      : hi === WINS - 1 ? tx(`Los ${Z}, contra las cuerdas ante los ${A}`, `The ${Z} are on the ropes against the ${A}`)
      : hi === lo ? tx(`${A} y ${Z}, empatados ${sc(hi, lo)}`, `${A} and ${Z}, tied ${sc(hi, lo)}`)
      : upset ? tx(`Los ${A} asustan a los ${Z}`, `The ${A} are giving the ${Z} a scare`) : tx(`Los ${A} toman ventaja ante los ${Z}`, `The ${A} take the lead over the ${Z}`);
    const round = inRound(x);
    const text = [
      x.winner ? tx(`Ganan la serie por ${sc(hi, lo)} ${round}.`, `They win the series ${sc(hi, lo)} ${round}.`)
        : hi === WINS - 1 && lo < hi ? tx(`Los ${A} mandan ${sc(hi, lo)} ${round} y necesitan una victoria más.`, `The ${A} lead ${sc(hi, lo)} ${round} and need one more win.`)
        : hi === lo ? cap(tx(`${round}, el que gane el próximo partido ${hi === WINS - 1 ? gets(after) : 'se pone por delante'}.`, `${round}, the winner of the next game ${hi === WINS - 1 ? gets(after) : 'takes the lead'}.`))
        : tx(`Mandan ${sc(hi, lo)} ${round}.`, `They lead ${sc(hi, lo)} ${round}.`),
      upset ? tx(`Los ${Z} tenían la ventaja de pista.`, `The ${Z} had home ice.`) : '',
      feeders.has(x.key) && !next ? tx(`De aquí puede salir el próximo rival de los ${mine}.`, `The next rival of the ${mine} may come from here.`) : '',
    ].filter(Boolean).join(' ');
    return { abbr: a, title, text, score: weight(x, upset) };
  }).sort((x, y) => y.score - x.score);
  const lead = own ?? stories.shift();
  return { lead, next, more: stories.map(({ abbr, title, text }) => ({ abbr, title, text })), waiting: all.filter((x) => x.key !== s?.key && !started(x)).map((x) => [x.a!, x.b!]) };
}
