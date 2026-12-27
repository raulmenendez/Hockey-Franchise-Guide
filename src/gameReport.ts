/** The report of a game you played, told from its result and the stats of its last screen: only what they say, with nothing made up. */
import { tx } from './i18n';
import { STATS, statNumber } from './gameStats';
import { cap, cityOf, lastOnes, placeLine, placeOf, runs, score, word, type Played } from './gameStory';
import { nickname, teamByAbbr, type LeagueTeam } from './league';
import { isWhole, ownCalendar } from './mySchedule';
import { toRecord } from './realLeague';
import { gameKey, played, record, shortDate, wlo, won, type Game } from './schedule';
import type { Franchise, GameStats, Rec, Score, StatKey } from './types';

export interface ReportPart { title: string; text: string; /** Your last results, up to this game */ last?: Score[] }
export interface GameReport { lead: string; parts: ReportPart[] }

type Pair = [number, number];
/** Both numbers of a stat, or undefined when one is not known. */
function pairOf(stats: GameStats, key: StatKey): Pair | undefined {
  const own = stats[key];
  const { format } = STATS.find((s) => s.key === key)!;
  return own?.[0] && own[1] ? [statNumber(format, own[0]), statNumber(format, own[1])] : undefined;
}
/** Which side has clearly more of something: 0 yours, 1 the rival's, null when it is close. */
const ahead = (p: Pair | undefined, share = 0.56): 0 | 1 | null => {
  if (!p || p[0] + p[1] === 0) return null;
  const x = p[0] / (p[0] + p[1]);
  return x >= share ? 0 : x <= 1 - share ? 1 : null;
};
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const goals = (n: number) => tx(n === 1 ? 'un gol' : `${word(n)} goles`, n === 1 ? 'one goal' : `${word(n)} goals`);

/** Who carried the game, by shots and time on attack: 0 yours, 1 the rival, 'even', 'split' when each one led in one; undefined when neither is known. */
type Control = 0 | 1 | 'even' | 'split' | undefined;
function controlOf(shots?: Pair, attack?: Pair): Control {
  if (!shots && !attack) return undefined;
  const [a, b] = [ahead(shots), ahead(attack)];
  if (a !== null && b !== null) return a === b ? a : 'split';
  return a ?? b ?? 'even';
}

