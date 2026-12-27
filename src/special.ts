/** The games that are more than another one: what a win or a loss changes in the standings, the rivalries, and how the season series goes. */
import { shortDivision, word } from './gameStory';
import { tx } from './i18n';
import { myTeam, nickname, teamsOf, type LeagueTeam } from './league';
import { isWhole, ownCalendar } from './mySchedule';
import { rowsAfter } from './progress';
import { byPts, conferencePlaces, toRecord } from './realLeague';
import { GAMES, OPENING_DAY, addDays, gameKey, played, points, shortDate, won, type Game, type Schedule } from './schedule';
import type { Franchise, Rec, Score } from './types';

type Rows = Record<string, Rec>;
type Kind = 'clinch' | 'eliminated' | 'in' | 'out' | 'first' | 'dethroned' | 'leaders' | 'direct' | 'race' | 'rematch' | 'rivalry' | 'decider' | 'revenge' | 'venue';
interface Reason { kind: Kind; /** On the strip of the game */ label: string; title: string; text: string; /** The headline of the game */ headline?: string }
export interface SpecialGame {
  labels: string[];
  title: string;
  text: string;
  headline?: string;
  /** The headline is what the result changes in the standings: nothing says more about the game */
  strong: boolean;
  /** The game is not at the usual arena, and the text says so */
  venue: boolean;
  /** The text says how the season series goes */
  series: boolean;
}

/** Games every team of the conference needs before its places mean something. */
const SETTLED = 10;
/** Days after which standings no longer say what a game changes. */
const FRESH = 10;
/** Two wins: the most that separates two direct rivals. */
const CLOSE = 4;
/** Defeats in a row against a rival, with no win this season, that leave a score to settle. */
const GRUDGE = 3;
/** Reasons told in full; the others would only make it longer. */
const TOLD = 3;

/** Rivalries of the league with their own name, or without one: the current ones of Wikipedia's «List of NHL rivalries», and the two great ones of the Red Wings. */
const RIVALRIES: [string, string, es?: string, en?: string][] = [
  ['FLA', 'TBL', 'la Batalla de Florida', 'the Battle of Florida'], ['OTT', 'TOR', 'la Batalla de Ontario', 'the Battle of Ontario'],
  ['NYI', 'NYR', 'la Batalla de Nueva York', 'the Battle of New York'], ['PHI', 'PIT', 'la Batalla de Pensilvania', 'the Battle of Pennsylvania'],
  ['NJD', 'NYR', 'la Batalla del río Hudson', 'the Battle of the Hudson River'], ['CGY', 'EDM', 'la Batalla de Alberta', 'the Battle of Alberta'],
  ['ANA', 'LAK', 'el Freeway Face-Off', 'the Freeway Face-Off'],
  ['BOS', 'MTL'], ['BOS', 'TOR'], ['BUF', 'TOR'], ['DET', 'TOR'], ['MTL', 'OTT'], ['MTL', 'TOR'], ['NJD', 'PHI'], ['NYI', 'PHI'], ['NYI', 'WSH'], ['NYR', 'PHI'],
  ['NYR', 'PIT'], ['NYR', 'WSH'], ['PHI', 'WSH'], ['PIT', 'WSH'], ['BOS', 'NYR'], ['BOS', 'PHI'], ['CHI', 'MIN'], ['CHI', 'STL'], ['ANA', 'SJS'], ['CGY', 'VAN'],
  ['EDM', 'LAK'], ['LAK', 'SJS'], ['LAK', 'VGK'], ['SJS', 'VGK'], ['CHI', 'DET'], ['COL', 'DET'],
];

const pts = (n: number) => tx(n === 1 ? 'un punto' : `${n} puntos`, n === 1 ? 'one point' : `${n} points`);
const slot = (r: Score) => (won(r) ? 0 : r[2] ? 2 : 1);
/** The rows with one more result of a team, or one fewer. */
const add = (rows: Rows, abbr: string, i: 0 | 1 | 2, by = 1): Rows => ({ ...rows, [abbr]: rows[abbr].map((n, k) => (k === i ? n + by : n)) as Rec });

