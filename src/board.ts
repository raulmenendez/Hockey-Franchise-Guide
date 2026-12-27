/** The board of your team: the goal you set for the season, how happy they are with how it goes, and their verdict. It only gives its opinion. */
import { getLang, tx } from './i18n';
import { cap, runs, word } from './gameStory';
import { GAMES, played, points, pointsPct, shortDate, wlo, won, type Record3 } from './schedule';
import { inPlayoffs } from './history';
import { lastResults, recordAt, standingAt, type SeasonView } from './seasonView';
import { YOUNG, isFirstSeason, teamsRead, youngOnes } from './season';
import { placesOf } from './realLeague';
import { teamsOf, myTeam } from './league';
import type { Franchise, GoalId, SeasonGoal, SeasonOutcome } from './types';

/** From the least to the most demanding. `pct`: share of the points it takes. */
export const GOALS: { id: GoalId; pct: number }[] = [{ id: 'rebuild', pct: 0.42 }, { id: 'fight', pct: 0.51 }, { id: 'playoffs', pct: 0.565 }, { id: 'cup', pct: 0.64 }];
const rankOf = (id: GoalId) => GOALS.findIndex((g) => g.id === id);

export const goalText = (id: GoalId): { title: string; text: string; short: string } => ({
  cup: { title: tx('Ganar la Stanley Cup', 'Win the Stanley Cup'), text: tx('Todo lo que no sea el título sabrá a poco.', 'Anything short of the title will feel like a letdown.'), short: tx('ganar la Stanley Cup', 'win the Stanley Cup') },
  playoffs: { title: tx('Llegar a los playoffs', 'Make the playoffs'), text: tx('Se mira tu distancia con la última plaza.', 'They watch how far you are from the last spot.'), short: tx('llegar a los playoffs', 'make the playoffs') },
  fight: { title: tx('Pelear hasta el final', 'Stay in the race'), text: tx('Seguir con opciones en las últimas semanas.', 'Still be in contention in the last few weeks.'), short: tx('pelear hasta el final', 'stay in the race') },
  rebuild: { title: tx('Reconstruir', 'Rebuild'), text: tx('Perder pesa menos. Cuentan los jóvenes que tienes en el primer equipo.', 'Losing weighs less. What counts are the young players on your main roster.'), short: tx('reconstruir', 'rebuild') },
}[id]);

/* What the board expects ----------------------------------------------------------- */

/** Place of your roster in the league, when every team's is known and up to date. */
export function rosterRank(f: Franchise, ovrs: Record<string, number>): number | undefined {
  const me = myTeam(f)?.abbr, teams = teamsOf(f);
  if (!me || !teams.every((x) => ovrs[x.abbr]) || !(isFirstSeason(f) || teamsRead(f).size >= teams.length)) return undefined;
  return placesOf(teams.map((x) => ({ abbr: x.abbr, ovr: ovrs[x.abbr] })).sort((a, b) => b.ovr - a.ovr))[me];
}
/** The goal that suits a roster. */
export const expectedGoal = (rank: number | undefined): GoalId | undefined => rank === undefined ? undefined : rank <= 5 ? 'cup' : rank <= 16 ? 'playoffs' : rank <= 27 ? 'fight' : 'rebuild';
/** Steps the goal is above (+) or below (−) what the board expected. */
const ambition = (g: SeasonGoal) => { const e = expectedGoal(g.roster); return e ? rankOf(g.id) - rankOf(e) : 0; };
export function goalTag(id: GoalId, expected: GoalId | undefined): string {
  if (!expected) return '';
  const n = rankOf(id) - rankOf(expected);
  return n === 0 ? tx('Lo que espera la directiva', 'What the board expects') : n === 1 ? tx('Ambicioso para tu plantilla', 'Ambitious for your roster') : n > 1 ? tx('Muy ambicioso para tu plantilla', 'Very ambitious for your roster') : '';
}

/** Games between two exams, and between two requests. */
const EXAM = GAMES / 4;
const REQUEST = 7;
/** Games before which the board keeps calm. */
const EARLY = 10;
/** Game up to which the goal can still be changed. */
export const goalLimit = (g: SeasonGoal) => (g.from < EXAM ? EXAM : g.from + REQUEST);

/** Young players the board wants to see in a rebuild. */
const ENOUGH_YOUNG = 4;

/* How they feel ----------------------------------------------------------------- */

