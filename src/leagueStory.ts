/** Your league told as the front page of a newspaper: its stories, the strongest teams and the closest races, made from what your save knows. */
import { getLang, tx } from './i18n';
import { PLACES, cap, divisionName, lastOnes, placeLine, placeOf, runs, shortDivision, word } from './gameStory';
import { MIN_GAMES } from './headline';
import { leagueKey } from './leagueResults';
import { LEAGUES, myTeam, nickname, teamsOf, type LeagueTeam } from './league';
import { ownCalendar } from './mySchedule';
import { progress, tracks, type Track } from './progress';
import { byPts, conferencePlaces, placesOf, savePower, toRecord } from './realLeague';
import { nextSpecial } from './special';
import { compareWithReal, weekBefore } from './saveStandings';
import { OPENING_DAY, addDays, gameKey, played, points, pointsPct, record, shortDate, wlo, type Game, type Record3, type Schedule } from './schedule';
import { isFirstSeason, teamsRead } from './season';
import type { Franchise, Rec, Score } from './types';

export interface Story { abbr: string; title: string; text: string; /** Points in your save and in real life after the same games, when the story is about that */ versus?: [number, number] }
export interface PowerRow { abbr: string; place: number; /** Places up (+) or down (−) in about a week; missing when there is nothing to compare with */ move?: number; why: string }
export interface Race { id: string; title: string; text: string; rows: { abbr: string; pts: number; out?: boolean }[] }
export interface LeagueStory {
  lead?: Story;
  /** About your team */
  mine?: Story;
  more: Story[];
  power: PowerRow[];
  /** The closest first; yours goes ahead when it is close */
  races: Race[];
  /** How each division has moved, yours first */
  tracks: Track[];
  /** Day of the standings the arrows compare with */
  since?: string;
  /** Teams without a record yet */
  missing: LeagueTeam[];
  /** Every record is there, but some teams have played too little to tell anything */
  young: boolean;
}

type Row = Record3 & { abbr: string };
type Kind = 'climb' | 'playoffs' | 'pace' | 'run' | 'last10' | 'roster' | 'real' | 'power' | 'first' | 'runaway' | 'leader' | 'star' | 'rout' | 'venue' | 'margin';
/** Something worth telling about a team. */
export interface Fact { kind: Kind; up: boolean; score: number; titles: string[]; text: string; versus?: [number, number] }
/** What only a league with every result knows, the real one (see src/realStory.ts). */
export interface Known {
  facts: (abbr: string) => Fact[];
  /** The game before a run of `n` results */
  beforeRun: (abbr: string, n: number, up: boolean) => string;
  /** Its own power ranking on a day, best first */
  ranking: (day: string) => { abbr: string; ovr?: number }[];
  why: (abbr: string) => string;
}

/** Days without results of the league after which its streaks are old news. */
const STALE = 7;
/** Teams with fewer points for one to be among the last of its conference. */
const FAR_BEHIND = 4;
/** Points over the second that make a division look decided. */
const CLEAR = 8;

const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const pts = (n: number) => tx(n === 1 ? '1 punto' : `${n} puntos`, n === 1 ? '1 point' : `${n} points`);
const teamsWord = (n: number) => (n === 1 ? tx('un equipo', 'one team') : tx(`${word(n)} equipos`, `${word(n)} teams`));
const ordinal = (n: number) => (getLang() === 'es' ? `${n}.ª` : `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`);
const conference = (league: string) => (league === LEAGUES[0] ? tx('Este', 'East') : tx('Oeste', 'West'));