/** What the standings of a day say about a conference. In a tie on points and games `edge` goes ahead (1) or behind (−1). */
function tableOf(rows: Rows, teams: LeagueTeam[], me: LeagueTeam, edge: 0 | 1 | -1 = 0) {
  const lines = Object.entries(rows).filter(([abbr]) => teams.some((x) => x.abbr === abbr && x.league === me.league)).map(([abbr, r]) => ({ abbr, ...toRecord(r) }));
  // The app does not know the wins in regulation that settle a tie: only what is true either way is said.
  if (edge) lines.sort((a, b) => edge * (Number(b.abbr === me.abbr) - Number(a.abbr === me.abbr)));
  const { divisions, wild } = conferencePlaces(lines, teams, me.league);
  const division = lines.filter((r) => teams.some((x) => x.abbr === r.abbr && x.division === me.division)).sort(byPts);
  return { inside: divisions.flat().includes(me.abbr) || wild.includes(me.abbr), wild: !divisions.flat().includes(me.abbr), rank: division.findIndex((r) => r.abbr === me.abbr) + 1 };
}

/** Whether a team already has its playoff place for sure, or can no longer get one. */
function settledPlace(rows: Rows, teams: LeagueTeam[], me: LeagueTeam): 'in' | 'out' | undefined {
  const line = (abbr: string) => { const r = toRecord(rows[abbr]); return { now: points(r), most: points(r) + 2 * Math.max(0, GAMES - played(r)) }; };
  const mine = line(me.abbr);
  const others = teams.filter((x) => x.league === me.league && x.abbr !== me.abbr);
  // Left out: three of its division ahead, and two more of those outside the first three of each division.
  const out = (ahead: LeagueTeam[]) => {
    const own = ahead.filter((x) => x.division === me.division).length;
    return own >= 3 && own - 3 + Math.max(0, ahead.length - own - 3) >= 2;
  };
  if (!out(others.filter((x) => line(x.abbr).most >= mine.now))) return 'in';
  return out(others.filter((x) => line(x.abbr).now > mine.most)) ? 'out' : undefined;
}

interface Input { game: Game; me: LeagueTeam; rival?: LeagueTeam; /** Your games of the season, oldest first */ games: Game[]; resultOf: (g: Game) => Score | null; /** Your standings today */ rows?: Rows }

/** The standings right before a game, when the app knows them and they are recent. */
function rowsBefore(f: Franchise, { game, me, games, resultOf, rows }: Input): { rows: Rows; date: string } | undefined {
  const result = resultOf(game);
  const snap = f.saveStandings?.date;
  if (!result) {
    // With games to play in between, nobody knows how things will stand.
    const today = f.currentDate ?? OPENING_DAY;
    const next = games.find((g) => g.date >= today && !resultOf(g));
    return rows && snap && next === game && game.date <= addDays(snap, FRESH) ? { rows, date: snap } : undefined;
  }
  const latest = !games.some((g) => g.date > game.date && resultOf(g));
  const whole = !ownCalendar(f) || isWhole(games);
  const then = latest ? rows && snap ? { rows, date: snap } : undefined : whole ? rowsAfter(f, me.abbr, games.indexOf(game) + 1) : undefined;
  if (!then || then.date < addDays(game.date, -FRESH) || then.date > addDays(game.date, FRESH) || !then.rows[me.abbr] || !then.rows[game.rival]) return undefined;
  const flip: Score = [result[1], result[0], result[2]];
  const before = add(add(then.rows, me.abbr, slot(result), -1), game.rival, slot(flip), -1);
  return [me.abbr, game.rival].some((x) => before[x].some((n) => n < 0)) ? undefined : { rows: before, date: then.date };
}