export type Mood = 1 | 2 | 3 | 4 | 5;
export const moodName = (m: Mood) => [tx('Al límite', 'At the limit'), tx('Preocupada', 'Worried'), tx('Tranquila', 'Calm'), tx('Contenta', 'Happy'), tx('Entusiasmada', 'Thrilled')][m - 1];
export const moodTone = (m: Mood) => (m === 1 ? 'bad' : m === 2 ? 'mid' : 'ok');

export interface Request { points: number; /** Games left of it */ left: number; /** Points so far; missing when a result is */ have?: number; until: string; /** Which exam it ends in, if it does */ exam?: number; started: boolean }
export interface Board { mood: Mood; lead: string; reasons: { up: boolean; text: string }[]; request?: Request }

const ptsWord = (n: number) => tx(n === 1 ? 'un punto' : `${n} puntos`, n === 1 ? 'one point' : `${n} points`);
const inRow = (n: number) => `${cap(word(n))}`;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Points noted in the games `from`..`to` (not included); undefined when a result is missing. */
function pointsIn(v: SeasonView, from: number, to: number): number | undefined {
  const list = v.games.slice(from, to).map(v.resultOf);
  return list.every(Boolean) ? list.reduce((n, r) => n + (won(r!) ? 2 : r![2] ? 1 : 0), 0) : undefined;
}

/** Points the board asks for in the seven games after the game number `start`: the pace of the goal, and a bit more if you are behind it. */
function asked(v: SeasonView, goal: SeasonGoal, start: number): number {
  const { pct } = GOALS[rankOf(goal.id)];
  const r = recordAt(v, start);
  const behind = pct * 2 * played(r) - points(r);
  return clamp(Math.floor(pct * 2 * REQUEST + clamp(behind / 3, -2, 3)), 4, 11);
}