/** The last results in a row of each team, oldest first, up to the last day of the league you noted. */
function formsOf(f: Franchise, s: Schedule, me: string | undefined, day: string): Record<string, Score[]> {
  const flip = (r?: Score): Score | undefined => r && [r[1], r[0], r[2]];
  const days = Object.keys(f.leagueResults ?? {}).map((k) => k.slice(0, 10)).filter((d) => d <= day).sort();
  const last = days[days.length - 1];
  const known = !ownCalendar(f) && !!last && last >= addDays(day, -STALE);
  const saved = (abbr: string) => (g: Game): Score | undefined => {
    if (abbr === me) return f.results?.[gameKey(g)];
    if (g.rival === me) return flip(f.results?.[`${g.date}-${abbr}`]);
    const r = f.leagueResults?.[leagueKey({ date: g.date, away: g.away ? abbr : g.rival, home: g.away ? g.rival : abbr })];
    return g.away ? r : flip(r);
  };
  return Object.fromEntries(Object.entries(s).filter(([abbr]) => abbr === me || known).map(([abbr, games]) => {
    const past = games.filter((g) => (abbr === me ? g.date < day || saved(abbr)(g) : g.date <= last));
    return [abbr, lastOnes(past, saved(abbr)).map((x) => x.result)];
  }));
}

/** «Siete victorias seguidas» */
const runText = (r: { won: boolean; n: number }) => (r.won ? tx(`${word(r.n)} victorias seguidas`, `${word(r.n)} wins in a row`) : tx(`${word(r.n)} derrotas seguidas`, `${word(r.n)} losses in a row`));