export function gameReport(f: Franchise, x: {
  game: Game; result: Score; stats: GameStats; me: LeagueTeam; rival?: LeagueTeam; teams: LeagueTeam[];
  /** Your games of the season, oldest first */ games: Game[]; resultOf: (g: Game) => Score | null; /** Your standings */ rows?: Record<string, Rec>;
}): GameReport {
  const { game, result: r, stats, me, rival, games, resultOf } = x;
  const names = [nickname(me), rival ? nickname(rival) : game.rival];
  const [mine, them] = names;
  const win = won(r);
  const gap = Math.abs(r[0] - r[1]);
  const [shots, attack, passing, faceoffs, hits, penalties] = (['shots', 'attack', 'passing', 'faceoffs', 'hits', 'penalties'] as const).map((k) => pairOf(stats, k));
  const control = controlOf(shots, attack);
  const before = games.filter((g) => g.date < game.date);
  const after = games.filter((g) => g.date > game.date);

  /* The opening: the result, and whether the play went the same way. */
  const place = game.away ? tx(`en ${cityOf(rival, game.rival)}`, `in ${cityOf(rival, game.rival)}`) : tx('en casa', 'at home');
  const end = `(${score([r[0], r[1]])})`;
  const opening = r[2]
    ? win ? tx(`Los ${mine} ganaron a los ${them} ${place} ${end}, pero les hizo falta más que el tiempo reglamentario.`, `The ${mine} beat the ${them} ${place} ${end}, but regulation was not enough.`)
      : tx(`Los ${mine} aguantaron el empate hasta el final del tiempo reglamentario, pero cayeron ante los ${them} ${place} ${end}. Se llevan un punto.`, `The ${mine} were level at the end of regulation but lost to the ${them} ${place} ${end}. They take a point.`)
    : win
      ? r[1] === 0 ? tx(`Los ${mine} ganaron a los ${them} ${place} sin encajar un solo gol ${end}.`, `The ${mine} shut out the ${them} ${place} ${end}.`)
        : gap >= 4 ? tx(`Los ${mine} golearon a los ${them} ${place} ${end}.`, `The ${mine} routed the ${them} ${place} ${end}.`)
        : gap === 1 ? tx(`Los ${mine} ganaron por un solo gol a los ${them} ${place} ${end}.`, `The ${mine} beat the ${them} by a single goal ${place} ${end}.`)
        : tx(`Los ${mine} ganaron a los ${them} ${place} ${end}.`, `The ${mine} beat the ${them} ${place} ${end}.`)
      : r[0] === 0 ? tx(`Los ${mine} se quedaron sin marcar ante los ${them} ${place} ${end}.`, `The ${mine} were shut out by the ${them} ${place} ${end}.`)
        : gap >= 4 ? tx(`Los ${mine} cayeron goleados ante los ${them} ${place} ${end}.`, `The ${mine} were routed by the ${them} ${place} ${end}.`)
        : gap === 1 ? tx(`Los ${mine} perdieron por un solo gol ante los ${them} ${place} ${end}.`, `The ${mine} lost to the ${them} by a single goal ${place} ${end}.`)
        : tx(`Los ${mine} perdieron ante los ${them} ${place} ${end}.`, `The ${mine} lost to the ${them} ${place} ${end}.`);
  /** What the side that carried the game did more of. */
  const more = (side: 0 | 1) => {
    const [s, a] = [ahead(shots) === side, ahead(attack) === side];
    return s && a ? tx('tiraron más y atacaron durante más tiempo', 'they shot more and spent longer on attack') : s ? tx('tiraron más', 'they shot more') : tx('atacaron durante más tiempo', 'they spent longer on attack');
  };
  const verdict = control === 0
    ? win ? tx(`El resultado hace justicia al juego: ${more(0)}.`, `The score matches their game: ${more(0)}.`) : tx(`Hicieron más que su rival, porque ${more(0)}, pero no les bastó.`, `They did more than their rival, as ${more(0)}, but it was not enough.`)
    : control === 1
      ? win ? tx(`Ganaron con menos juego que los ${them}, que ${more(1)}.`, `They won with less of the play than the ${them}, who ${more(1).replace('they ', '')}.`) : tx(`Los ${them} también fueron superiores en el juego: ${more(1)}.`, `The ${them} also had the better of the play: ${more(1)}.`)
      : control === 'even' ? gap >= 3 ? tx('El juego estuvo más igualado que el marcador.', 'The play was closer than the score.') : tx('El juego estuvo igualado.', 'The play was even.') : '';

  /* The play. */
  const play: string[] = [];
  const shotSide = shots && (shots[0] === shots[1] ? null : shots[0] > shots[1] ? 0 : 1);
  const attackSide = ahead(attack, 0.52);
  const timesOf = (n: number) => (n === 3 ? tx('el triple', 'three times as many') : n > 3 ? tx('más del triple', 'over three times as many') : n === 2 ? tx('el doble', 'twice as many') : n > 2 ? tx('más del doble', 'over twice as many') : '');
  const lineOf = (side: 0 | 1, p: Pair, text: (a: number, b: number) => string) => text(p[side], p[1 - side]);
  const onAttack = attack && (attackSide === null
    ? tx(`El tiempo en ataque fue casi el mismo: ${clock(attack[0])} los ${mine} y ${clock(attack[1])} los ${them}.`, `Time on attack was almost the same: ${clock(attack[0])} for the ${mine} and ${clock(attack[1])} for the ${them}.`)
    : lineOf(attackSide, attack, (a, b) => tx(`pasaron ${clock(a)} en ataque, frente a ${clock(b)} de los ${names[1 - attackSide]}.`, `spent ${clock(a)} on attack, against ${clock(b)} for the ${names[1 - attackSide]}.`)));
  const inShots = shots && (shotSide == null
    ? tx(`Los dos equipos tiraron las mismas veces (${shots[0]})`, `Both teams took the same number of shots (${shots[0]})`)
    : lineOf(shotSide, shots, (a, b) => { const times = b ? timesOf(a / b) : ''; return tx(`Los ${names[shotSide]} ganaron en tiros por ${a} a ${b}${times && `, ${times}`}`, `The ${names[shotSide]} led ${a} to ${b} in shots${times && `, ${times}`}`); }));
  // One sentence when the same team leads in both.
  if (inShots && onAttack && attackSide !== null && attackSide === shotSide) play.push(`${inShots}${/, /.test(inShots) ? ',' : ''}${tx(' y ', ' and ')}${onAttack}`);
  else {
    if (inShots) play.push(`${inShots}.`);
    if (onAttack) play.push(attackSide === null ? onAttack : `${tx('Los', 'The')} ${names[attackSide]} ${onAttack}`);
  }
  if (passing && Math.abs(passing[0] - passing[1]) >= 3) {
    const side = passing[0] > passing[1] ? 0 : 1;
    play.push(tx(`Los ${names[side]} acertaron más con el pase (${stats.passing![side]} por ${stats.passing![1 - side]}).`, `The ${names[side]} were sharper with their passes (${stats.passing![side]} to ${stats.passing![1 - side]}).`));
  }
  const draws = ahead(faceoffs, 0.58);
  if (faceoffs && draws !== null && faceoffs[0] + faceoffs[1] >= 8) play.push(tx(`En los saques mandaron los ${names[draws]}, con ${faceoffs[draws]} de ${faceoffs[0] + faceoffs[1]}.`, `The ${names[draws]} ruled the faceoffs, winning ${faceoffs[draws]} of ${faceoffs[0] + faceoffs[1]}.`));
  if (hits && Math.abs(hits[0] - hits[1]) >= 5) {
    const side = hits[0] > hits[1] ? 0 : 1;
    play.push(tx(`Los ${names[side]} jugaron más duro: ${hits[side]} cargas por ${hits[1 - side]}.`, `The ${names[side]} played it harder: ${hits[side]} hits to ${hits[1 - side]}.`));
  }
  const playTitle = control === 0 || control === 1 ? tx(`Los ${names[control]} llevaron el partido`, `The ${names[control]} carried the game`)
    : control === 'split' ? tx(`Más tiros de los ${names[ahead(shots)!]}, más ataque de los ${names[ahead(attack)!]}`, `More shots for the ${names[ahead(shots)!]}, more attack for the ${names[ahead(attack)!]}`)
    : control === 'even' ? tx('Un juego igualado', 'An even game') : tx('El juego', 'The play');

  /* The goals. After regulation the last one may be the shootout's, which is not a shot. */
  const [winner, loser] = win ? [0, 1] as const : [1, 0] as const;
  const scoring: string[] = [];
  const rate = shots && !r[2] && shots.every((n, i) => n >= r[i]! && n > 0) ? ([r[0] / shots[0], r[1] / shots[1]] as Pair) : undefined;
  if (rate) {
    const shotsOf = (i: 0 | 1) => tx(shots![i] === 1 ? 'un tiro' : `${shots![i]} tiros`, shots![i] === 1 ? 'one shot' : `${shots![i]} shots`);
    const line = (i: 0 | 1) => (r[i] ? tx(`los ${names[i]} hicieron ${goals(r[i])} con ${shotsOf(i)}`, `the ${names[i]} scored ${goals(r[i])} on ${shotsOf(i)}`) : tx(`los ${names[i]} se quedaron a cero con ${shotsOf(i)}`, `the ${names[i]} got nothing from ${shotsOf(i)}`));
    scoring.push(`${cap(line(winner))}; ${r[loser] ? tx(`los ${names[loser]}, ${goals(r[loser])} con ${shotsOf(loser)}`, `the ${names[loser]}, ${goals(r[loser])} on ${shotsOf(loser)}`) : line(loser)}.`);
  }
  const pp = stats.powerPlays?.map((s) => (s ? (s.split('/').map(Number) as Pair) : undefined));
  if (pp?.[0] && pp[1]) {
    const line = (i: 0 | 1) => {
      const [g, n] = pp[i]!;
      if (!n) return tx(`los ${names[i]} no tuvieron ninguna`, `the ${names[i]} had none`);
      if (n === 1) return g ? tx(`los ${names[i]} aprovecharon la única que tuvieron`, `the ${names[i]} scored on the only one they had`) : tx(`los ${names[i]} no aprovecharon la única que tuvieron`, `the ${names[i]} wasted the only one they had`);
      return g ? tx(`los ${names[i]} marcaron en ${word(g)} de ${word(n)}`, `the ${names[i]} scored on ${word(g)} of ${word(n)}`) : tx(`los ${names[i]} no aprovecharon ninguna de sus ${word(n)}`, `the ${names[i]} wasted all ${word(n)} of theirs`);
    };
    scoring.push(!pp[0][1] && !pp[1][1] ? tx('No hubo superioridades.', 'There were no power plays.') : tx(`En superioridad, ${line(0)}; ${line(1)}.`, `On the power play, ${line(0)}; ${line(1)}.`));
  }
  const short = pairOf(stats, 'shorthanded');
  for (const i of [0, 1] as const) if (short && short[i] > 0) scoring.push(tx(`Los ${names[i]} marcaron ${goals(short[i])} en inferioridad.`, `The ${names[i]} scored ${goals(short[i])} shorthanded.`));
  if (penalties && Math.abs(penalties[0] - penalties[1]) >= 240) {
    const side = penalties[0] > penalties[1] ? 0 : 1;
    scoring.push(tx(`Los ${names[side]} sumaron ${clock(penalties[side])} de penalización, por ${clock(penalties[1 - side])} de los ${names[1 - side]}.`, `The ${names[side]} took ${clock(penalties[side])} in penalties, to ${clock(penalties[1 - side])} for the ${names[1 - side]}.`));
  }
  // «Matchup», before their next meeting, says who was the first star of this one.
  const again = after.find((g) => g.rival === game.rival);
  const later = again && f.previews?.[gameKey(again)];
  if (later?.star?.name && later.last?.[0] === r[0] && later.last[1] === r[1]) scoring.push(tx(`${later.star.name} fue la primera estrella del partido.`, `${later.star.name} was the first star of the game.`));
  const byPower = !r[2] && pp?.[0] && pp[1] && pp[winner]![0] - pp[loser]![0] >= gap;
  const goalsTitle = byPower ? tx('La superioridad marcó la diferencia', 'The power play made the difference')
    : !r[2] && r[loser] === 0 ? tx(`Los ${names[loser]}, sin gol`, `No goals for the ${names[loser]}`)
    : rate && rate[winner] >= rate[loser] * 1.5 ? tx(`Más puntería de los ${names[winner]}`, `The ${names[winner]} finished better`)
    : rate && control === loser ? tx(`A los ${names[loser]} les faltó gol`, `The ${names[loser]} could not finish`)
    : tx('Los goles', 'The goals');

  /* What it leaves: the run, the record, the meetings and what comes next. */
  const leaves: string[] = [];
  const list: Played[] = lastOnes([...before, game], (g) => (g === game ? r : resultOf(g)));
  const [run, prior] = runs(list);
  // From three on, the title says it.
  if (run.n === 2) leaves.push(win ? tx(`Los ${mine} suman ${word(run.n)} victorias seguidas.`, `The ${mine} have won ${word(run.n)} in a row.`) : tx(`Los ${mine} suman ${word(run.n)} derrotas seguidas.`, `The ${mine} have lost ${word(run.n)} in a row.`));
  else if (run.n === 1 && prior.n >= 2) leaves.push(win ? tx(`Los ${mine} cortan una racha de ${word(prior.n)} derrotas.`, `The ${mine} end a ${word(prior.n)}-game losing streak.`) : tx(`A los ${mine} se les acaba una racha de ${word(prior.n)} victorias.`, `The ${mine} see a ${word(prior.n)}-game winning streak end.`));
  // From the second season on a month of your calendar may be missing: nothing is said that adds up every game before.
  const whole = !ownCalendar(f) || isWhole(games);
  const latest = !after.some((g) => resultOf(g));
  // The standings are today's: they only go with your last game.
  const row = latest ? x.rows?.[me.abbr] : undefined;
  const balance = row?.some((n) => n > 0) ? toRecord(row) : whole && list.length === before.length + 1 ? record(list.map((p) => p.game), (g) => (g === game ? r : resultOf(g))) : undefined;
  if (balance && played(balance) > 1) leaves.push(tx(`Su balance queda en ${wlo(balance).replace(/-/g, '\u2011')}.`, `Their record is now ${wlo(balance).replace(/-/g, '\u2011')}.`));
  const spot = row && placeOf(x.teams, me, Object.entries(x.rows!).map(([abbr, y]) => ({ abbr, ...toRecord(y) })));
  if (spot) leaves.push(placeLine(spot, false));
  const met = before.filter((g) => g.rival === game.rival);
  if (whole && met.length && met.every((g) => resultOf(g))) {
    const wins = met.filter((g) => won(resultOf(g)!)).length + Number(win), n = met.length + 1;
    leaves.push(wins === n ? tx(`Han ganado los ${word(n)} duelos de la temporada con los ${them}.`, `They have won all ${word(n)} meetings with the ${them} this season.`)
      : wins === 0 ? tx(`Han perdido los ${word(n)} duelos de la temporada con los ${them}.`, `They have lost all ${word(n)} meetings with the ${them} this season.`)
      : tx(`Han ganado ${wins === 1 ? 'uno' : word(wins)} de los ${word(n)} duelos de la temporada con los ${them}.`, `They have won ${word(wins)} of the ${word(n)} meetings with the ${them} this season.`));
  } else if (whole && !met.length) leaves.push(tx(`Era el primer duelo de la temporada con los ${them}.`, `It was the first meeting with the ${them} this season.`));
  if (latest && after[0]) {
    const [g] = after;
    const team = teamByAbbr(f, g.rival);
    const other = team ? nickname(team) : g.rival;
    if (g.rival === game.rival) leaves.push(g.away ? tx(`Su próximo partido, el ${shortDate(g.date)}, es otra vez contra los ${them}, a domicilio.`, `Their next game, on ${shortDate(g.date)}, is against the ${them} again, on the road.`) : tx(`Su próximo partido, el ${shortDate(g.date)}, es otra vez contra los ${them}, en casa.`, `Their next game, on ${shortDate(g.date)}, is against the ${them} again, at home.`));
    else leaves.push(g.away ? tx(`Lo siguiente, el ${shortDate(g.date)}, es la visita a los ${other}.`, `Next, on ${shortDate(g.date)}, they visit the ${other}.`) : tx(`Lo siguiente, el ${shortDate(g.date)}, es recibir a los ${other}.`, `Next, on ${shortDate(g.date)}, they host the ${other}.`));
  }

  return {
    lead: [opening, verdict].filter(Boolean).join(' '),
    parts: [
      { title: playTitle, text: play.join(' ') },
      { title: goalsTitle, text: scoring.join(' ') },
      { title: run.n >= 3 ? win ? tx(`${cap(word(run.n))} victorias seguidas`, `${cap(word(run.n))} wins in a row`) : tx(`${cap(word(run.n))} derrotas seguidas`, `${cap(word(run.n))} losses in a row`) : tx(`Cómo quedan los ${mine}`, `Where it leaves the ${mine}`), text: leaves.join(' '), last: list.slice(-5).map((p) => p.result) },
    ].filter((p) => p.text),
  };
}