/** What the board thinks after your first `n` games. */
export function boardAt(v: SeasonView, goal: SeasonGoal, n: number): Board {
  const { pct } = GOALS[rankOf(goal.id)];
  const soft = goal.id === 'rebuild' ? 0.5 : 1;
  const r = recordAt(v, n);
  const total = played(r);
  const factors: { value: number; text: string }[] = [];

  // The whole season so far; the first games count little.
  const pace = (points(r) + pct * 20) / (2 * (total + 10));
  const heading = Math.round(pointsPct(r) * 2 * GAMES);
  factors.push({ value: soft * 200 * (pace - pct), text: total >= 10 ? tx(`Vas a ritmo de ${heading} puntos; tu objetivo pide unos ${Math.round(pct * 2 * GAMES)}`, `You are on pace for ${heading} points; your goal takes about ${Math.round(pct * 2 * GAMES)}`) : '' });

  // How it goes lately.
  const last = lastResults(v, n).slice(-10);
  if (last.length >= 5) {
    const rec = last.reduce<Record3>((x, y) => (won(y.result) ? { ...x, w: x.w + 1 } : y.result[2] ? { ...x, otl: x.otl + 1 } : { ...x, l: x.l + 1 }), { w: 0, l: 0, otl: 0 });
    const [run] = runs(last);
    const value = soft * 45 * (pointsPct(rec) - pct);
    const text = run.n >= 3 && run.won === value > 0
      ? run.won ? tx(`${inRow(run.n)} victorias seguidas`, `${inRow(run.n)} wins in a row`) : tx(`${inRow(run.n)} derrotas seguidas`, `${inRow(run.n)} losses in a row`)
      : tx(`${wlo(rec)} en los ${word(last.length)} últimos partidos`, `${wlo(rec)} in the last ${word(last.length)} games`);
    factors.push({ value, text });
  }

  const at = standingAt(v, n);
  if (at && goal.id !== 'rebuild') {
    const out = goal.id === 'fight' ? (at.gap <= 6 ? 0 : -10) : -10;
    factors.push({ value: at.inside ? 8 : out, text: at.inside
      ? at.gap ? tx(`En puestos de playoffs, con ${ptsWord(at.gap)} de margen`, `In a playoff spot, ${ptsWord(at.gap)} clear`) : tx('En puestos de playoffs, sin margen', 'In a playoff spot, with no room to spare')
      : at.gap ? tx(`Fuera de los playoffs, a ${ptsWord(at.gap)}`, `Out of the playoffs, ${ptsWord(at.gap)} back`) : tx('Fuera de los playoffs, empatado a puntos con la última plaza', 'Out of the playoffs, level on points with the last spot') });
  }
  if (goal.id === 'rebuild') {
    const young = goal.young ?? youngOnes(v.f);
    factors.push({ value: young >= ENOUGH_YOUNG ? 14 : -10, text: tx(young === 1 ? `Un jugador de ${YOUNG} años o menos en el primer equipo` : `${cap(young ? word(young) : 'ningún')} jugador${young ? 'es' : ''} de ${YOUNG} años o menos en el primer equipo`, `${cap(young ? word(young) : 'no')} player${young === 1 ? '' : 's'} aged ${YOUNG} or under on the main roster`) });
  }

  // The last request that is over.
  const block = Math.floor(n / REQUEST);
  if (v.whole && block > 0 && goal.from <= (block - 1) * REQUEST) {
    const start = (block - 1) * REQUEST;
    const [have, want] = [pointsIn(v, start, start + REQUEST), asked(v, goal, start)];
    if (have !== undefined) factors.push({ value: have >= want ? 4 : -4, text: have >= want ? tx(`Cumpliste lo último que te pidieron: ${have} puntos de ${want}`, `You did what they last asked: ${have} points out of ${want}`) : tx(`No llegaste a lo último que te pidieron: ${ptsWord(have)} de ${want}`, `You fell short of what they last asked: ${ptsWord(have)} out of ${want}`) });
  }
  const steps = ambition(goal);
  if (steps) factors.push({ value: clamp(steps, -2, 2) * 6, text: steps > 0 ? tx(`Tienen paciencia: tu plantilla es la n.º ${goal.roster} de la liga`, `They are patient: your roster is number ${goal.roster} in the league`) : tx(`Con la plantilla n.º ${goal.roster} de la liga esperaban un objetivo mayor`, `With roster number ${goal.roster} in the league, they expected a bigger goal`) });

  const score = 50 + factors.reduce((x, y) => x + y.value, 0);
  const level = score < 20 ? 1 : score < 40 ? 2 : score < 60 ? 3 : score < 80 ? 4 : 5;
  // Nobody loses their head, for good or bad, over the first games.
  const mood = (total < EARLY ? clamp(level, 2, 4) : level) as Mood;
  const reasons = factors.filter((x) => x.text && Math.abs(x.value) >= 1).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 3)
    .sort((a, b) => Number(a.value > 0) - Number(b.value > 0) || Math.abs(b.value) - Math.abs(a.value)).map((x) => ({ up: x.value > 0, text: x.text }));

  const say = [
    tx('Se les acaba la paciencia: quieren ver un cambio ya.', 'Their patience is running out: they want to see a change now.'),
    tx('No es lo que esperaban y piden una reacción.', 'This is not what they expected, and they want a response.'),
    tx('Confían en el plan, pero no quieren tropiezos.', 'They trust the plan, but want no slip-ups.'),
    tx('Les gusta lo que ven.', 'They like what they see.'),
    tx('Están encantados: la temporada va mejor de lo que pedían.', 'They are delighted: the season is going better than they asked for.'),
  ][mood - 1];
  const where = total ? tx(`Llevas un ${wlo(r)}, con ${ptsWord(points(r))}.`, `You are ${wlo(r)}, with ${ptsWord(points(r))}.`) : '';
  return { mood, reasons, request: requestAt(v, goal, n), lead: total ? `${where} ${say}` : tx('La temporada empieza y todavía no hay nada que juzgar.', 'The season is starting and there is nothing to judge yet.') };
}

function requestAt(v: SeasonView, goal: SeasonGoal, n: number): Request | undefined {
  const start = Math.floor(n / REQUEST) * REQUEST;
  const end = v.games[start + REQUEST - 1];
  // Without the whole calendar nobody knows which game is which.
  if (!v.whole || !end) return undefined;
  return { points: asked(v, goal, start), left: start + REQUEST - n, have: pointsIn(v, start, n), until: end.date, exam: (start + REQUEST) % EXAM ? undefined : (start + REQUEST) / EXAM, started: n > start };
}

const examName = (n: number) => [tx('el primer examen', 'their first review'), tx('el examen de mitad de temporada', 'the mid-season review'), tx('el tercer examen', 'their third review'), tx('el examen final', 'the final review')][n - 1];

/** «Ocho puntos en siete partidos» and what is left of it. */
export function requestText(r: Request): { title: string; text: string } {
  const title = tx(`${cap(word(r.points))} puntos en siete partidos`, `${cap(word(r.points))} points in seven games`);
  const until = r.exam ? tx(`hasta ${examName(r.exam)}, el ${shortDate(r.until)}`, `up to ${examName(r.exam)} on ${shortDate(r.until)}`) : tx(`hasta el ${shortDate(r.until)}`, `up to ${shortDate(r.until)}`);
  if (!r.started || r.have === undefined) return { title, text: `${cap(until)}.` };
  if (r.have >= r.points) return { title, text: tx(`Conseguido: ya llevas ${r.have}.`, `Done: you already have ${r.have}.`) };
  const left = tx(r.left === 1 ? 'queda un partido' : `quedan ${word(r.left)} partidos`, r.left === 1 ? 'one game left' : `${word(r.left)} games left`);
  return { title, text: tx(`Llevas ${r.have} y ${left}, ${until}.`, `You have ${r.have}, with ${left}, ${until}.`) };
}

