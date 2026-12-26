/** Game Day: everything about one game of your team (rival, records, goalies, duels line by line, keys). */
import { teamLines, type Line, type Slot } from './analysis';
import { myTeam, teamByAbbr, type LeagueTeam } from './league';
import { norm, playerOf } from './players';
import { streakText } from './realLeague';
import { addDays, gameKey, played, pointsPct, realResult, record, seasonName, wlo, won, type Game, type Record3, type Schedule } from './schedule';
import { isMine, ovrText, type Franchise, type Player, type Position, type Score } from './types';
import { t } from './i18n';

/** Spots compared one by one: the first two lines and the first two pairs. */
export const DUEL_SLOTS: Slot[] = ['LW1', 'C1', 'RW1', 'LW2', 'C2', 'RW2', 'LD1', 'RD1', 'LD2', 'RD2'];

export interface Duel { slot: Slot; position: Position; mine?: Player; theirs?: Player }

/** A real goalie who is not in your save yet: just his name, with no ratings. */
export function namedOnly(name: string, pos: Position, team?: string): Player {
  return {
    id: `real:${name}`, name, primaryPosition: pos, secondaryPositions: [], age: 0, overall: 0, shoots: 'L',
    level: 'NHL', contract: { salary: 0, yearsLeft: 0, status: 'Firmado' }, ratings: {}, team,
  };
}

/** Results noted in your save, keyed by game. */
export const savedResult = (f: Franchise, g: Game): Score | null => f.results?.[gameKey(g)] ?? null;

/** «G 4-3 (prór.)» / «PP 2-3»: a result with its letter, and whether it went past regulation. */
export const scoreText = (r: Score) => `${won(r) ? t('G') : r[2] ? t('PP') : t('P')} ${r[0]}-${r[1]}${won(r) && r[2] ? ` ${t('(prór.)')}` : ''}`;

export interface Form extends Record3 { last10: Record3; streak: string; home: Record3; away: Record3 }

/** Real form of a team before a day: record, last 10, streak and home/away record. */
export function realForm(s: Schedule, abbr: string, before: string): Form {
  const done = (s[abbr] ?? []).filter((g) => g.date < before && realResult(g));
  return {
    ...record(done, realResult), last10: record(done.slice(-10), realResult), streak: streakText(done.map((g) => realResult(g)!)),
    home: record(done.filter((g) => !g.away), realResult), away: record(done.filter((g) => g.away), realResult),
  };
}

export function rivalPlayers(f: Franchise, rival?: LeagueTeam) {
  return rival ? f.players.filter((p) => p.team === rival.name) : [];
}

/** The goalie the real schedule names, by surname, among those of a team. */
export function goalieNamed(team: Player[], surname: string) {
  const s = norm(surname);
  const all = team.filter((p) => p.primaryPosition === 'G' && ` ${norm(p.name)}`.endsWith(` ${s}`));
  return all.length === 1 ? all[0] : undefined;
}

/** Lines of both sides: yours as you set them, the rival's too, or by overall. */
export const bothLines = (f: Franchise, rival?: LeagueTeam): { mine: Line[]; theirs: Line[] } => ({
  mine: teamLines(f.players.filter(isMine), f.myLines),
  theirs: teamLines(rivalPlayers(f, rival), rival && f.rivalLines?.[rival.abbr]),
});

const spotOf = (lines: Line[], slot: Slot) => lines.flatMap((l) => l.spots).find((x) => x.slot === slot)?.player;

/** Who meets whom in the first two lines and pairs. */
export const lineDuels = ({ mine, theirs }: { mine: Line[]; theirs: Line[] }): Duel[] =>
  DUEL_SLOTS.map((slot) => ({ slot, position: slot.slice(0, -1) as Position, mine: spotOf(mine, slot), theirs: spotOf(theirs, slot) }));

/** Whether a team also played the day before. */
export const isBackToBack = (s: Schedule, abbr: string, day: string) => (s[abbr] ?? []).some((g) => g.date === addDays(day, -1));

/** Each side's goalie: the one you chose for this game, else the first one, or the second when the team also played the day before (`auto`). */
export function probableGoalies(f: Franchise, s: Schedule, game: Game, lines: { mine: Line[]; theirs: Line[] }) {
  const me = myTeam(f);
  const turn = (own: Line[], abbr = '') => {
    const [first, second] = [spotOf(own, 'G1'), spotOf(own, 'G2')];
    return second && isBackToBack(s, abbr, game.date) ? second : first;
  };
  const auto = { mine: turn(lines.mine, me?.abbr), theirs: turn(lines.theirs, game.rival) };
  const chosen = f.goalies?.[gameKey(game)];
  const pickOf = (id?: string) => {
    const p = id ? playerOf(f.players, id, 'G') : undefined;
    // Injured since you chose him: somebody else plays the games still to come.
    return p?.injured && !savedResult(f, game) ? undefined : p;
  };
  const picked = { mine: pickOf(chosen?.mine), theirs: pickOf(chosen?.theirs) };
  const real = { mine: game.goalie, theirs: game.rivalGoalie };
  const realOf = (side: 'mine' | 'theirs') => (real[side] ? goalieNamed(side === 'mine' ? f.players.filter(isMine) : rivalPlayers(f, teamByAbbr(f, game.rival)), real[side]!) ?? namedOnly(real[side]!, 'G') : undefined);
  // Without overalls nobody knows who the first goalie is: the real one of that day is the best guess.
  const of = (side: 'mine' | 'theirs') => picked[side] ?? (auto[side]?.overall ? auto[side] : realOf(side) ?? auto[side]);
  return { mine: of('mine'), theirs: of('theirs'), auto, picked: { mine: !!picked.mine, theirs: !!picked.theirs }, real };
}