/** «La serie de la temporada va 2-1 para los Oilers.» After the game, with it. */
function seriesLine(f: Franchise, { game, games, resultOf }: Input, mine: string, them: string): { text: string; decides: boolean; lost: number } {
  const met = games.filter((g) => g.rival === game.rival);
  const before = met.filter((g) => g.date < game.date);
  const result = resultOf(game);
  const known = !ownCalendar(f) || isWhole(games);
  if (!known || before.some((g) => !resultOf(g))) return { text: '', decides: false, lost: 0 };
  const done = result ? [...before, game] : before;
  const w = done.filter((g) => won(resultOf(g)!)).length, l = done.length - w;
  const last = before.length === met.length - 1;
  const wins = before.filter((g) => won(resultOf(g)!)).length;
  const decides = last && before.length > 0 && before.length === 2 * wins;
  const lost = wins === 0 ? before.length : 0;
  if (!done.length) return { text: met.length > 1 ? tx(`Es el primero de los ${word(met.length)} duelos entre los dos esta temporada.`, `It is the first of their ${word(met.length)} meetings this season.`) : tx('Es su único duelo de la temporada.', 'It is their only meeting of the season.'), decides, lost };
  const sc = `${Math.max(w, l)}\u2011${Math.min(w, l)}`;
  const leader = w > l ? mine : them;
  if (result) {
    return { decides, lost, text: last
      ? w === l ? tx(`La serie de la temporada acaba empatada ${sc}.`, `The season series ends level at ${sc}.`) : tx(`La serie de la temporada acaba ${sc} para los ${leader}.`, `The ${leader} win the season series ${sc}.`)
      : w === l ? tx(`La serie de la temporada queda empatada ${sc}.`, `The season series is level at ${sc}.`) : tx(`La serie de la temporada queda ${sc} para los ${leader}.`, `The ${leader} lead the season series ${sc}.`) };
  }
  const end = last ? tx(' y este es el último duelo', ', and this is their last meeting') : '';
  return { decides, lost, text: w === l ? tx(`La serie de la temporada está empatada ${sc}${end}.`, `The season series is level at ${sc}${end}.`) : tx(`La serie de la temporada va ${sc} para los ${leader}${end}.`, `The ${leader} lead the season series ${sc}${end}.`) };
}

