/** The games that come after one, told in a few sentences: trips, days in a row and the hardest rival. */
import { tx } from './i18n';
import { cap, cityOf, word } from './gameStory';
import { nickname, teamByAbbr } from './league';
import { isWhole, ownCalendar } from './mySchedule';
import { realLines, toRecord } from './realLeague';
import { addDays, played, pointsPct, shortDate, wlo, type Game, type Record3, type Schedule } from './schedule';
import type { Franchise, Rec } from './types';

/** Games it looks at. */
const SHOWN = 5;
/** A longer wait between two games may be a month you have not uploaded. */
const MAX_WAIT = 12;

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')}${tx(' y ', ' and ')}${names[names.length - 1]}`);

/** `games`: your season, oldest first. `rows`: your standings, only when they are of that day. */
export function nextStretch(f: Franchise, s: Schedule, game: Game, games: Game[], rows?: Record<string, Rec>): { title: string; text: string; games: Game[] } | undefined {
  const sure = !ownCalendar(f) || isWhole(games);
  const all: Game[] = [];
  for (const g of games.filter((x) => x.date > game.date)) {
    if (!sure && g.date > addDays((all[all.length - 1] ?? game).date, MAX_WAIT)) break;
    all.push(g);
  }
  if (!all.length) return undefined;
  const next = all.slice(0, SHOWN);
  const nick = (g: Game) => { const team = teamByAbbr(f, g.rival); return team ? nickname(team) : g.rival; };
  /** Games in a row at the same place from one on; `open` when the known ones end before the stretch does. */
  const stretch = (from: number) => {
    let n = 1;
    while (all[from + n] && all[from + n].away === all[from].away) n++;
    const open = !sure && from + n === all.length;
    return { n, open, games: all.slice(from, from + n) };
  };
  const count = (x: { n: number; open: boolean }) => (x.open ? tx(`al menos ${word(x.n)}`, `at least ${word(x.n)}`) : word(x.n));
  const cities = (gs: Game[]) => { const names = [...new Set(gs.map((g) => cityOf(teamByAbbr(f, g.rival), g.rival)))]; return names.length > 6 ? '' : list(names); };
  const rivals = (gs: Game[]) => list([...new Set(gs.map((g) => tx(`los ${nick(g)}`, `the ${nick(g)}`)))]);

  const text: string[] = [];
  const first = stretch(0);
  const [g] = next;
  const on = shortDate(g.date);
  const again = g.rival === game.rival;
  let title = tx('Lo que viene', 'What comes next');
  // A trip already on counts the away games up to this one.
  let gone = 0;
  for (let i = games.indexOf(game); i >= 0 && games[i].away; i--) gone++;
  // The first trip after a few games at home.
  const at = next.findIndex((x, i) => i > 0 && x.away && !next[i - 1].away);
  const trip = at > 0 ? stretch(at) : undefined;
  const ahead = trip && trip.n >= 3;
  if (g.away && gone && gone + first.n >= 3) {
    const where = cities(first.games);
    title = tx('La gira continúa', 'The road trip goes on');
    text.push(first.n === 1 && !first.open ? tx(`A la gira le queda un partido fuera de casa, el ${on} contra los ${nick(g)}.`, `The road trip has one game left, on ${on} against the ${nick(g)}.`)
      : tx(`Siguen fuera de casa: les quedan ${count(first)} partidos seguidos a domicilio${where && `, en ${where}`}. El primero es el ${on}.`, `They stay on the road: ${count(first)} more away games in a row${where && `, in ${where}`}. The first one is on ${on}.`));
  } else if (g.away && first.n >= 3) {
    const where = cities(first.games);
    title = tx('Toca hacer las maletas', 'Time to pack the bags');
    text.push(tx(`Empieza una gira de ${count(first)} partidos seguidos fuera de casa${where && `, en ${where}`}. El primero es el ${on}.`, `A road trip of ${count(first)} games in a row starts${where && `, in ${where}`}. The first one is on ${on}.`));
  } else if (first.n >= 3) {
    title = tx('Varios partidos en casa', 'A long stay at home');
    text.push(game.away ? tx(`Vuelven a casa para jugar allí ${count(first)} partidos seguidos. El primero, el ${on}, es contra los ${nick(g)}.`, `They go back home for ${count(first)} games in a row. The first one, on ${on}, is against the ${nick(g)}.`)
      : tx(`Se quedan en casa: ${count(first)} partidos seguidos más como locales. El primero, el ${on}, es contra los ${nick(g)}.`, `They stay at home for ${count(first)} more games in a row. The first one, on ${on}, is against the ${nick(g)}.`));
  } else {
    text.push(again
      ? g.away ? tx(`Su próximo partido, el ${on}, es otra vez contra los ${nick(g)}, a domicilio.`, `Their next game, on ${on}, is against the ${nick(g)} again, on the road.`) : tx(`Su próximo partido, el ${on}, es otra vez contra los ${nick(g)}, en casa.`, `Their next game, on ${on}, is against the ${nick(g)} again, at home.`)
      : g.away ? tx(`Lo siguiente, el ${on}, es la visita a los ${nick(g)}.`, `Next, on ${on}, they visit the ${nick(g)}.`) : tx(`Lo siguiente, el ${on}, es recibir a los ${nick(g)}.`, `Next, on ${on}, they host the ${nick(g)}.`));
    // With a trip ahead, the row of rivals already says it.
    if (next[1] && !ahead) {
      const rest = next.slice(1);
      const [away, home] = [rest.filter((x) => x.away), rest.filter((x) => !x.away)];
      const parts = [home.length ? tx(`reciben a ${rivals(home)}`, `they host ${rivals(home)}`) : '', away.length ? tx(`visitan a ${rivals(away)}`, `${home.length ? '' : 'they '}visit ${rivals(away)}`) : ''].filter(Boolean);
      text.push(tx(`Después ${parts.join(' y ')}.`, `Then ${parts.join(' and ')}.`));
    }
  }
  if (ahead) {
    if (first.n < 3) title = tx('Una gira a la vista', 'A road trip ahead');
    const where = cities(trip.games);
    text.push(tx(`El ${shortDate(all[at].date)} empieza una gira de ${count(trip)} partidos seguidos fuera de casa${where && `, en ${where}`}.`, `On ${shortDate(all[at].date)} a road trip of ${count(trip)} games in a row starts${where && `, in ${where}`}.`));
  }
  const days = [game, ...next];
  const pair = days.findIndex((x, i) => days[i + 1]?.date === addDays(x.date, 1));
  if (pair === 0) text.push(tx('Juegan mañana mismo, así que no hay descanso.', 'They play again the very next day, with no rest.'));
  else if (pair > 0) text.push(tx(`El ${shortDate(days[pair].date)} y el ${shortDate(days[pair + 1].date)} juegan dos días seguidos.`, `They play two days in a row, on ${shortDate(days[pair].date)} and ${shortDate(days[pair + 1].date)}.`));

  // The hardest one, by your standings or, in the first season, by the real ones.
  const others = [...new Set(next.map((x) => x.rival))];
  const own = rows && others.every((a) => rows[a]?.some((n) => n > 0));
  const real = !own && !ownCalendar(f);
  const records: Record<string, Record3> = own ? Object.fromEntries(others.map((a) => [a, toRecord(rows[a])])) : real ? Object.fromEntries(realLines(s, game.date).filter((x) => others.includes(x.abbr)).map((x) => [x.abbr, x])) : {};
  const best = others.filter((a) => records[a] && played(records[a]) >= 10).sort((a, b) => pointsPct(records[b]) - pointsPct(records[a]))[0];
  if (best && others.length > 1 && pointsPct(records[best]) >= 0.6) {
    const name = nick(next.find((x) => x.rival === best)!);
    const wl = wlo(records[best]).replace(/-/g, '\u2011');
    text.push(real ? tx(`De estos rivales, los que mejor van en la vida real son los ${name} (${wl}).`, `Of these rivals, the best in real life are the ${name} (${wl}).`) : tx(`De estos rivales, los que mejor van son los ${name} (${wl}).`, `Of these rivals, the best so far are the ${name} (${wl}).`));
  }
  return { title, text: text.map(cap).join(' '), games: next };
}