/** What each exam of the season said, for the ones since you set your goal. */
export const exams = (v: SeasonView, goal: SeasonGoal): { game: number; mood: Mood }[] =>
  !v.whole ? [] : [1, 2, 3, 4].map((q) => q * EXAM).filter((n) => n <= v.done && n > goal.from).map((game) => ({ game, mood: boardAt(v, goal, game).mood }));

/* In the news ------------------------------------------------------------------- */

export interface NewsPart { label: string; title: string; text: string; mood?: Mood }

/** What the board has at stake in your next game. `n`: games played before it. */
export function boardBefore(v: SeasonView, goal: SeasonGoal, n: number): NewsPart {
  const b = boardAt(v, goal, n), r = b.request;
  const label = `${tx('La directiva', 'The board')} · ${moodName(b.mood)}`;
  if (!r) return { label, title: tx(`El objetivo: ${goalText(goal.id).short}`, `The goal: ${goalText(goal.id).short}`), text: b.lead };
  const need = r.have === undefined ? undefined : r.points - r.have;
  const title = need !== undefined && need <= 0 ? tx('Lo que pedían ya está hecho', 'What they asked for is done')
    : need !== undefined && need > 2 * r.left ? tx('Lo que pedían ya no es posible', 'What they asked for is out of reach')
    : r.left === 1 ? tx('Último partido para cumplir', 'Last game to deliver') : !r.started ? tx('Un encargo nuevo', 'A new request') : tx('Siguen contando los puntos', 'Still counting the points');
  const text = !r.started ? tx(`La directiva pide ${word(r.points)} puntos en siete partidos, y este es el primero.`, `The board asks for ${word(r.points)} points in seven games, and this is the first.`)
    : need === undefined ? tx(`La directiva pide ${word(r.points)} puntos en siete partidos, hasta el ${shortDate(r.until)}.`, `The board asks for ${word(r.points)} points in seven games, up to ${shortDate(r.until)}.`)
    : need <= 0 ? tx(`Pedían ${word(r.points)} puntos en siete partidos y ya llevan ${r.have}.`, `They asked for ${word(r.points)} points in seven games and the team has ${r.have}.`)
    : need > 2 * r.left ? tx(`Llevan ${r.have} de los ${r.points} puntos que les pidieron, y ya no pueden llegar.`, `They have ${r.have} of the ${r.points} points they were asked for, and can no longer get there.`)
    : r.left === 1 ? tx(`Llevan ${r.have} de los ${r.points} puntos que les pidieron, y este es el último partido.`, `They have ${r.have} of the ${r.points} points they were asked for, and this is the last game.`)
    : tx(`Llevan ${r.have} de los ${r.points} puntos que les pidieron, con este y ${r.left === 2 ? 'otro partido' : `otros ${word(r.left - 1)} partidos`} por jugar.`, `They have ${r.have} of the ${r.points} points they were asked for, with this and ${r.left === 2 ? 'one more game' : `${word(r.left - 1)} more games`} to play.`);
  return { label, title, text };
}