/** What a game changes in the standings, before it is played or once it is. */
function stakes(before: Rows, teams: LeagueTeam[], me: LeagueTeam, rival: LeagueTeam, result: Score | null): Reason[] {
  const [mine, them] = [nickname(me), nickname(rival)];
  const win = add(add(before, me.abbr, 0), rival.abbr, 2);
  const loss = add(add(before, me.abbr, 1), rival.abbr, 0);
  const real = result && add(add(before, me.abbr, slot(result)), rival.abbr, slot([result[1], result[0], result[2]]));
  const now = tableOf(before, teams, me);
  const [up, down] = [tableOf(win, teams, me, -1), tableOf(loss, teams, me, 1)];
  const after = real ? tableOf(real, teams, me) : undefined;
  const goal = result && won(result);
  const have = pts(points(toRecord(before[me.abbr])));
  const div = tx(`División ${shortDivision(me.division)}`, `${shortDivision(me.division)} Division`);
  const out: Reason[] = [];
  const place = settledPlace(before, teams, me);
  const label = tx('Playoffs en juego', 'Playoffs at stake');

  if (!place && settledPlace(win, teams, me) === 'in') {
    const did = real && settledPlace(real, teams, me) === 'in';
    if (!real) out.push({ kind: 'clinch', label, title: tx('Una victoria vale los playoffs', 'A win is worth the playoffs'), text: tx('Si ganan, se clasifican matemáticamente para los playoffs.', 'If they win, they clinch a playoff spot.'), headline: tx(`Los ${mine}, a una victoria de los playoffs`, `The ${mine} are one win away from the playoffs`) });
    else if (did) out.push({ kind: 'clinch', label, title: tx('Clasificados para los playoffs', 'Into the playoffs'), text: tx('Ya nadie puede quitarles su plaza de playoffs.', 'Nobody can take their playoff spot away now.'), headline: goal ? tx(`Los ${mine} ganan a los ${them} y ya están en los playoffs`, `The ${mine} beat the ${them} and clinch a playoff spot`) : undefined });
    else out.push({ kind: 'clinch', label, title: tx('La clasificación tendrá que esperar', 'The playoffs will have to wait'), text: tx('Una victoria les habría asegurado los playoffs.', 'A win would have clinched a playoff spot.') });
  } else if (!place && settledPlace(loss, teams, me) === 'out') {
    if (!real) out.push({ kind: 'eliminated', label, title: tx('Ganar o despedirse de los playoffs', 'Win or say goodbye to the playoffs'), text: tx('Si pierden sin llegar a la prórroga, se quedan matemáticamente fuera de los playoffs.', 'If they lose in regulation, they are out of the playoffs for good.'), headline: tx(`Los ${mine} se juegan ante los ${them} seguir vivos`, `The ${mine} play the ${them} to stay alive`) });
    else if (settledPlace(real, teams, me) === 'out') out.push({ kind: 'eliminated', label, title: tx('Adiós a los playoffs', 'No playoffs this year'), text: tx('Ya no pueden alcanzar los puestos de playoffs.', 'They can no longer reach a playoff spot.'), headline: tx(`Los ${mine} caen ante los ${them} y se quedan sin playoffs`, `The ${mine} lose to the ${them} and miss the playoffs`) });
    else out.push({ kind: 'eliminated', label, title: tx('Siguen vivos', 'Still alive'), text: tx('Una derrota sin prórroga los habría dejado fuera de los playoffs.', 'A regulation loss would have knocked them out of the playoffs.'), headline: goal ? tx(`Los ${mine} ganan a los ${them} y siguen vivos`, `The ${mine} beat the ${them} and stay alive`) : undefined });
  }

  if (!out.length && place !== 'in' && !now.inside && up.inside) {
    if (!after) out.push({ kind: 'in', label, title: tx('Una victoria los mete en playoffs', 'A win puts them in a playoff spot'), text: tx(`Están fuera de los puestos de playoffs, con ${have}, y ganando entrarían, a falta de los demás resultados del día.`, `They are out of the playoff places, with ${have}, and a win would put them in, pending the other results of the day.`), headline: tx(`Los ${mine} pueden meterse en playoffs si ganan a los ${them}`, `The ${mine} can move into a playoff spot by beating the ${them}`) });
    else if (after.inside) out.push({ kind: 'in', label, title: tx('Se meten en puestos de playoffs', 'Into a playoff spot'), text: tx('Llegaban fuera de los puestos de playoffs y con este resultado entran.', 'They came in out of the playoff places and this result puts them in.'), headline: goal ? tx(`Los ${mine} ganan a los ${them} y se meten en puestos de playoffs`, `The ${mine} beat the ${them} and move into a playoff spot`) : undefined });
    else out.push({ kind: 'in', label, title: tx('Se quedan a las puertas', 'So close to a playoff spot'), text: tx('Una victoria los habría metido en puestos de playoffs; siguen fuera.', 'A win would have put them in a playoff spot; they stay out.'), headline: tx(`Los ${mine} caen ante los ${them} y siguen fuera de los playoffs`, `The ${mine} lose to the ${them} and stay out of the playoff places`) });
  } else if (!out.length && place !== 'in' && now.inside && !down.inside) {
    if (!after) out.push({ kind: 'out', label, title: tx('Una derrota los saca de los playoffs', 'A loss drops them out of the playoffs'), text: tx(`Están en puestos de playoffs, con ${have}, pero perdiendo sin llegar a la prórroga saldrían, a falta de los demás resultados del día.`, `They are in a playoff spot, with ${have}, but a regulation loss would drop them out, pending the other results of the day.`), headline: tx(`Los ${mine} defienden ante los ${them} su plaza de playoffs`, `The ${mine} defend their playoff spot against the ${them}`) });
    else if (!after.inside) out.push({ kind: 'out', label, title: tx('Salen de los puestos de playoffs', 'Out of the playoff places'), text: tx('Llegaban en puestos de playoffs y con este resultado salen.', 'They came in holding a playoff spot and this result drops them out.'), headline: tx(`Los ${mine} caen ante los ${them} y salen de los puestos de playoffs`, `The ${mine} lose to the ${them} and drop out of the playoff places`) });
    else out.push({ kind: 'out', label, title: tx('Salvan su plaza de playoffs', 'They keep their playoff spot'), text: tx('Una derrota sin prórroga los habría sacado de los puestos de playoffs.', 'A regulation loss would have dropped them out of the playoff places.'), headline: goal ? tx(`Los ${mine} ganan a los ${them} y conservan su plaza de playoffs`, `The ${mine} beat the ${them} and hold on to their playoff spot`) : undefined });
  }

  const top = tx('Liderato en juego', 'First place at stake');
  if (now.rank > 1 && up.rank === 1) {
    if (!after) out.push({ kind: 'first', label: top, title: tx('A una victoria del liderato', 'One win away from first place'), text: tx(`Si ganan, se ponen líderes de la ${div}, a falta de los demás resultados del día.`, `If they win, they take first place in the ${div}, pending the other results of the day.`), headline: tx(`Los ${mine} buscan ante los ${them} el liderato de la ${div}`, `The ${mine} play the ${them} for first place in the ${div}`) });
    else if (after.rank === 1) out.push({ kind: 'first', label: top, title: tx(`Nuevos líderes de la ${div}`, `New leaders of the ${div}`), text: tx(`Con este resultado se ponen líderes de la ${div}.`, `This result puts them first in the ${div}.`), headline: goal ? tx(`Los ${mine} ganan a los ${them} y se ponen líderes de la ${div}`, `The ${mine} beat the ${them} and take first place in the ${div}`) : undefined });
    else out.push({ kind: 'first', label: top, title: tx('El liderato se escapa', 'First place slips away'), text: tx(`Una victoria los habría puesto líderes de la ${div}.`, `A win would have put them first in the ${div}.`) });
  } else if (now.rank === 1 && down.rank > 1) {
    if (!after) out.push({ kind: 'dethroned', label: top, title: tx('El liderato está en juego', 'First place is at stake'), text: tx(`Son líderes de la ${div}, pero perdiendo sin llegar a la prórroga dejarían de serlo.`, `They lead the ${div}, but a regulation loss would cost them first place.`), headline: tx(`Los ${mine} defienden ante los ${them} el liderato de la ${div}`, `The ${mine} defend first place in the ${div} against the ${them}`) });
    else if (after.rank > 1) out.push({ kind: 'dethroned', label: top, title: tx('Pierden el liderato', 'First place is gone'), text: tx(`Con este resultado dejan de ser líderes de la ${div}.`, `This result costs them first place in the ${div}.`), headline: tx(`Los ${mine} caen ante los ${them} y pierden el liderato de la ${div}`, `The ${mine} lose to the ${them} and drop from first place in the ${div}`) });
    else out.push({ kind: 'dethroned', label: top, title: tx('Conservan el liderato', 'Still in first place'), text: tx(`Una derrota sin prórroga les habría costado el liderato de la ${div}.`, `A regulation loss would have cost them first place in the ${div}.`) });
  }
  return out;
}