/** Average overall of a side's first two lines and pairs and its goalie. */
export function sideOvr(duels: Duel[], side: 'mine' | 'theirs', goalie?: Player) {
  // A player without an overall yet (0) doesn't count.
  const list = [...duels.map((d) => d[side]), goalie].filter((p): p is Player => !!p && p.overall > 0);
  return list.length >= 6 ? Math.round(list.reduce((a, p) => a + p.overall, 0) / list.length) : null;
}

export interface Key { tone: 'good' | 'bad' | 'info'; text: string }

/** Keys to the game, from the real form of both teams, their rest and the duels you can see. */
export function gameKeys(f: Franchise, s: Schedule, game: Game, duels: Duel[], goalies: { mine?: Player; theirs?: Player }): Key[] {
  const me = myTeam(f)!;
  const rival = teamByAbbr(f, game.rival);
  const name = rival?.name ?? game.rival;
  const keys: Key[] = [];
  const [tiredMe, tiredThem] = [isBackToBack(s, me.abbr, game.date), isBackToBack(s, game.rival, game.date)];
  if (tiredThem && !tiredMe) keys.push({ tone: 'good', text: t('{team} también jugó ayer: aprieta desde el principio y reparte minutos entre tus cuatro líneas.', { team: name }) });
  // From the second season on the rival's games are not known.
  if (tiredMe && !tiredThem) keys.push({ tone: 'bad', text: s[game.rival]
    ? t('Es tu segundo partido en dos días y {team} descansó: vigila la energía y piensa en tu portero suplente.', { team: name })
    : t('Es tu segundo partido en dos días: vigila la energía y piensa en tu portero suplente.') });
  const rf = realForm(s, game.rival, game.date);
  if (played(rf.last10) >= 5) {
    const pct = pointsPct(rf.last10);
    if (pct >= 0.7) keys.push({ tone: 'bad', text: t('{team} llega en racha: {rec} en sus últimos 10 en la realidad.', { team: name, rec: wlo(rf.last10) }) });
    else if (pct <= 0.35) keys.push({ tone: 'good', text: t('{team} llega en mala racha: {rec} en sus últimos 10 en la realidad.', { team: name, rec: wlo(rf.last10) }) });
  }
  const venue = game.away ? rf.home : rf.away;
  if (played(venue) >= 6) {
    const pct = pointsPct(venue);
    if (game.away && pct >= 0.65) keys.push({ tone: 'bad', text: t('En casa es fuerte: {rec} en su pista.', { rec: wlo(venue) }) });
    if (!game.away && pct <= 0.4) keys.push({ tone: 'good', text: t('Fuera de casa le cuesta: {rec} como visitante.', { rec: wlo(venue) }) });
  }
  if (goalies.mine?.overall && goalies.theirs?.overall) {
    const d = goalies.mine.overall - goalies.theirs.overall;
    const names = { a: goalies.mine.name, x: ovrText(goalies.mine), b: goalies.theirs.name, y: ovrText(goalies.theirs) };
    if (Math.abs(d) >= 3) keys.push({ tone: d > 0 ? 'good' : 'bad', text: d > 0
      ? t('Ventaja en la portería: {a} ({x}) frente a {b} ({y}).', names)
      : t('Su portero es mejor: {b} ({y}) frente a {a} ({x}). Busca rebotes y tráfico delante de la portería.', names) });
  }
  const both = duels.filter((d) => d.mine?.overall && d.theirs?.overall);
  if (both.length >= 6) {
    const gap = (d: Duel) => d.mine!.overall - d.theirs!.overall;
    const order = [...both].sort((a, b) => gap(b) - gap(a));
    const [best, worst] = [order[0], order[order.length - 1]];
    if (gap(best) >= 4) keys.push({ tone: 'good', text: t('Tu mayor ventaja está en {pos}: {name} ({x}) frente a {other} ({y}).', { pos: best.slot, name: best.mine!.name, x: ovrText(best.mine), other: best.theirs!.name, y: ovrText(best.theirs) }) });
    if (gap(worst) <= -4) keys.push({ tone: 'bad', text: t('Cuidado con {name} en {pos} ({y}): te supera en {n} puntos.', { name: worst.theirs!.name, pos: worst.slot, y: ovrText(worst.theirs), n: -gap(worst) }) });
  } else if (!both.length && !rivalPlayers(f, rival).length) {
    keys.push({ tone: 'info', text: t('Haz una foto a la plantilla de {team} para comparar las líneas puesto por puesto.', { team: name }) });
  }
  const mf = realForm(s, me.abbr, game.date);
  if (mf.streak && Number(mf.streak.slice(1)) >= 4)
    keys.push({ tone: mf.streak[0] === 'W' ? 'good' : 'bad', text: mf.streak[0] === 'W'
      ? t('En la realidad tu equipo llegaba con {n} victorias seguidas.', { n: mf.streak.slice(1) })
      : t('En la realidad tu equipo llegaba con {n} derrotas seguidas.', { n: mf.streak.slice(1) }) });
  return keys;
}

/** Text with your results, for sharing or moving to another device. */
export function resultsText(f: Franchise, s: Schedule) {
  const me = myTeam(f);
  if (!me) return '';
  const games = s[me.abbr] ?? [];
  const lines = games.flatMap((g) => {
    const r = savedResult(f, g);
    return r ? [`${g.date} ${g.away ? '@' : 'vs'} ${g.rival} ${won(r) ? 'W' : r[2] ? 'OTL' : 'L'} ${r[0]}-${r[1]}${r[2] ? ' OT' : ''}`] : [];
  });
  return [`Hockey Franchise Guide · ${me.name} ${seasonName(f.season)} · ${wlo(record(games, (g) => savedResult(f, g)))}`, ...lines].join('\n');
}