/** How the board takes a game. `n`: its number, counting it. */
export function boardAfter(v: SeasonView, goal: SeasonGoal, n: number): NewsPart {
  const [was, is] = [boardAt(v, goal, n - 1), boardAt(v, goal, n)];
  const before = was.request;
  const have = before && pointsIn(v, n - (REQUEST - before.left) - 1, n);
  const left = before ? before.left - 1 : 0;
  const texts: string[] = [];
  if (before && have !== undefined) {
    texts.push(have >= before.points ? tx(`Llevan ${have} puntos y cumplen con los ${before.points} que les pidieron.`, `They have ${have} points and deliver the ${before.points} they were asked for.`)
      : left === 0 ? tx(`Se quedan en ${ptsWord(have)} de los ${before.points} que les pidieron.`, `They end with ${ptsWord(have)} of the ${before.points} they were asked for.`)
      : tx(`Llevan ${have} de los ${before.points} puntos que les piden, y ${left === 1 ? 'queda un partido' : `quedan ${word(left)} partidos`}.`, `They have ${have} of the ${before.points} points they are asked for, with ${left === 1 ? 'one game' : `${word(left)} games`} left.`));
  }
  if (before?.exam && left === 0) texts.push(tx(`Era el partido de ${examName(before.exam)}: la directiva está ${moodName(is.mood).toLowerCase()}.`, `It was the game of ${examName(before.exam)}: the board is ${moodName(is.mood).toLowerCase()}.`));
  if (!texts.length) texts.push(tx(`El objetivo sigue siendo ${goalText(goal.id).short}.`, `The goal is still to ${goalText(goal.id).short}.`));
  return {
    label: tx('La directiva', 'The board'), mood: is.mood, text: texts.join(' '),
    title: was.mood === is.mood ? tx(`Sigue ${moodName(is.mood).toLowerCase()}`, `Still ${moodName(is.mood).toLowerCase()}`) : getLang() === 'es' ? `De «${moodName(was.mood)}» a «${moodName(is.mood)}»` : `From “${moodName(was.mood)}” to “${moodName(is.mood)}”`,
  };
}

/* The verdict ------------------------------------------------------------------- */

export interface Verdict { title: string; text: string; exams: { game: number; mood: Mood }[] }

/** What the board says of a season that is over; undefined until you say how it ended. `rival`: name of the team of your last series. */
export function verdictOf(v: SeasonView, goal: SeasonGoal, o: SeasonOutcome, rival: string | undefined): Verdict | undefined {
  if (!o.result) return undefined;
  const list = exams(v, goal);
  const r: Record3 | undefined = o.w === undefined ? undefined : { w: o.w, l: o.l ?? 0, otl: o.otl ?? 0 };
  const inside = inPlayoffs(o.result);
  const last = standingAt(v, v.done);
  const young = goal.young ?? youngOnes(v.f);
  const met = goal.id === 'cup' ? o.result === 'champion' : goal.id === 'playoffs' ? inside
    : goal.id === 'fight' ? inside || (last ? last.gap <= 6 : !!r && pointsPct(r) >= 0.5) : inside || young >= ENOUGH_YOUNG;
  const beyond = o.result === 'champion' ? goal.id !== 'cup' : goal.id === 'playoffs' ? o.result === 'final' || o.result === 'conference' : goal.id !== 'cup' && inside;
  const title = beyond ? tx('Mucho más de lo que pedían', 'Far more than they asked for')
    : met ? list.some((x) => x.mood <= 2) ? tx('Objetivo cumplido, con susto', 'Goal met, after a scare') : tx('Objetivo cumplido', 'Goal met')
    : goal.id === 'cup' && o.result === 'final' ? tx('A un paso del objetivo', 'One step from the goal') : tx('Objetivo sin cumplir', 'Goal missed');
  const score = o.score && `${Math.max(...o.score)}\u2011${Math.min(...o.score)}`;
  const round = { final: tx('en la final', 'in the final'), conference: tx('en la final de conferencia', 'in the conference final'), second: tx('en la segunda ronda', 'in the second round'), first: tx('en la primera ronda', 'in the first round') } as Record<string, string>;
  return {
    title, exams: list,
    text: [
      goal.roster ? tx(`Tu objetivo era ${goalText(goal.id).short}, con la plantilla n.º ${goal.roster} de la liga.`, `Your goal was to ${goalText(goal.id).short}, with roster number ${goal.roster} in the league.`) : tx(`Tu objetivo era ${goalText(goal.id).short}.`, `Your goal was to ${goalText(goal.id).short}.`),
      r ? tx(`Acabaste con ${points(r)} puntos (${wlo(r)}).`, `You finished with ${points(r)} points (${wlo(r)}).`) : '',
      o.result === 'champion' ? tx('Y ganaste la Stanley Cup.', 'And you won the Stanley Cup.') : o.result === 'out' ? tx('Te quedaste sin playoffs.', 'You missed the playoffs.')
        : rival ? tx(`Los ${rival} te eliminaron ${round[o.result]}${score ? ` (${score})` : ''}.`, `The ${rival} knocked you out ${round[o.result]}${score ? ` (${score})` : ''}.`) : tx(`Caíste ${round[o.result]}.`, `You went out ${round[o.result]}.`),
      goal.id === 'rebuild' ? tx(`Cerraste con ${young} jugadores de ${YOUNG} años o menos en el primer equipo.`, `You ended with ${young} players aged ${YOUNG} or under on the main roster.`) : '',
    ].filter(Boolean).join(' '),
  };
}
