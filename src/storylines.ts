/** The stories of your season that last for weeks: a slump, a hot streak, a trade, a rival you cannot beat. Told in chapters, only with what your save knows. */
import { getLang, tx } from './i18n';
import { cap, cityOf, score, word } from './gameStory';
import { inSeason } from './history';
import { nickname, teamByAbbr } from './league';
import { MIN_GAMES } from './headline';
import { pointsPct, played, shortDate, wlo, won, type Game, type Record3 } from './schedule';
import { toRecord } from './realLeague';
import { addResult, standingIn, tablesAt, type SeasonView, type Standing, type Table } from './seasonView';
import type { LogEntry, Score } from './types';

export type Tone = 'ok' | 'bad' | 'plain';
export interface Chapter { date: string; /** Last day, when it covers several games */ to?: string; title: string; text: string; tone: Tone }
export interface Storyline {
  id: string;
  kind: 'slump' | 'streak' | 'trade' | 'rival';
  title: string;
  open: boolean;
  from: string;
  /** Last day, once it is closed */
  to?: string;
  chapters: Chapter[];
  /** Where it stands, in a sentence or two */
  text: string;
  /** What comes next, while it is open */
  next?: string;
  /** How it can end, while it is open */
  ends: { up: boolean; text: string }[];
  /** The rival it is about */
  rival?: string;
}

/** Defeats in a row that open a slump, and wins in a row that close it. */
const SLUMP = 4;
const RECOVERY = 3;
/** Wins in a row that make a streak. */
const STREAK = 5;
/** Defeats in a row against a rival, without a win, that make it a story. */
const HOODOO = 2;
const RIVALS = 2;
/** Games a trade is followed for, and those at which it is looked back on. */
const TRADE_GAMES = 30;
const LOOK_BACK = [10, 20, TRADE_GAMES];
/** Days before a slump whose standings still say where it started. */
const BEFORE = 30;