/** Why a game of yours is special, or undefined when it is just another one. Of the regular season: in the playoffs every game is. */
export function specialGame(f: Franchise, s: Schedule, x: Input): SpecialGame | undefined {
  const { game, me, rival, resultOf } = x;
  if (!rival) return undefined;
  const teams = teamsOf(f);
  const [mine, them] = [nickname(me), nickname(rival)];
  const result = resultOf(game);
  const series = seriesLine(f, x, mine, them);
  const reasons: Reason[] = [];
  const table = rowsBefore(f, x);
  const ready = (league: string) => table && teams.filter((y) => y.league === league).every((y) => table.rows[y.abbr] && played(toRecord(table.rows[y.abbr])) >= SETTLED);
  let dated = false;
  if (table && ready(me.league) && ready(rival.league)) {
    const changes = stakes(table.rows, teams, me, rival, result);
    reasons.push(...changes);
    const [a, b] = [tableOf(table.rows, teams, me), tableOf(table.rows, teams, rival)];
    const gap = points(toRecord(table.rows[me.abbr])) - points(toRecord(table.rows[rival.abbr]));
    const n = Math.abs(gap);
    const past = Boolean(result);
    const apart = n ? tx(`${past ? 'Llegaban' : 'Llegan'} separados por ${pts(n)}, con los ${gap > 0 ? mine : them} por delante.`, `They ${past ? 'came' : 'come'} in ${pts(n)} apart, with the ${gap > 0 ? mine : them} ahead.`) : tx(`${past ? 'Llegaban' : 'Llegan'} empatados a puntos.`, `They ${past ? 'came' : 'come'} in level on points.`);
    if (me.league === rival.league && me.division === rival.division) {
      const div = tx(`División ${shortDivision(me.division)}`, `${shortDivision(me.division)} Division`);
      if (n <= CLOSE) reasons.push({ kind: 'direct', label: tx('Rival directo', 'Direct rival'), title: tx(`Duelo directo en la ${div}`, `A direct duel in the ${div}`), text: tx(`Son rivales directos en la ${div}. ${apart}`, `They are direct rivals in the ${div}. ${apart}`), headline: tx(`Los ${mine} y los ${them}, cara a cara en la ${div}`, `The ${mine} and the ${them}, face to face in the ${div}`) });
    } else if (a.rank === 1 && b.rank === 1) {
      reasons.push({ kind: 'leaders', label: tx('Duelo de líderes', 'Leaders meet'), title: tx('Duelo entre líderes', 'The leaders meet'), text: tx(past ? 'Los dos llegaban como líderes de su división.' : 'Los dos son líderes de su división.', past ? 'Both came in leading their division.' : 'Both lead their division.') });
    } else if (me.league === rival.league && n <= CLOSE && a.wild && b.wild && (a.inside || b.inside)) {
      reasons.push({ kind: 'race', label: tx('Rival directo', 'Direct rival'), title: tx('Rivales por la misma plaza', 'After the same spot'), text: tx(`Los dos pelean por las plazas de playoffs que quedan fuera de los tres primeros de cada división. ${apart}`, `Both are after a wild card. ${apart}`), headline: tx(`Los ${mine} y los ${them}, a por la misma plaza de playoffs`, `The ${mine} and the ${them} are after the same playoff spot`) });
    }
    dated = reasons.length > 0 && !result && table.date < addDays(game.date, -1);
  }

  // Who knocked out whom in the last playoffs.
  const old = f.past?.find((p) => p.season === f.season - 1);
  const met = Object.values((old?.team ?? me.abbr) === me.abbr ? old?.playoffs?.series ?? {} : {}).find((y) => [y.a, y.b].includes(me.abbr) && [y.a, y.b].includes(game.rival) && Math.max(y.x, y.y) === 4);
  if (met) {
    const through = (met.x > met.y ? met.a : met.b) === me.abbr;
    const sc = `${Math.max(met.x, met.y)}\u2011${Math.min(met.x, met.y)}`;
    const [w, l] = through ? [mine, them] : [them, mine];
    reasons.push({ kind: 'rematch', label: tx('Reencuentro de playoffs', 'Playoff rematch'), title: tx('Se vieron en los últimos playoffs', 'They met in the last playoffs'), text: tx(`Los ${w} eliminaron a los ${l} en los últimos playoffs (${sc}).`, `The ${w} knocked the ${l} out of the last playoffs (${sc}).`), headline: tx(`Los ${mine} y los ${them} se reencuentran tras los últimos playoffs`, `The ${mine} and the ${them} meet again after the last playoffs`) });
  }
  const classic = RIVALRIES.find((r) => r.includes(me.abbr) && r.includes(game.rival));
  if (classic) {
    const [, , es, en] = classic;
    reasons.push(es && en
      ? { kind: 'rivalry', label: tx(es.replace(/^(la|el) /, ''), en.replace(/^the /, '')), title: tx(`Es ${es}`, `It is ${en}`), text: tx(`Es ${es}, una de las rivalidades con nombre propio de la liga.`, `It is ${en}, one of the rivalries of the league with a name of its own.`), headline: tx(`Los ${mine} y los ${them} juegan ${es}`, `The ${mine} and the ${them} play ${en}`) }
      : { kind: 'rivalry', label: tx('Rivalidad', 'Rivalry'), title: tx('Una rivalidad de siempre', 'An old rivalry'), text: tx(`El duelo entre los ${mine} y los ${them} es una de las rivalidades de la liga.`, `The ${mine} against the ${them} is one of the rivalries of the league.`), headline: tx(`Los ${mine} y los ${them} reviven su rivalidad`, `The ${mine} and the ${them} renew their rivalry`) });
  }
  if (series.lost >= GRUDGE) {
    const n = series.lost;
    reasons.push({ kind: 'revenge', label: tx('Cuentas pendientes', 'A score to settle'), title: result && won(result) ? tx('Cuenta saldada', 'The score is settled') : tx('Hay cuentas pendientes', 'A score to settle'), text: result ? tx(`Los ${mine} habían perdido sus ${word(n)} duelos anteriores con los ${them} esta temporada.`, `The ${mine} had lost their ${word(n)} earlier meetings with the ${them} this season.`) : tx(`Los ${mine} han perdido los ${word(n)} duelos con los ${them} esta temporada.`, `The ${mine} have lost all ${word(n)} meetings with the ${them} this season.`), headline: tx(`Los ${mine} tienen cuentas pendientes con los ${them}`, `The ${mine} have a score to settle with the ${them}`) });
  }
  if (series.decides) reasons.push({ kind: 'decider', label: tx('Decide la serie', 'Series decider'), title: tx('El duelo que decide la serie', 'The game that decides the series'), text: '' });
  const at = usualArena(s, game.away ? game.rival : me.abbr);
  const venue = Boolean(at && game.arena && game.arena !== at);
  if (venue) reasons.push({ kind: 'venue', label: tx('Escenario especial', 'Special venue'), title: tx(`Partido en el ${game.arena}`, `A game at ${game.arena}`), text: tx(`No se juega en la pista habitual, sino en el ${game.arena}.`, `It is not at the usual arena but at ${game.arena}.`), headline: tx(`Los ${mine} y los ${them} se citan en el ${game.arena}`, `The ${mine} and the ${them} meet at ${game.arena}`) });
  // That a series is level happens too often to make a game special on its own.
  if (!reasons.some((r) => r.kind !== 'decider')) return undefined;

  const first = reasons.find((r) => r.kind !== 'decider')!;
  const strong = ['clinch', 'eliminated', 'in', 'out', 'first', 'dethroned'].includes(first.kind);
  const told = reasons.slice(0, TOLD);
  return {
    labels: [...new Set(reasons.map((r) => r.label))].slice(0, TOLD), title: first.title, strong, series: Boolean(series.text), venue: told.some((r) => r.kind === 'venue'),
    // Once it is played, only what it changed is news.
    headline: result && !strong ? undefined : first.headline,
    text: [...told.map((r) => r.text), series.text, dated ? tx(`Con la clasificación del ${shortDate(table!.date)}.`, `By the standings of ${shortDate(table!.date)}.`) : ''].filter(Boolean).join(' '),
  };
}

/** Where a team plays almost all its home games. */
function usualArena(s: Schedule, abbr: string): string | undefined {
  const count = new Map<string, number>();
  for (const g of s[abbr] ?? []) if (!g.away && g.arena) count.set(g.arena, (count.get(g.arena) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Your next game, when it is special. */
export function nextSpecial(f: Franchise, s: Schedule, rows: Rows | undefined): { game: Game; rival: LeagueTeam; special: SpecialGame } | undefined {
  const me = myTeam(f);
  const games = (me && s[me.abbr]) || [];
  const resultOf = (g: Game) => f.results?.[gameKey(g)] ?? null;
  const game = games.find((g) => g.date >= (f.currentDate ?? OPENING_DAY) && !resultOf(g));
  const rival = game && teamsOf(f).find((x) => x.abbr === game.rival);
  const special = me && game && rival && specialGame(f, s, { game, me, rival, games, resultOf, rows });
  return special ? { game, rival, special } : undefined;
}