/** `rows`: your standings today (see saveRows). `ovrs`: average overall of each team (see teamOvrs). */
export function leagueStory(f: Franchise, s: Schedule, rows: Record<string, Rec> | undefined, ovrs: Record<string, number>, known?: Known): LeagueStory {
  const teams = teamsOf(f);
  const me = myTeam(f)?.abbr;
  const day = f.currentDate ?? OPENING_DAY;
  const name = (abbr: string) => { const x = teams.find((y) => y.abbr === abbr); return x ? nickname(x) : abbr; };
  // In the order of the table, which settles the ties.
  const table: Row[] = Object.entries(rows ?? {}).filter(([abbr]) => teams.some((x) => x.abbr === abbr)).map(([abbr, r]) => ({ abbr, ...toRecord(r) })).sort(byPts);
  const rowOf = (abbr: string) => table.find((r) => r.abbr === abbr);
  const missing = teams.filter((x) => !rowOf(x.abbr));
  const old = (list: Row[]) => list.length > 0 && list.every((r) => played(r) >= MIN_GAMES);
  const inLeague = (league: string) => table.filter((r) => teams.some((x) => x.abbr === r.abbr && x.league === league));
  const inDivision = (x: LeagueTeam) => inLeague(x.league).filter((r) => teams.some((y) => y.abbr === r.abbr && y.division === x.division));
  const full = (list: Row[], all: LeagueTeam[]) => list.length === all.length && old(list);
  const wholeLeague = !missing.length && old(table);

  const forms = formsOf(f, s, me, day);
  const runOf = (abbr: string) => { const list = forms[abbr] ?? []; return list.length ? runs(list.map((result) => ({ game: undefined as never, result })))[0] : undefined; };
  const last10 = (abbr: string): Record3 | undefined => {
    const list = (forms[abbr] ?? []).slice(-10);
    return list.length === 10 ? record(list as unknown as Game[], (r) => r as unknown as Score) : undefined;
  };

  /* Power ranking ------------------------------------------------------------------ */
  const abbrs = teams.map((x) => x.abbr);
  const ranked: { abbr: string; ovr?: number }[] = known ? known.ranking(day) : savePower(abbrs, rows, ovrs);
  const place = placesOf(ranked);
  const earlier = weekBefore(f);
  const comparable = earlier && abbrs.every((x) => !rows?.[x] === !earlier.rows[x]) ? earlier : undefined;
  const was = comparable ? placesOf(known ? known.ranking(comparable.date) : savePower(abbrs, comparable.rows, ovrs)) : {};
  const moveOf = (abbr: string) => (was[abbr] ? was[abbr] - place[abbr] : undefined);
  const rated = ranked.filter((x) => x.ovr).sort((a, b) => b.ovr! - a.ovr!);
  // From the second season on, only rosters read this season say who is better.
  const current = isFirstSeason(f) || teamsRead(f).size >= teams.length;
  const rosterPlace = current && rated.length === teams.length ? placesOf(rated) : {};

  /** The leader of a division whose teams are all there, and its points over the second. */
  const leads = new Map<string, number>();
  const divisions = LEAGUES.flatMap((league) => [...new Set(teams.filter((x) => x.league === league).map((x) => x.division))].map((division) => {
    const all = teams.filter((x) => x.league === league && x.division === division);
    const list = inDivision(all[0]);
    if (all.length > 1 && full(list, all)) leads.set(list[0].abbr, points(list[0]) - points(list[1]));
    return { league, division, all, list };
  }));

  const moves = progress(f, teams, rows, day);

  /** How the team did since the standings of a week ago. */
  const week = (abbr: string): Record3 | undefined => {
    const [a, b] = [comparable?.rows[abbr], rows?.[abbr]];
    if (!a || !b) return undefined;
    const r = { w: b[0] - a[0], l: b[1] - a[1], otl: (b[2] ?? 0) - (a[2] ?? 0) };
    return played(r) > 0 && r.w >= 0 && r.l >= 0 && r.otl >= 0 ? r : undefined;
  };

  const formLine = (abbr: string): string => {
    const move = moves.playoffs(abbr) ?? moves.pace(abbr);
    return [recently(abbr), move?.text].filter(Boolean).join(' ');
  };
  const recently = (abbr: string): string => {
    const run = runOf(abbr), ten = last10(abbr), w = week(abbr);
    if (run && run.n >= 3) return tx(`Llevan ${runText(run)}.`, `They have ${runText(run)}.`);
    if (ten) return tx(`En los 10 últimos llevan un ${wlo(ten)}.`, `They are ${wlo(ten)} in their last 10.`);
    return w ? tx(`Desde el ${shortDate(comparable!.date)} llevan un ${wlo(w)}.`, `They are ${wlo(w)} since ${shortDate(comparable!.date)}.`) : '';
  };

  const why = (abbr: string, ovr?: number): string => {
    const run = runOf(abbr), ten = last10(abbr), r = rowOf(abbr), team = teams.find((x) => x.abbr === abbr);
    if (run && run.n >= 3) return cap(runText(run));
    if (ten && (pointsPct(ten) >= 0.75 || pointsPct(ten) <= 0.3)) return tx(`${wlo(ten)} en los 10 últimos`, `${wlo(ten)} in the last 10`);
    const lead = leads.get(abbr);
    if (lead) return tx(`Líderes de la ${divisionName(team!.division)}, con ${pts(lead)} de ventaja`, `${pts(lead)} clear in the ${divisionName(team!.division)}`);
    if (rosterPlace[abbr] <= 3) return rosterPlace[abbr] === 1 ? tx('La mejor plantilla de la liga', 'The best roster in the league') : tx(`La ${ordinal(rosterPlace[abbr])} mejor plantilla de la liga`, `The ${ordinal(rosterPlace[abbr])} best roster in the league`);
    const at = placeOf(teams, team, table);
    if (r && at && PLACES[getLang()][at.rank]) return tx(`${wlo(r)}, ${PLACES.es[at.rank]} de la ${divisionName(at.division)}`, `${wlo(r)}, ${PLACES.en[at.rank]} in the ${divisionName(at.division)}`);
    return r ? wlo(r) : ovr ? tx(`Media ${ovr.toFixed(1)}`, `Overall ${ovr.toFixed(1)}`) : '';
  };
  const power = ranked.slice(0, 5).map((x, i): PowerRow => ({ abbr: x.abbr, place: i + 1, move: moveOf(x.abbr), why: known ? known.why(x.abbr) : why(x.abbr, x.ovr) }));

  /* Stories ------------------------------------------------------------------------ */
  // What does not change from one day to the next takes turns, so that the front page is not the same for months.
  const turn = Math.floor(Date.parse(`${day}T12:00:00Z`) / (7 * 864e5));
  const lasting = (abbr: string, kind: Kind, score: number) => score + (hash(`${abbr}${kind}${turn}`) % 5) * 4;

  const factsOf = (r: Row): Fact[] => {
    const { abbr } = r;
    const x = name(abbr);
    const team = teams.find((y) => y.abbr === abbr)!;
    const out: Fact[] = [];
    const add = (kind: Kind, up: boolean, score: number, titles: string[], text: string, versus?: [number, number]) => out.push({ kind, up, score, titles, text, versus });

    const run = runOf(abbr);
    if (run && run.n >= 5) {
      add('run', run.won, 32 + 6 * (run.n - 5), run.won
        ? [tx(`Nadie para a los ${x}`, `Nobody can stop the ${x}`), tx(`Los ${x} no saben perder`, `The ${x} have forgotten how to lose`)]
        : [tx(`Los ${x}, en caída libre`, `The ${x} are in free fall`), tx(`Los ${x} no encuentran la salida`, `No way out for the ${x}`)],
      [tx(`Llevan ${runText(run)}.`, `They have ${runText(run)}.`), known?.beforeRun(abbr, run.n, run.won)].filter(Boolean).join(' '));
    }
    if (known) out.push(...known.facts(abbr));
    const ten = last10(abbr);
    if (ten && (pointsPct(ten) >= 0.85 || pointsPct(ten) <= 0.2)) {
      const up = pointsPct(ten) > 0.5;
      add('last10', up, 34, up ? [tx(`Los ${x} van lanzados`, `The ${x} are flying`)] : [tx(`Los ${x} no levantan cabeza`, `The ${x} can't get going`)],
        tx(`En los 10 últimos llevan un ${wlo(ten)}.`, `They are ${wlo(ten)} in their last 10.`));
    }
    if (wholeLeague) {
      const more = table.filter((y) => points(y) > points(r)).length;
      const behind = inLeague(team.league).filter((y) => points(y) < points(r)).length;
      const at = rosterPlace[abbr];
      const last = table.length - more;
      if (at <= 6 && last <= 10 && behind <= FAR_BEHIND) {
        const best = at === 1 ? tx('la mejor plantilla de la liga', 'the best roster in the league') : tx(`la ${ordinal(at)} mejor plantilla de la liga`, `the ${ordinal(at)} best roster in the league`);
        const side = conference(team.league);
        add('roster', false, lasting(abbr, 'roster', 36), [tx(`¿Qué les pasa a los ${x}?`, `What is wrong with the ${x}?`), tx(`A los ${x} no les sale nada`, `Nothing works for the ${x}`)],
          behind ? tx(`Tienen ${best}, pero solo ${teamsWord(behind)} del ${side} ${behind === 1 ? 'suma' : 'suman'} menos puntos.`, `They have ${best}, but only ${teamsWord(behind)} in the ${side} ${behind === 1 ? 'has' : 'have'} fewer points.`)
            : tx(`Tienen ${best}, pero nadie suma menos puntos en el ${side}.`, `They have ${best}, but nobody in the ${side} has fewer points.`));
      }
      if (at >= 24 && more <= 7) {
        add('roster', true, lasting(abbr, 'roster', 34), [tx(`Los ${x} rompen los pronósticos`, `The ${x} are defying the odds`), tx(`Nadie contaba con los ${x}`, `Nobody saw the ${x} coming`)],
          more ? tx(`Su plantilla es la ${ordinal(at)} de la liga, pero solo ${teamsWord(more)} ${more === 1 ? 'suma' : 'suman'} más puntos.`, `Their roster ranks ${ordinal(at)} in the league, but only ${teamsWord(more)} ${more === 1 ? 'has' : 'have'} more points.`)
            : tx(`Su plantilla es la ${ordinal(at)} de la liga, pero nadie suma más puntos.`, `Their roster ranks ${ordinal(at)} in the league, but nobody has more points.`));
      }
      if (r === table[0]) add('leader', true, 8, [tx(`Los ${x} mandan en la liga`, `The ${x} lead the league`)], tx(`Suman ${pts(points(r))} en ${played(r)} partidos.`, `They have ${pts(points(r))} in ${played(r)} games.`));
    }
    const cmp = isFirstSeason(f) && played(r) >= 20 ? compareWithReal([r.w, r.l, r.otl], s[abbr]) : null;
    if (cmp && !cmp.partial && Math.abs(cmp.diff) >= 12) {
      const up = cmp.diff > 0;
      add('real', up, lasting(abbr, 'real', 14 + Math.abs(cmp.diff)), up
        ? [tx(`Los ${x}, la gran sorpresa`, `The ${x} are the big surprise`), tx(`Nadie reconoce a estos ${x}`, `These ${x} are hard to recognise`)]
        : [tx(`¿Qué les pasa a los ${x}?`, `What is wrong with the ${x}?`), tx(`Los ${x}, la gran decepción`, `The ${x} are the big letdown`)],
      tx(`Van con ${pts(points(r))}, ${Math.abs(cmp.diff)} ${up ? 'más' : 'menos'} que los de verdad con los mismos partidos.`, `They have ${pts(points(r))}, ${Math.abs(cmp.diff)} ${up ? 'more' : 'fewer'} than the real ones after the same games.`),
      [points(r), points(cmp.real)]);
    }
    const move = moveOf(abbr);
    // With every team's results the ranking is there from the first night, when it still jumps every day.
    if (move && place[abbr] === 1 && (!known || wholeLeague)) {
      const before = ranked.find((y) => was[y.abbr] === 1);
      add('first', true, 38, [tx(`Los ${x}, nuevos números uno`, `The ${x} are the new number one`)], tx(`Le quitan el primer puesto del power ranking a los ${name(before!.abbr)}.`, `They take first place in the power ranking from the ${name(before!.abbr)}.`));
    } else if (move && Math.abs(move) >= 4 && wholeLeague) {
      add('power', move > 0, 20 + 2 * Math.abs(move), move > 0 ? [tx(`Los ${x} escalan puestos`, `The ${x} are climbing`)] : [tx(`Los ${x} pierden terreno`, `The ${x} are losing ground`)],
        tx(`En el power ranking ${move > 0 ? 'suben' : 'bajan'} del puesto ${was[abbr]} al ${place[abbr]}.`, `They go from ${was[abbr]} to ${place[abbr]} in the power ranking.`));
    }
    const climb = moves.climb(abbr);
    if (climb && (climb.size >= 3 || leads.has(abbr))) {
      add('climb', climb.up, 26 + 5 * climb.size, climb.up
        ? leads.has(abbr) ? [tx(`Los ${x} asaltan el liderato`, `The ${x} storm into first place`)] : [tx(`La remontada de los ${x}`, `The ${x} are on the way back`), tx(`Los ${x} no dejan de subir`, `The ${x} keep climbing`)]
        : [tx(`Los ${x} se desinflan`, `The ${x} are fading`), tx(`La caída de los ${x}`, `The fall of the ${x}`)], climb.text);
    }
    const cross = moves.playoffs(abbr);
    if (cross) {
      add('playoffs', cross.up, 28, cross.up ? [tx(`Los ${x} se meten en los playoffs`, `The ${x} move into a playoff place`)] : [tx(`Los ${x} se caen de los playoffs`, `The ${x} drop out of the playoff places`)], cross.text);
    }
    const pace = moves.pace(abbr);
    if (pace) {
      add('pace', pace.up, 20 + Math.round(50 * pace.size), pace.up ? [tx(`Los ${x} son otro equipo`, `The ${x} are a different team`), tx(`Los ${x} cambian de marcha`, `The ${x} shift gears`)]
        : [tx(`A los ${x} se les tuerce la temporada`, `The season is turning on the ${x}`), tx(`Los ${x} pierden el rumbo`, `The ${x} lose their way`)], pace.text);
    }
    const lead = leads.get(abbr) ?? 0;
    if (lead >= CLEAR) {
      add('runaway', true, lasting(abbr, 'runaway', 16 + lead), [tx(`Nadie sigue a los ${x}`, `Nobody keeps up with the ${x}`)],
        tx(`Lideran la ${divisionName(team.division)} con ${pts(lead)} de ventaja.`, `They lead the ${divisionName(team.division)} by ${pts(lead)}.`));
    }
    return out.sort((a, b) => b.score - a.score);
  };

  const told = table.filter((r) => r.abbr !== me).map((r) => ({ r, facts: factsOf(r) })).filter((x) => x.facts.length).sort((a, b) => b.facts[0].score - a.facts[0].score);
  const tell = ({ r, facts }: (typeof told)[number], extra: number): Story => {
    const [first, ...rest] = facts;
    // The rest of the story points the same way, or it would contradict its headline.
    // One line about the last weeks is enough, and one about places: two would tell the same with other numbers.
    const about = (k: Kind) => (k === 'run' || k === 'last10' || k === 'pace' ? 'weeks' : k === 'climb' || k === 'playoffs' ? 'places' : k);
    const also: Fact[] = [];
    for (const x of rest) if (x.up === first.up && x.kind !== 'leader' && ![first, ...also].some((y) => about(y.kind) === about(x.kind))) also.push(x);
    const lines = [first, ...also].slice(0, 1 + extra).map((x) => x.text);
    const at = lines.length < 2 && first.kind !== 'leader' && first.kind !== 'runaway' && first.kind !== 'climb' && placeOf(teams, teams.find((x) => x.abbr === r.abbr), table);
    if (at) lines.push(placeLine(at, false, first.kind !== 'real'));
    return { abbr: r.abbr, title: first.titles[hash(`${r.abbr}${turn}`) % first.titles.length], text: lines.join(' '), versus: facts.find((x) => x.versus && x.up === first.up && lines.includes(x.text))?.versus };
  };
  const picked: typeof told = [];
  for (const x of told) {
    const same = picked.filter((y) => y.facts[0].kind === x.facts[0].kind && y.facts[0].up === x.facts[0].up).length;
    if (picked.length < 4 && same < 1 + Number(picked.length > 2)) picked.push(x);
  }

  /* Races -------------------------------------------------------------------------- */
  const races: (Race & { gap: number })[] = [];
  const rowsOf = (list: Row[]) => list.map((r) => ({ abbr: r.abbr, pts: points(r) }));
  for (const { division, all, list } of divisions) {
    if (all.length < 3 || !full(list, all)) continue;
    const [a, b] = list;
    const gap = points(a) - points(b);
    const div = shortDivision(division);
    const title = !gap ? tx(`${div}: empate en cabeza`, `${div}: tied at the top`)
      : gap <= 4 ? tx(`${div}: ${pts(gap)} entre los dos primeros`, `${div}: ${pts(gap)} between the top two`)
        : gap < CLEAR ? tx(`${div}: los ${name(a.abbr)} mandan`, `${div}: the ${name(a.abbr)} lead the way`)
          : tx(`${div}: los ${name(a.abbr)} se escapan`, `${div}: the ${name(a.abbr)} pull away`);
    const text = gap > 4 ? tx(`Sacan ${pts(gap)} a los ${name(b.abbr)}`, `${pts(gap)} ahead of the ${name(b.abbr)}`) : tx(`Los ${name(b.abbr)} persiguen a los ${name(a.abbr)}`, `The ${name(b.abbr)} are chasing the ${name(a.abbr)}`);
    const mine = list.find((r) => r.abbr === me);
    const shown = list.slice(0, 3);
    races.push({ id: division, title, text, gap: gap - (shown.includes(mine!) ? 3 : 0), rows: rowsOf(mine && !shown.includes(mine) ? [...shown, mine] : shown) });
  }
  let cut: { in: Row; out: Row; league: string; inside: Set<string> } | undefined;
  for (const league of LEAGUES) {
    const list = inLeague(league);
    if (!full(list, teams.filter((x) => x.league === league))) continue;
    const { divisions: top, wild } = conferencePlaces(list, teams, league);
    const inside = new Set([...top.flat(), ...wild]);
    const last = list.find((r) => r.abbr === wild[wild.length - 1]);
    const outside = list.filter((r) => !inside.has(r.abbr));
    if (!last || !outside.length) continue;
    if (list.some((r) => r.abbr === me)) cut = { in: last, out: outside[0], league, inside };
    const gapOf = (r: Row) => points(last) - points(r);
    const near = outside.filter((r) => gapOf(r) <= 4).slice(0, 4);
    const shown = near.length ? near : outside.slice(0, 1);
    const end = shown[shown.length - 1];
    const side = conference(league);
    const spread = gapOf(end);
    races.push({
      id: league, gap: gapOf(outside[0]) - (shown.some((r) => r.abbr === me) || last.abbr === me ? 3 : 0),
      title: near.length ? tx(`${side}: ${teamsWord(near.length + 1)} por la última plaza`, `${side}: ${teamsWord(near.length + 1)} for the last spot`) : tx(`${side}: la última plaza tiene dueño`, `${side}: the last spot is taken`),
      text: !spread ? tx(`Los ${name(last.abbr)} y los ${name(end.abbr)} están empatados`, `The ${name(last.abbr)} and the ${name(end.abbr)} are level`)
        : tx(`Entre los ${name(last.abbr)} y los ${name(end.abbr)} hay ${pts(spread)}`, `${pts(spread)} between the ${name(last.abbr)} and the ${name(end.abbr)}`),
      rows: [...rowsOf([last]), ...rowsOf(shown).map((r) => ({ ...r, out: true }))],
    });
  }
  races.sort((a, b) => a.gap - b.gap);

  const own = teams.find((x) => x.abbr === me);
  const moved = tracks(f, teams, rows, day).sort((a, b) => Number(b.division === own?.division && b.league === own.league) - Number(a.division === own?.division && a.league === own?.league));

  /* Your team ---------------------------------------------------------------------- */
  const mineOf = (): Story | undefined => {
    const r = me ? rowOf(me) : undefined;
    if (!r || !me) return undefined;
    const team = teams.find((x) => x.abbr === me)!;
    const at = placeOf(teams, team, table);
    const line = moves.climb(me)?.text ?? (at ? placeLine(at, false) : '');
    if (!cut) return at ? { abbr: me, title: tx(`Así van los ${name(me)}`, `How the ${name(me)} are doing`), text: [line, formLine(me)].filter(Boolean).join(' ') } : undefined;
    const side = conference(cut.league);
    if (!cut.inside.has(me)) {
      const gap = points(cut.in) - points(r);
      return {
        abbr: me,
        title: gap > 0 ? tx(`Fuera de los playoffs por ${gap === 1 ? 'un punto' : pts(gap)}`, `Out of the playoffs by ${gap === 1 ? 'one point' : pts(gap)}`) : tx('Fuera de los playoffs por el desempate', 'Out of the playoffs on the tiebreaker'),
        text: [tx(`La última plaza del ${side} es de los ${name(cut.in.abbr)}, con ${pts(points(cut.in))}.`, `The ${name(cut.in.abbr)} hold the last spot in the ${side}, with ${pts(points(cut.in))}.`), formLine(me)].filter(Boolean).join(' '),
      };
    }
    const margin = points(r) - points(cut.out);
    const lead = leads.get(me);
    return {
      abbr: me,
      title: lead !== undefined ? tx(`Líderes de la ${divisionName(team.division)}`, `Leading the ${divisionName(team.division)}`)
        : margin > 0 ? tx(`En puestos de playoffs, con ${pts(margin)} de margen`, `In a playoff spot, ${pts(margin)} clear`) : tx('En puestos de playoffs, sin margen', 'In a playoff spot, with nothing to spare'),
      text: [lead ? tx(`Sacan ${pts(lead)} al segundo.`, `They are ${pts(lead)} ahead of second place.`) : line, tx(`Fuera esperan los ${name(cut.out.abbr)}, con ${pts(points(cut.out))}.`, `The ${name(cut.out.abbr)} are the first team out, with ${pts(points(cut.out))}.`), formLine(me)].filter(Boolean).join(' '),
    };
  };

  /** Your next game goes with your story when it is special. */
  const withNext = (story?: Story): Story | undefined => {
    const next = story && nextSpecial(f, s, rows);
    if (!next) return story;
    const [on, them] = [shortDate(next.game.date), nickname(next.rival)];
    return { ...story, text: `${story.text} ${tx(`El ${on} tienen un partido especial contra los ${them}.`, `On ${on} they play a special game against the ${them}.`)} ${next.special.text}` };
  };

  return {
    lead: picked[0] && tell(picked[0], 2), mine: known ? mineOf() : withNext(mineOf()), more: picked.slice(1).map((x) => tell(x, 1)),
    power, races, tracks: moved, since: comparable?.date, missing, young: !missing.length && !wholeLeague,
  };
}