interface Item { game: Game; result: Score; i: number }
const zero: Record3 = { w: 0, l: 0, otl: 0 };
const recordOf = (list: Item[]) => list.reduce((r, x) => addResult(r, x.result), zero);
const games = (n: number) => tx(n === 1 ? 'un partido' : `${word(n)} partidos`, n === 1 ? 'one game' : `${word(n)} games`);
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${tx('y', 'and')} ${names[names.length - 1]}`);
const MONTHS = { es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const monthOf = (iso: string) => MONTHS[getLang()][Number(iso.slice(5, 7)) - 1];

/** The stories of your season after your first `n` games: the open ones first, the closed ones from the latest. */
export function storylines(v: SeasonView, n = v.done): Storyline[] {
  // The results split where one is missing: nobody knows what happened in between.
  const segments: Item[][] = [[]];
  v.games.slice(0, n).forEach((game, i) => {
    const result = v.resultOf(game);
    if (result) segments[segments.length - 1].push({ game, result, i });
    else if (segments[segments.length - 1].length) segments.push([]);
  });
  const x: Context = { v, n, ended: v.whole && n >= v.games.length, segments: segments.filter((s) => s.length), name: (abbr) => { const team = teamByAbbr(v.f, abbr); return team ? nickname(team) : abbr; } };
  const all = [...x.segments.flatMap((s, k) => formStories(x, s, k === x.segments.length - 1)), ...tradeStories(x), ...worst(rivalStories(x))];
  const rank = { slump: 0, streak: 0, trade: 1, rival: 2 };
  return [
    ...all.filter((s) => s.open).sort((a, b) => rank[a.kind] - rank[b.kind] || b.chapters.length - a.chapters.length),
    ...all.filter((s) => !s.open).sort((a, b) => b.to!.localeCompare(a.to!)),
  ];
}

/** Of the rivals still to beat, only the ones with the most wins over you. */
function worst(all: Storyline[]): Storyline[] {
  const open = all.filter((s) => s.open).sort((a, b) => b.chapters.length - a.chapters.length).slice(0, RIVALS);
  return all.filter((s) => !s.open || open.includes(s));
}

interface Context { v: SeasonView; n: number; /** The regular season is over: so are its stories */ ended: boolean; segments: Item[][]; name: (abbr: string) => string }

const nextGame = ({ v, n }: Context): Game | undefined => v.games[n];
function continues(x: Context, game: Game | undefined): string | undefined {
  if (!game) return undefined;
  return tx(`Sigue el ${shortDate(game.date)} contra los ${x.name(game.rival)}`, `Goes on ${shortDate(game.date)} against the ${x.name(game.rival)}`);
}

/* Slumps and streaks -------------------------------------------------------------- */

/** `last`: nothing is missing after these results, so what is open still is. */
function formStories(x: Context, items: Item[], last: boolean): Storyline[] {
  const out: Storyline[] = [];
  const live = !x.ended && last && items[items.length - 1].i === x.n - 1;
  let at = 0;
  while (at < items.length) {
    const good = won(items[at].result);
    let end = at;
    while (end + 1 < items.length && won(items[end + 1].result) === good) end++;
    const size = end - at + 1;
    if (good && size >= STREAK) {
      const next = items[end + 1];
      out.push(streakStory(x, items.slice(at, end + 1), next, live && !next));
      at = end + 1;
    } else if (!good && size >= SLUMP) {
      // A slump lasts until three wins in a row, however many it takes to get there.
      let close = end + 1, run = 0;
      for (; close < items.length && run < RECOVERY; close++) run = won(items[close].result) ? run + 1 : 0;
      const over = run >= RECOVERY;
      out.push(slumpStory(x, items[at - 1], items.slice(at, close), over, live && !over));
      // The wins that close it may be the start of a streak.
      at = over ? close - RECOVERY : close;
    } else at = end + 1;
  }
  return out;
}

function streakStory(x: Context, items: Item[], next: Item | undefined, open: boolean): Storyline {
  const n = items.length, from = items[0].game.date, last = items[n - 1];
  const rivals = list([...new Set(items.map((i) => x.name(i.game.rival)))].slice(-6));
  const chapters: Chapter[] = [
    { date: from, tone: 'ok', title: tx('Empieza la racha', 'The streak begins'), text: line(x, items[0]) },
    { date: from, to: last.game.date, tone: 'ok', title: tx(`${cap(word(n))} victorias seguidas`, `${cap(word(n))} wins in a row`), text: tx(`Han caído ${rivals}.`, `They have beaten the ${rivals}.`) },
  ];
  const standing = placeAround(x, from, last.game.date);
  const top = standing?.leader ? tx(' y son líderes de su división', ' and lead their division') : '';
  if (next) chapters.push({ date: next.game.date, tone: 'bad', title: tx('Se acabó la racha', 'The streak is over'), text: line(x, next) });
  return {
    id: `streak-${from}`, kind: 'streak', open, from, to: open ? undefined : (next ?? last).game.date, chapters,
    title: open ? tx(`${cap(word(n))} victorias seguidas y sumando`, `${cap(word(n))} wins in a row and counting`) : tx(`Aquellas ${word(n)} victorias seguidas`, `Those ${word(n)} wins in a row`),
    text: open ? tx(`No pierden desde antes del ${shortDate(from)}${top}.`, `They have not lost since before ${shortDate(from)}${top}.`)
      : next ? tx(`Ganaron ${games(n)} seguidos hasta que los frenaron los ${x.name(next.game.rival)}.`, `They won ${games(n)} in a row until the ${x.name(next.game.rival)} stopped them.`) : tx(`Ganaron ${games(n)} seguidos.`, `They won ${games(n)} in a row.`),
    next: open ? continues(x, nextGame(x)) : undefined,
    ends: open ? [{ up: false, text: tx('La primera derrota cierra la racha', 'The first loss ends the streak') }] : [],
  };
}

function slumpStory(x: Context, before: Item | undefined, items: Item[], over: boolean, open: boolean): Storyline {
  const from = items[0].game.date, last = items[items.length - 1].game.date;
  const chapters: Chapter[] = [];
  if (before) chapters.push({ date: before.game.date, tone: 'ok', title: tx('La última alegría', 'The last good night'), text: line(x, before) });
  // Results in a row that go the same way make one chapter.
  const groups: Item[][] = [];
  for (const item of items) {
    const g = groups[groups.length - 1];
    if (g && won(g[0].result) === won(item.result)) g.push(item); else groups.push([item]);
  }
  groups.forEach((g, i) => {
    const good = won(g[0].result), n = g.length, prior = groups[i - 1]?.length ?? 0;
    const end = i === groups.length - 1 && over;
    chapters.push({
      date: g[0].game.date, to: n > 1 ? g[n - 1].game.date : undefined, tone: good ? 'ok' : 'bad',
      title: end ? tx('Salen del pozo', 'Out of the hole') : good ? (n > 1 ? tx(`${cap(word(n))} victorias para respirar`, `${cap(word(n))} wins to breathe`) : tx('Un respiro', 'A breather'))
        : n > 1 ? tx(`${cap(word(n))} derrotas seguidas`, `${cap(word(n))} losses in a row`) : tx('Vuelven a caer', 'They fall again'),
      text: n > 1 ? (good ? tx(`Ganan a ${list(g.map((y) => x.name(y.game.rival)))}.`, `They beat the ${list(g.map((y) => x.name(y.game.rival)))}.`) : tx(`Caen ante ${list(g.map((y) => x.name(y.game.rival)))}.`, `They lose to the ${list(g.map((y) => x.name(y.game.rival)))}.`))
        : `${line(x, g[0])}${good && prior > 1 ? tx(` Llevaban ${games(prior)} sin ganar.`, ` They had gone ${games(prior)} without a win.`) : ''}`,
    });
  });

  // Where they were when it began, and what the standings read since then say.
  // Standings belong to your last game before them, whatever the day you read them.
  const tables = tablesAt(x.v, x.n).flatMap((y) => { const s = standingIn(x.v, y); return s ? [{ ...s, date: gameDay(x, y) }] : []; });
  const start = tables.filter((s) => s.date < from && days(s.date, from) <= BEFORE).pop();
  const since = tables.filter((s) => s.date >= from && s.date <= (over ? last : '9999'));
  let inside = start?.inside;
  for (const s of since) {
    if (inside !== undefined && s.inside !== inside) chapters.push({ date: s.date, tone: s.inside ? 'ok' : 'bad', title: s.inside ? tx('Vuelven a los puestos de playoffs', 'Back in a playoff spot') : tx('Fuera de los playoffs', 'Out of the playoff places'), text: placeText(s) });
    inside = s.inside;
  }
  chapters.sort((a, b) => (a.to ?? a.date).localeCompare(b.to ?? b.date));
  const fell = start?.inside && since.some((s) => !s.inside);
  const r = recordOf(items);
  return {
    id: `slump-${from}`, kind: 'slump', open, from, to: open ? undefined : last, chapters,
    title: fell ? (start.rank === 1 || start.leader ? tx('Del liderato a quedarse fuera', 'From first place to the outside') : tx('De los playoffs a quedarse fuera', 'From a playoff spot to the outside')) : tx(`El bache de ${monthOf(from)}`, `The ${monthOf(from)} slump`),
    text: over ? tx(`Empezó con ${word(groups[0].length)} derrotas seguidas y acabó en remontada, con tres victorias.`, `It began with ${word(groups[0].length)} losses in a row and ended in a comeback, with three wins.`)
      : open ? tx(`Llevan un ${wlo(r)} desde el ${shortDate(from)}.`, `They are ${wlo(r)} since ${shortDate(from)}.`) : tx(`Fueron ${wlo(r)} entre el ${shortDate(from)} y el ${shortDate(last)}.`, `They went ${wlo(r)} between ${shortDate(from)} and ${shortDate(last)}.`),
    next: open ? continues(x, nextGame(x)) : undefined,
    ends: open ? [
      { up: true, text: endWins(items) },
      { up: false, text: tx('Mientras no lleguen, cada derrota la alarga', 'Until then, every loss makes it longer') },
    ] : [],
  };
}

/** What is missing to close a slump. */
function endWins(items: Item[]): string {
  let run = 0;
  for (let i = items.length - 1; i >= 0 && won(items[i].result); i--) run++;
  const n = RECOVERY - run;
  return run ? tx(n === 1 ? 'Con una victoria más se cierra como una remontada' : `Con ${word(n)} victorias seguidas más se cierra como una remontada`, n === 1 ? 'One more win closes it as a comeback' : `${cap(word(n))} more wins in a row close it as a comeback`)
    : tx('Con tres victorias seguidas se cierra como una remontada', 'Three wins in a row close it as a comeback');
}

const gameDay = ({ v }: Context, y: Table) => (v.whole && v.games[played(toRecord(y.rows[v.me.abbr])) - 1]?.date) || y.date;
const days = (a: string, b: string) => (new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 864e5;
function placeAround(x: Context, from: string, to: string): Standing | undefined {
  const y = tablesAt(x.v, x.n).filter((s) => s.date >= from && days(to, s.date) <= 3).pop();
  return y && standingIn(x.v, y);
}
const placeText = (s: Standing) => s.inside
  ? s.gap ? tx(`Tienen ${s.gap === 1 ? 'un punto' : `${s.gap} puntos`} de margen.`, `They are ${s.gap === 1 ? 'one point' : `${s.gap} points`} clear.`) : tx('Entran sin margen, empatados a puntos.', 'They get in level on points.')
  : s.gap ? tx(`Están a ${s.gap === 1 ? 'un punto' : `${s.gap} puntos`} de la última plaza.`, `They are ${s.gap === 1 ? 'one point' : `${s.gap} points`} from the last spot.`) : tx('Están empatados a puntos con la última plaza.', 'They are level on points with the last spot.');

/** «Ganan 4-3 a los Rangers.» */
function line(x: Context, { game, result }: Item): string {
  const name = x.name(game.rival), s = score(won(result) ? result : [result[0], result[1], result[2]]);
  const at = game.away ? tx(' fuera de casa', ' on the road') : tx(' en casa', ' at home');
  return won(result) ? tx(`Ganan a los ${name}${at} (${s}).`, `They beat the ${name}${at} (${s}).`) : tx(`Pierden con los ${name}${at} (${s}).`, `They lose to the ${name}${at} (${s}).`);
}

/* Trades --------------------------------------------------------------------------- */

const lastName = (name: string) => name.split(' ').slice(1).join(' ') || name;

function tradeStories(x: Context): Storyline[] {
  const { v, n } = x, me = v.me.abbr;
  const mine = (v.f.log ?? []).filter((e) => e.kind === 'trade' && inSeason(v.f.season)(e) && e.players.some((p) => p.from === me || p.to === me));
  const value = (e: LogEntry) => Math.max(...e.players.map((p) => v.f.players.find((y) => y.id === p.id)?.overall ?? 0));
  // The games of the day of the trade come after it: you make it before playing.
  const stories = mine.flatMap((e): (Storyline & { value: number })[] => {
    const first = v.games.findIndex((g) => g.date >= e.d);
    if (first < 0 || first > n || (first === n && n < v.done)) return [];
    const gone = e.players.filter((p) => p.from === me), came = e.players.filter((p) => p.to === me);
    const best = (list: typeof gone) => [...list].sort((a, b) => ovr(b.id) - ovr(a.id))[0];
    const ovr = (id: string) => v.f.players.find((p) => p.id === id)?.overall ?? 0;
    const star = best([...gone, ...came]);
    const partner = best(gone)?.to ?? best(came)!.from;
    const team = x.name(partner);
    const names = (list: typeof gone) => listNames(list.map((p) => p.name));
    const after = v.games.slice(first, n).map((game, k) => ({ game, result: v.resultOf(game), i: first + k }));
    const known = after.every((y) => y.result) ? (after as Item[]) : undefined;
    const prior = v.games.slice(0, first).map((game, i) => ({ game, result: v.resultOf(game), i }));
    const was = prior.length >= MIN_GAMES && prior.every((y) => y.result) ? recordOf(prior as Item[]) : undefined;
    const chapters: Chapter[] = [{
      date: e.d, tone: 'plain', title: tx('El traspaso', 'The trade'),
      text: gone.length && came.length ? tx(`${names(gone)} a los ${team}, a cambio de ${names(came)}.`, `${names(gone)} to the ${team} for ${names(came)}.`)
        : gone.length ? tx(`${names(gone)} a los ${team}.`, `${names(gone)} to the ${team}.`) : tx(`Llega ${names(came)} desde los ${team}.`, `${names(came)} in from the ${team}.`),
    }];
    for (const k of LOOK_BACK) {
      if (!known || known.length < k) break;
      const r = recordOf(known.slice(0, k));
      const better = was ? pointsPct(r) >= pointsPct(was) : pointsPct(r) >= 0.5;
      chapters.push({ date: known[k - 1].game.date, tone: better ? 'ok' : 'bad', title: tx(`${cap(k === 10 ? 'diez' : String(k))} partidos después`, `${cap(k === 10 ? 'ten' : String(k))} games later`), text: tx(`Llevan un ${wlo(r)}${was ? `; antes iban ${wlo(was)}` : ''}.`, `They are ${wlo(r)}${was ? `; before it they were ${wlo(was)}` : ''}.`) });
    }
    // Meeting the other team is part of the story.
    const left = gone.filter((p) => v.f.players.find((y) => y.id === p.id)?.team === teamByAbbr(v.f, partner)?.name);
    const known2 = after.filter((y) => y.game.rival === partner && y.result) as Item[];
    known2.forEach((y, k) => chapters.push({ date: y.game.date, tone: won(y.result) ? 'ok' : 'bad', title: k ? tx(`Otra vez los ${team}`, `The ${team} again`) : left.length ? tx(`El reencuentro con ${lastName(best(left).name)}`, `Facing ${lastName(best(left).name)}`) : tx(`Cara a cara con los ${team}`, `Face to face with the ${team}`), text: line(x, y) }));
    chapters.sort((a, b) => a.date.localeCompare(b.date));
    const meeting = v.games.slice(n).find((g) => g.rival === partner);
    const open = !x.ended && (after.length < TRADE_GAMES || (!!meeting && !known2.length));
    const r = known?.length ? recordOf(known) : undefined;
    const who = left.length ? lastName(best(left).name) : '';
    return [{
      id: `trade-${e.id}`, kind: 'trade', open, from: e.d, to: open ? undefined : [e.d, ...after.map((y) => y.game.date)].pop(), chapters, rival: partner, value: value(e),
      title: gone.length && came.length ? tx(`${lastName(best(came).name)} por ${lastName(best(gone).name)}`, `${lastName(best(came).name)} for ${lastName(best(gone).name)}`) : tx(`El traspaso de ${lastName(star.name)}`, `The ${lastName(star.name)} trade`),
      text: r && played(r) ? tx(`Desde el traspaso, el equipo va ${wlo(r)}.${was ? ` Antes iba ${wlo(was)}.` : ''}`, `Since the trade the team is ${wlo(r)}.${was ? ` Before it, ${wlo(was)}.` : ''}`) : chapters[0].text,
      next: !open ? undefined : meeting ? (who
        ? meeting.away ? tx(`Sigue el ${shortDate(meeting.date)}: visitan a los ${team} de ${who}`, `Goes on ${shortDate(meeting.date)}: they visit ${who}'s ${team}`) : tx(`Sigue el ${shortDate(meeting.date)}: ${who} vuelve con los ${team}`, `Goes on ${shortDate(meeting.date)}: ${who} is back with the ${team}`)
        : tx(`Sigue el ${shortDate(meeting.date)} contra los ${team}`, `Goes on ${shortDate(meeting.date)} against the ${team}`))
        : continues(x, nextGame(x)),
      ends: [],
    }];
  });
  // Only the trades that move the needle: the two with the best players.
  return stories.sort((a, b) => b.value - a.value).slice(0, 2).map(({ value: _, ...s }) => s);
}
const listNames = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} ${tx(`y ${word(names.length - 2)} más`, `and ${word(names.length - 2)} more`)}` : list(names));

/* Rivals --------------------------------------------------------------------------- */

function rivalStories(x: Context): Storyline[] {
  const { v, n } = x;
  return [...new Set(v.games.slice(0, n).map((g) => g.rival))].flatMap((rival): Storyline[] => {
    const met = v.games.slice(0, n).filter((g) => g.rival === rival);
    if (!met.every(v.resultOf)) return [];
    const items = met.map((game) => ({ game, result: v.resultOf(game)!, i: 0 }));
    const first = items.findIndex((y) => won(y.result));
    const lost = first < 0 ? items.length : first;
    if (lost < HOODOO) return [];
    const name = x.name(rival), rest = v.games.slice(n).filter((g) => g.rival === rival);
    const settled = first >= 0;
    // In the later seasons, a calendar with gaps does not say whether they meet again.
    const open = !settled && (rest.length > 0 || !v.whole);
    // Two meetings and no more are too few to call it a jinx.
    if (!settled && !open && lost <= HOODOO) return [];
    const story = settled ? items.slice(0, first + 1) : items;
    const next = rest[0];
    const where = next && (next.away ? tx(`en ${cityOf(teamByAbbr(v.f, rival), rival)}`, `in ${cityOf(teamByAbbr(v.f, rival), rival)}`) : tx('en casa', 'at home'));
    return [{
      id: `rival-${rival}`, kind: 'rival', open, from: story[0].game.date, to: open ? undefined : story[story.length - 1].game.date, rival,
      title: settled ? tx(`Cuenta saldada con los ${name}`, `Even with the ${name}`) : tx(`Los ${name} se les atragantan`, `They cannot beat the ${name}`),
      chapters: story.map((y, k) => ({ date: y.game.date, tone: won(y.result) ? 'ok' : 'bad', title: won(y.result) ? tx('Por fin', 'At last') : k ? tx(k === 1 ? 'Otra derrota' : `Y ya son ${word(k + 1)}`, k === 1 ? 'Another loss' : `That makes ${word(k + 1)}`) : tx('El primer golpe', 'The first blow'), text: line(x, y) })),
      text: settled ? tx(`Ganaron a la ${['', '', 'tercera', 'cuarta', 'quinta'][lost] ?? 'última'}, tras ${word(lost)} derrotas.`, `They won at the ${['', '', 'third', 'fourth', 'fifth'][lost] ?? 'last'} attempt, after ${word(lost)} losses.`)
        : open ? tx(`Han perdido los ${word(lost)} duelos de esta temporada.`, `They have lost ${lost === 2 ? 'both' : `all ${word(lost)}`} meetings this season.`) : tx(`Perdieron los ${word(lost)} duelos de la temporada.`, `They lost ${lost === 2 ? 'both' : `all ${word(lost)}`} meetings of the season.`),
      next: open && next ? tx(`Sigue el ${shortDate(next.date)} ${where}`, `Goes on ${shortDate(next.date)} ${where}`) : undefined,
      ends: open ? [{ up: true, text: tx('Ganarles un partido salda la cuenta', 'Beating them once settles the score') }] : [],
    }];
  });
}

/* In the news ---------------------------------------------------------------------- */

export interface StoryNews { label: string; title: string; text: string }

/** The open story a game to come belongs to. `n`: games played before it. */
export function storyBefore(v: SeasonView, n: number): StoryNews | undefined {
  const game = v.games[n];
  const open = storylines(v, n).filter((s) => s.open);
  const s = open.find((y) => y.kind !== 'slump' && y.kind !== 'streak' && y.rival === game?.rival) ?? open.find((y) => y.kind === 'slump' || y.kind === 'streak');
  if (!s) return undefined;
  const end = s.ends[0]?.text;
  return { label: `${tx('La trama · Capítulo', 'The story · Chapter')} ${s.chapters.length + 1}`, title: s.title, text: `${s.text}${end ? ` ${end}.` : ''}` };
}

/** The chapter a game you played adds to a story. `n`: its number, counting it. */
export function storyAfter(v: SeasonView, n: number): StoryNews | undefined {
  const game = v.games[n - 1];
  if (!game) return undefined;
  const all = storylines(v, n);
  const chapterOf = (s: Storyline) => s.chapters.map((c) => c.to ?? c.date).lastIndexOf(game.date);
  const fresh = all.filter((s) => chapterOf(s) >= 0);
  // A story that ends today comes first, then the one about this rival.
  const s = fresh.find((y) => !y.open) ?? fresh.find((y) => y.rival === game.rival) ?? fresh[0];
  if (!s) return undefined;
  const k = chapterOf(s), chapter = s.chapters[k];
  const end = s.ends[0]?.text;
  return { label: `${s.title} · ${tx('Capítulo', 'Chapter')} ${k + 1}`, title: chapter.title, text: `${s.text}${end ? ` ${end}.` : ''}` };
}
