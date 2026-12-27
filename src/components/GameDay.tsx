import { Ic, Puck } from './Icon';
import { CalendarDays, ChevronLeft, ChevronRight, Cross, ListOrdered, PenLine, RotateCcw, Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import EstimatedNote from './EstimatedNote';
import { areRated, type Franchise, type Player, type Rec, ovrText } from '../types';
import { playsPosition, type Line, type Slot } from '../analysis';
import { myTeam, nickname, teamByAbbr, teamsOf, type LeagueTeam } from '../league';
import { MIN_GAMES, gameHeadline, type Standing } from '../headline';
import { byPts, toRecord } from '../realLeague';
import { GAMES, OPENING_DAY, gameKey, played, realResult, record, seasonName, shortDate, weekday, wlo, won, type Game, type Record3, type Schedule } from '../schedule';
import { isWhole, ownCalendar, useSchedule } from '../mySchedule';
import { bothLines, gameKeys, goalieNamed, lineDuels, probableGoalies, realForm, rivalPlayers, savedResult, scoreText, sideOvr, type Duel, type Key } from '../gameday';
import LinesPhoto from './LinesPhoto';
import XFactorsCard from './XFactors';
import { mergePicks } from '../linesOcr';
import PlayerPicker, { type PickerOption } from './PlayerPicker';
import NextGame from './NextGame';
import RivalStrip from './RivalStrip';
import TeamBadge from './TeamBadge';
import GameHeader from './GameHeader';
import { useBigLogo, useLogos } from '../logos';
import { FranchiseBadge } from './Stars';
import { leagueStars } from '../stars';
import { notify } from '../notices';
import { saveRows } from '../saveStandings';
import { HOME_PATTERN, linesOf, playoffsOf, playoffsStart, type Series } from '../playoffs';
import { keepScore, myPlayoffs, playoffHeadline, type MyPlayoffs, type PlayoffSpot } from '../myPlayoffs';
import { MySeriesSheet, titleOf } from './Playoffs';
import { OtherSeries, RunCard, SeriesStrip } from './PlayoffRun';
import ScoreSheet from './ScoreSheet';
import SeasonCalendar from './SeasonCalendar';
import SyncPhotos from './SyncPhotos';
import UploadSchedule from './UploadSchedule';
import GameStatsCard from './GameStatsCard';
import PreviewCard from './PreviewCard';
import GameStoryCard, { SeriesNewsCard, GameReportCard, SeasonNewsCard, type SeasonNews } from './GameStoryCard';
import { seriesNews } from '../seriesStory';
import { gameReport } from '../gameReport';
import { gameStory, moodOf, teamForms } from '../gameStory';
import { specialGame } from '../special';
import { boardAfter, boardBefore } from '../board';
import { seasonView } from '../seasonView';
import { storyAfter, storyBefore } from '../storylines';
import { previewKeys } from '../preview';
import { contrast } from '../teamTheme';
import { getLang, t } from '../i18n';

const NO_SCHEDULE: Schedule = {};

/**
 * Everything about the game in focus: the next one from the day your save is on, or one you pick.
 * With `playoffs`, your games are the ones of your playoffs.
 */
export function useMatchup(franchise: Franchise, schedule: Schedule | null, focusKey?: string | null, playoffs?: MyPlayoffs | null) {
  return useMemo(() => {
    const me = myTeam(franchise);
    const day = franchise.currentDate ?? OPENING_DAY;
    const games = playoffs ? playoffs.games : schedule && me ? schedule[me.abbr] ?? [] : [];
    // A later game of your series, on its proposed day: it is not one of your games yet.
    const later = (playoffs?.upcoming ?? []).filter((x) => x.game && x.game !== playoffs!.next);
    const ahead = later.find((x) => gameKey(x.game!) === focusKey);
    const resultOf = (g: Game) => (playoffs ? playoffs.results[gameKey(g)] ?? null : savedResult(franchise, g));
    const game = (focusKey && games.find((g) => gameKey(g) === focusKey)) || ahead?.game || (playoffs ? playoffs.next ?? games[games.length - 1] : games.find((g) => g.date >= day));
    if (!schedule || !me || !game) return { me, day, games, resultOf, playoffs, game: undefined } as const;
    const spot: PlayoffSpot | undefined = ahead ? { series: playoffs!.run.series!, n: ahead.n, before: [0, 0], ahead: ahead.sure ? 'sure' : 'maybe' } : playoffs?.spots[gameKey(game)];
    const turns = playoffs ? [...games, ...later.map((x) => x.game!)] : games;
    const rival = teamByAbbr(franchise, game.rival);
    const lines = bothLines(franchise, rival);
    const duels = lineDuels(lines);
    const goalies = probableGoalies(franchise, playoffs ? { [me.abbr]: turns, [game.rival]: turns } : schedule, game, lines);
    const series = games.filter((g) => g.rival === game.rival);
    const special = playoffs ? undefined : specialGame(franchise, schedule, { game, me, rival, games, resultOf, rows: saveRows(franchise, games) });
    const before = games.filter((g) => gameKey(g) !== gameKey(game) && g.date < game.date);
    return {
      me, day, games, resultOf, playoffs, spot, game, before, rival, lines, duels, goalies, special,
      keys: [...(playoffs ? [] : previewKeys(franchise.previews?.[gameKey(game)])), ...gameKeys(franchise, playoffs ? NO_SCHEDULE : schedule, game, duels, goalies)],
      // Of the regular season: in the playoffs the series tells it.
      forms: playoffs ? undefined : teamForms(franchise, schedule, game, me.abbr, before, resultOf),
      myRecord: record(before, resultOf),
      rivalForm: realForm(schedule, game.rival, game.date),
      series: { i: series.findIndex((g) => gameKey(g) === gameKey(game)) + 1, n: series.length, real: record(series, realResult), mine: record(series, resultOf) },
      upcoming: games.filter((g) => g.date > game.date).slice(0, 6),
    } as const;
  }, [franchise, schedule, focusKey, playoffs]);
}
type Matchup = ReturnType<typeof useMatchup>;

const NO_RATINGS = () => t('Las plantillas reales vienen sin medias: hasta que las pongas con fotos o a mano, el orden de las líneas no dice quién es mejor.');

const gameLabel = (g: Game, day: string) =>
  g.date === day ? t('Hoy') : `${weekday(g.date)} ${shortDate(g.date)}`;

/** Place of a team in its division by your standings, once they are whole and have enough games to mean something. */
function standingOf(f: Franchise, rows: Record<string, Rec> | undefined, abbr: string): Standing | undefined {
  const team = teamByAbbr(f, abbr);
  if (!team || !rows) return undefined;
  const division = teamsOf(f).filter((x) => x.league === team.league && x.division === team.division);
  // In the order of the rows, which settles the ties.
  const list = linesOf(rows).filter((r) => division.some((x) => x.abbr === r.abbr) && played(r) >= MIN_GAMES);
  if (list.length < division.length) return undefined;
  return { league: team.league === 'Conferencia Este' ? 'Este' : 'Oeste', division: team.division, rank: list.sort(byPts).findIndex((x) => x.abbr === abbr) + 1 };
}

/** Why the game is special, in a few words. */
function SpecialStrip({ labels }: { labels: string[] }) {
  return <p className="gd-special"><Star size={15} aria-hidden /><b>{t('Partido especial')}</b>{labels.map((x) => <span key={x}>{x}</span>)}</p>;
}

/** The header of a game, shared with the other sports: here goes what hockey puts in it. */
function MatchHeader({ franchise, m, label, action, below, seriesScore, onScore }: {
  franchise: Franchise; m: Matchup; /** Line over the headline; without it, the headline goes first; empty, it only counts the games of a playoff series. Who won is said by the headline and the score */ label?: string; action?: ReactNode; /** Between the teams and the facts */ below?: ReactNode;
  /** Games won in the series, to show while this game has no result */ seriesScore?: [number, number]; onScore?: () => void;
}) {
  const [myLogo, theirLogo] = [useBigLogo(m.me?.abbr ?? ''), useBigLogo(m.game?.rival ?? '')];
  if (!m.game || !m.me) return null;
  const g = m.game;
  const r = m.resultOf(g);
  // In the playoffs everything is about them: both records, the headline and the series.
  const { playoffs, spot } = m;
  const own = ownCalendar(franchise);
  const real = realResult(g);
  const myAvg = sideOvr(m.duels!, 'mine', m.goalies!.mine);
  const theirAvg = sideOvr(m.duels!, 'theirs', m.goalies!.theirs);
  const rf = m.rivalForm!;
  const save = saveRows(franchise, m.games);
  const wlOf = (abbr: string, or: Record3) => (save?.[abbr] ? toRecord(save[abbr]) : played(or) ? or : undefined);
  const [meName, themName] = [nickname(m.me), m.rival ? nickname(m.rival) : g.rival];
  const headline = spot ? keepScore(playoffHeadline({ me: meName, them: themName, spot, result: r, away: g.away, short: true })) : gameHeadline({
    me: meName, game: g, result: r,
    before: m.before!.map((x) => ({ game: x, result: m.resultOf(x) })),
    myGoalie: m.goalies!.mine, theirGoalie: m.goalies!.theirs,
    mine: standingOf(franchise, save, m.me.abbr), theirs: standingOf(franchise, save, g.rival),
    // Real life's form is not the one of your save.
    moods: m.forms && !m.forms.theirs.real ? [moodOf(m.forms.mine), moodOf(m.forms.theirs)] : undefined,
    special: m.special,
  });
  // Playoff games have no point for losing in overtime.
  const recordText = (abbr: string, or: Record3) => { if (playoffs) return playoffs.recordOf(abbr).join('-'); const wl = wlOf(abbr, or); return wl && wlo(wl); };
  return (
    <GameHeader
      icon={<Ic as={Puck} />}
      when={spot?.ahead ? titleOf(spot.series) : label === undefined ? '' : [spot && t('Partido {n}', { n: spot.n }), label].filter(Boolean).join(' · ')}
      headline={headline}
      action={action}
      me={{ name: nickname(m.me), abbr: m.me.abbr, logo: myLogo, color: m.me.color ?? '', color2: m.me.color2, home: !g.away, record: recordText(m.me.abbr, m.myRecord!), average: myAvg ?? undefined }}
      rival={{ name: m.rival ? nickname(m.rival) : g.rival, abbr: g.rival, logo: theirLogo, color: m.rival?.color ?? '', color2: m.rival?.color2, home: g.away, record: recordText(g.rival, rf), average: theirAvg ?? undefined }}
      score={r ? [r[0], r[1]] : seriesScore}
      onScore={onScore}
      below={m.special ? <>{below}<SpecialStrip labels={m.special.labels} /></> : below}
      resultIcon={<Ic as={PenLine} />}
      facts={spot ? (seriesScore ? undefined : <>{r?.[2] && <span><b>{t('En la prórroga')}</b></span>}<span>{t('Serie')}: <b>{(spot.series.a === m.me.abbr ? [spot.series.x, spot.series.y] : [spot.series.y, spot.series.x]).join('-')}</b></span></>) : <>
        {r?.[2] && <span><b>{t('En la prórroga')}</b></span>}
        {/* The real league only plays the first season with you. */}
        {!own && <span>{t('En la vida real')}: {real ? <b className={won(real) ? 'w' : 'l'}>{scoreText(real)}</b> : '—'}{m.series!.n > 1 && <> <span>({t('{i} de {n}', { i: m.series!.i, n: m.series!.n })})</span></>}</span>}
        {own && m.series!.n > 1 && <span>{t('Partido {i} de {n} contra ellos', { i: m.series!.i, n: m.series!.n })}</span>}
        {myAvg === null && <span>{franchise.players.some((p) => !p.team) ? t('Faltan las medias') : t('Añade tu plantilla')}</span>}
        {!own && <span>{t('Serie real')}: <b>{wlo(m.series!.real)}</b></span>}
        {played(m.series!.mine) > 0 && <span>{t('Tu serie')}: <b>{wlo(m.series!.mine)}</b></span>}
      </>}
      labels={{ home: t('En casa'), away: t('Visitante'), average: t('Media'), averageTitle: t('Media de las dos primeras líneas y parejas y del portero'), result: r ? t('Cambiar') : t('Resultado'), editResult: t('Cambiar') }}
    />
  );
}

/** Tug of war from the centre towards the side that wins (a gap of `scale` fills that half). */
function TugBar({ a, b, ca, cb, scale = 10 }: { a?: number; b?: number; ca: string; cb: string; scale?: number }) {
  if (a === undefined || b === undefined) return <div className="tug empty" />;
  const w = a > b ? 'a' : b > a ? 'b' : null;
  const pct = w ? Math.min(50, (Math.abs(a - b) / scale) * 50 + 3) : 0;
  return (
    <div className="tug">
      {w && <i style={{ background: w === 'a' ? ca : cb, width: `${pct}%`, ...(w === 'a' ? { right: '50%' } : { left: '50%' }) }} />}
      <b />
    </div>
  );
}

const colorOf = (team?: LeagueTeam, fallback = '#64748b') => team?.color ?? fallback;
/** Two teams with similar colours: use the second colour of the rival so the bars stay apart. */
function sideColors(me?: LeagueTeam, rival?: LeagueTeam) {
  const a = colorOf(me), b = colorOf(rival, '#94a3b8');
  const gap = (x: string, y: string) => { const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const [p, q] = [n(x), n(y)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  return { ca: a, cb: gap(a, b) < 80 && rival?.color2 ? rival.color2 : b };
}

/** Each line and pair of the duels: its average on both sides, over the spots where both players have a rating. */
const UNITS: { title: string; slots: Slot[] }[] = [
  { title: '1.ª línea', slots: ['LW1', 'C1', 'RW1'] },
  { title: '2.ª línea', slots: ['LW2', 'C2', 'RW2'] },
  { title: '1.ª pareja', slots: ['LD1', 'RD1'] },
  { title: '2.ª pareja', slots: ['LD2', 'RD2'] },
];
interface Unit { title: string; duels: Duel[]; mine?: number; theirs?: number }
function unitsOf(duels: Duel[]): Unit[] {
  return UNITS.map(({ title, slots }) => {
    const list = duels.filter((d) => slots.includes(d.slot));
    const both = list.filter((d) => d.mine?.overall && d.theirs?.overall);
    const avg = (side: 'mine' | 'theirs') => (both.length ? Math.round(both.reduce((n, d) => n + d[side]!.overall, 0) / both.length) : undefined);
    return { title: t(title), duels: list, mine: avg('mine'), theirs: avg('theirs') };
  });
}

/** Who has the better lines, in one sentence. */
function unitsHeadline(units: Unit[], me: string, rival: string) {
  const both = units.filter((u) => u.mine !== undefined && u.theirs !== undefined);
  if (!both.length) return null;
  const a = both.filter((u) => u.mine! > u.theirs!).length;
  const b = both.filter((u) => u.mine! < u.theirs!).length;
  if (a === b) return t('Líneas muy igualadas');
  const [team, n] = a > b ? [me, a] : [rival, b];
  return n === both.length && n === units.length
    ? t('{team}: mejor en todas las líneas y parejas', { team })
    : t('{team}: mejor en {a} de {n} líneas y parejas', { team, a: n, n: both.length });
}

/** Team colours for the numbers and the badge; a pale colour takes dark text. */
const tint = (color: string) => ({ className: contrast(color, '#ffffff') < 3.5 ? 'pale' : '', style: { '--tc': color } as CSSProperties });

/** «1st line  88 v 90  [Canadiens +2]» */
function UnitHead({ u, me, rival, ca, cb }: { u: Unit; me: string; rival: string; ca: string; cb: string }) {
  if (u.mine === undefined || u.theirs === undefined) return <div className="un-head"><b className="un-title">{u.title}</b><span className="un-score">—</span></div>;
  const d = u.mine - u.theirs;
  const c = tint(d > 0 ? ca : cb);
  return (
    <div className="un-head">
      <b className="un-title">{u.title}</b>
      <span className="un-score"><b className={d > 0 ? `won ${c.className}` : ''} style={c.style}>{u.mine}</b><i>v</i><b className={d < 0 ? `won ${c.className}` : ''} style={c.style}>{u.theirs}</b></span>
      <span className={`un-pill ${d ? c.className : 'even'}`} style={c.style}>{d ? `${d > 0 ? me : rival} +${Math.abs(d)}` : t('Igualadas')}</span>
    </div>
  );
}

/** The duels grouped by line and pair, with who wins each one and its players below. */
function LineDuels({ m, ca, cb, stars }: { m: Matchup; ca: string; cb: string; stars: Set<string> }) {
  const units = unitsOf(m.duels!);
  const [me, rival] = [nickname(m.me!), m.rival ? nickname(m.rival) : m.game!.rival];
  const headline = unitsHeadline(units, me, rival);
  const [a, b] = [tint(ca), tint(cb)];
  return (
    <>
      {headline && <p className="un-verdict">{headline}</p>}
      <div className="un-teams">
        <span><i className={a.className} style={a.style}>{m.me!.abbr}</i>{me}</span>
        <span><i className={b.className} style={b.style}>{m.rival?.abbr ?? m.game!.rival}</i>{rival}</span>
      </div>
      {units.map((u) => (
        <div key={u.title} className="un">
          <UnitHead u={u} me={me} rival={rival} ca={ca} cb={cb} />
          <ul className="duels plain">
            {u.duels.map((d) => <DuelRow key={d.slot} label={d.position} a={d.mine} b={d.theirs} ca={ca} cb={cb} stars={stars} plain />)}
          </ul>
        </div>
      ))}
    </>
  );
}

/** Ids of every team's franchise players, to mark them in the game. */
function useFranchiseIds(franchise: Franchise) {
  return useMemo(() => new Set(leagueStars(franchise).flatMap((s) => s.franchise.map((p) => p.id))), [franchise]);
}

/** The best three of each side in the first lines of this game, franchise players first. */
function GameStars({ m, ids, ca, cb }: { m: Matchup; ids: Set<string>; ca: string; cb: string }) {
  const best = (side: 'mine' | 'theirs') => {
    const all = [m.goalies![side], ...m.duels!.map((d) => d[side])].filter((p): p is Player => !!p && p.overall > 0);
    return [...new Map(all.map((p) => [p.id, p])).values()].sort((x, y) => Number(ids.has(y.id)) - Number(ids.has(x.id)) || y.overall - x.overall).slice(0, 3);
  };
  const sides = [{ team: m.me, color: ca, list: best('mine') }, { team: m.rival, color: cb, list: best('theirs') }];
  if (sides.every((x) => !x.list.length)) return null;
  return (
    <section className="card">
      <h3 className="sectiontitle">{t('Estrellas del partido')}</h3>
      <div className="gst">
        {sides.map(({ team, color, list }, i) => (
          <div key={i}>
            <span className="gst-team"><TeamBadge team={team} size="sm" />{team ? nickname(team) : m.game!.rival}</span>
            <ul>
              {list.map((p) => (
                <li key={p.id}><b style={{ background: color }}>{ovrText(p)}</b><span>{short(p.name)}</span>{ids.has(p.id) && <FranchiseBadge short />}<small>{p.primaryPosition}</small></li>
              ))}
            </ul>
            {!list.length && <p className="muted small-print">{t('Sin jugadores con media en tu partida.')}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

function DuelRow({ label, a, b, ca, cb, stars, plain }: { /** Inside its line: surnames and numbers only, without the bar */ plain?: boolean; stars: Set<string>; label: string; a?: Player; b?: Player; ca: string; cb: string }) {
  const [open, setOpen] = useState(false);
  const win = a?.overall && b?.overall ? (a.overall > b.overall ? 'a' : b.overall > a.overall ? 'b' : null) : null;
  const name = plain ? last : short;
  const ovr = (p: Player, won: boolean, color: string) => {
    if (!plain) return <b className="o" style={won ? { background: color } : undefined}>{ovrText(p)}</b>;
    const c = tint(color);
    return <b className={`o ${c.className}`} style={c.style}>{ovrText(p)}</b>;
  };
  const rows: [string, number | undefined, number | undefined][] = a && b ? ([
    [t('Aceleración'), a.ratings.acceleration, b.ratings.acceleration],
    [t('Velocidad'), a.ratings.speed, b.ratings.speed],
    [t('Regate'), a.ratings.deking, b.ratings.deking],
    [t('Pase'), a.ratings.passing, b.ratings.passing],
    [t('Slap shot'), a.ratings.slapShot, b.ratings.slapShot],
    [t('Wrist shot'), a.ratings.wristShot, b.ratings.wristShot],
    [t('Edad'), a.age || undefined, b.age || undefined],
  ] as [string, number | undefined, number | undefined][]).filter(([, x, y]) => x !== undefined && y !== undefined) : [];
  return (
    <li className={`duel ${open ? 'open' : ''}`}>
      <button className="duel-top" onClick={() => setOpen(!open)} disabled={!rows.length} aria-expanded={open}>
        <span className={`dn left ${win === 'a' ? 'won' : ''}`}>
          {a ? <>{ovr(a, win === 'a', ca)} <span className="dnn">{name(a.name)}</span>{stars.has(a.id) && <FranchiseBadge short />}</> : <span className="muted">—</span>}
        </span>
        <span className="dpos">{label}</span>
        <span className={`dn right ${win === 'b' ? 'won' : ''}`}>
          {b ? <><span className="dnn">{name(b.name)}</span>{stars.has(b.id) && <FranchiseBadge short />} {ovr(b, win === 'b', cb)}</> : <span className="muted">—</span>}
        </span>
      </button>
      {!plain && <TugBar a={a?.overall || undefined} b={b?.overall || undefined} ca={ca} cb={cb} />}
      {open && (
        <ul className="duel-skills">
          {rows.map(([k, x, y]) => (
            <li key={k}><b className={x! > y! && k !== t('Edad') ? 'won' : ''}>{x}</b><span>{k}</span><b className={y! > x! && k !== t('Edad') ? 'won' : ''}>{y}</b></li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Lines of a side: the ones the app proposes from the overalls, set spot by spot or from a photo. */
function LinesCard({ franchise, m, ca, cb, onChange }: { franchise: Franchise; m: Matchup; ca: string; cb: string; onChange: (f: Franchise) => void }) {
  const [side, setSide] = useState<'mine' | 'theirs'>('mine');
  const [editing, setEditing] = useState<Slot | null>(null);
  const mine = side === 'mine';
  const lines = m.lines![side];
  const color = mine ? ca : cb;
  const teams = { mine: franchise.players.filter((p) => !p.team), theirs: rivalPlayers(franchise, m.rival) };
  const team = teams[side];
  const hurt = team.filter((p) => p.injured);
  const names = { mine: m.me ? nickname(m.me) : t('Tu equipo'), theirs: m.rival ? nickname(m.rival) : m.game!.rival };
  const rival = m.rival?.abbr;
  const picks = (mine ? franchise.myLines : rival && franchise.rivalLines?.[rival]) || {};
  const spots = lines.flatMap((l) => l.spots);
  const withLines = (f: Franchise, s: typeof side, next: Record<string, string>): Franchise =>
    (s === 'mine' ? { ...f, myLines: next } : rival ? { ...f, rivalLines: { ...f.rivalLines, [rival]: next } } : f);
  const write = (next: Record<string, string>) => { onChange(withLines(franchise, side, next)); setEditing(null); };
  const savePhoto = (read: Record<typeof side, Record<string, string>>, overalls: Record<string, number>) => {
    let f = franchise;
    // Whoever is in the lines of the game is not injured.
    const playing = new Set([...Object.values(read.mine), ...Object.values(read.theirs)]);
    if (f.players.some((p) => p.injured && playing.has(p.id))) f = { ...f, players: f.players.map((p) => (p.injured && playing.has(p.id) ? { ...p, injured: undefined } : p)) };
    if (Object.keys(overalls).length) f = { ...f, players: f.players.map((p) => (overalls[p.id] ? { ...p, overall: overalls[p.id], estimated: undefined } : p)) };
    const key = gameKey(m.game!);
    for (const s of ['mine', 'theirs'] as const) {
      if (!Object.keys(read[s]).length) continue;
      f = withLines(f, s, mergePicks((s === 'mine' ? f.myLines : rival && f.rivalLines?.[rival]) || {}, read[s]));
      // The first goalie of the photo is the one who plays this game
      if (read[s].G1) f = { ...f, goalies: { ...f.goalies, [key]: { ...f.goalies?.[key], [s]: read[s].G1 } } };
    }
    onChange(f);
    if (!Object.keys(read[side]).length) setSide(mine ? 'theirs' : 'mine');
    notify(t('Líneas guardadas.'));
  };
  const pick = (id: string) => {
    const next = { ...picks };
    // Already in a line: they swap places.
    const from = spots.find((x) => x.player?.id === id)?.slot;
    const out = spots.find((x) => x.slot === editing)?.player;
    if (from && from !== editing) { if (out && playsPosition(out, from.slice(0, -1) as Player['primaryPosition'])) next[from] = out.id; else delete next[from]; }
    next[editing!] = id;
    write(next);
  };
  const reset = (slot: Slot) => { const { [slot]: _, ...rest } = picks; write(rest); };
  const titles: Record<Line['kind'], string> = { forward: t('Delanteros'), defense: t('Defensas'), goalie: t('Porteros') };
  const editPos = editing?.slice(0, -1) as Player['primaryPosition'];
  return (
    <section className="card linescard">
      <div className="sectionhead">
        <h3 className="sectiontitle">{t('Líneas')}</h3>
        <div className="segmented small ln-seg" role="tablist">
          <button className={mine ? 'on' : ''} onClick={() => setSide('mine')} role="tab" aria-selected={mine}>{names.mine}</button>
          <button className={mine ? '' : 'on'} onClick={() => setSide('theirs')} role="tab" aria-selected={!mine}>{names.theirs}</button>
        </div>
      </div>
      {(teams.mine.length > 0 || teams.theirs.length > 0) && <LinesPhoto side={side} names={names} teams={teams} lines={m.lines!} onSave={savePhoto} />}
      {!spots.some((x) => x.player) ? (
        <p className="muted">{mine ? t('Añade tu plantilla para ver tus líneas.') : t('Haz una foto a la plantilla de {team} en tu partida para ver sus líneas.', { team: m.rival?.name ?? m.game!.rival })}</p>
      ) : (['forward', 'defense', 'goalie'] as const).map((kind) => (
        <div key={kind} className={`ln-group ${kind}`}>
          <h4>{titles[kind]}</h4>
          {lines.filter((l) => l.kind === kind).map((l) => (
            <div key={l.n} className="ln-row">
              <span className="ln-n" style={{ background: color }}>{l.n}</span>
              <div className="ln-spots">
                {l.spots.map((x) => {
                  const body = <><small>{x.position}{x.picked ? ' •' : ''}</small><span>{x.player ? short(x.player.name) : '—'}</span>{x.replaces && <em>{t('por {name}', { name: last(x.replaces.name) })}</em>}<b>{ovrText(x.player)}</b></>;
                  return <button key={x.slot} className="ln-spot" onClick={() => setEditing(x.slot)} aria-label={t('Cambiar {slot}: {name}', { slot: x.slot, name: x.player?.name ?? '—' })}>{body}</button>;
                })}
              </div>
              {kind !== 'goalie' && <span className="ln-avg" title={t('Media de la línea')}>{l.ovr ?? '—'}</span>}
            </div>
          ))}
        </div>
      ))}
      {hurt.length > 0 && <p className="small-print ln-out"><Ic as={Cross} />{t('De baja: {names}.', { names: hurt.map((p) => short(p.name)).join(', ') })}</p>}
      <p className="small-print muted">
        {!areRated(team) && team.length > 0 ? `${NO_RATINGS()} ` : ''}{t('La app propone las líneas por OVR y posición. Haz una foto a las del juego o toca un puesto para cambiarlo; los que eliges llevan un punto.')}
      </p>
      {Object.keys(picks).length > 0 && <button className="linkish" onClick={() => write({})}><Ic as={RotateCcw} />{t('Volver a las líneas propuestas')}</button>}
      {editing && (
        <PlayerPicker title={t('Puesto {slot}', { slot: editing })} players={team.filter((p) => !p.injured)} selected={spots.find((x) => x.slot === editing)?.player?.id} myTeam={m.me?.name ?? ''} teamOnly
          options={team.filter((p) => !p.injured && playsPosition(p, editPos)).sort((a, b) => Number(b.level === 'NHL') - Number(a.level === 'NHL') || b.overall - a.overall)
            .map((player) => ({ player, tag: spots.find((x) => x.player?.id === player.id)?.slot }))}
          onPick={pick} onReset={picks[editing] ? () => reset(editing) : undefined} resetLabel={t('Volver al propuesto')} onClose={() => setEditing(null)} />
      )}
    </section>
  );
}

/** Probable goalies of the game, with a button to say who really plays for either team. */
function Goalies({ franchise, m, ca, cb, stars, onChange, children }: { franchise: Franchise; m: Matchup; ca: string; cb: string; stars: Set<string>; onChange: (f: Franchise) => void; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<'mine' | 'theirs'>('mine');
  const { goalies, me, rival } = m;
  const { picked, auto, real } = goalies!;
  const key = gameKey(m.game!);
  const cur = franchise.goalies?.[key];
  const names = { mine: me ? nickname(me) : t('Tu equipo'), theirs: rival ? nickname(rival) : m.game!.rival };
  const team = side === 'mine' ? franchise.players.filter((p) => !p.team) : rivalPlayers(franchise, rival);
  const realHere = real[side] ? goalieNamed(team, real[side]!) : undefined;
  const tagOf = (p: Player) => [p.id === auto[side]?.id ? t('Probable') : '', p.id === realHere?.id ? t('En la real') : ''].filter(Boolean).join(' · ');
  const options: PickerOption[] = team.filter((p) => p.primaryPosition === 'G' && !p.injured).map((player) => ({ player, tag: tagOf(player) }))
    .sort((a, b) => Number(!!b.tag) - Number(!!a.tag) || b.player.overall - a.player.overall);
  const write = (id?: string) => {
    const { [key]: _, ...rest } = franchise.goalies ?? {};
    const next = { ...cur, [side]: id };
    onChange({ ...franchise, goalies: next.mine || next.theirs ? { ...rest, [key]: next } : rest });
    setOpen(false);
  };
  const chosen = (['mine', 'theirs'] as const).filter((x) => picked[x]).map((x) => names[x]);
  return (
    <>
      <div className="sectionhead">
        {children}
        <button className="tool" onClick={() => setOpen(true)} aria-label={t('Cambiar porteros')}><Ic as={PenLine} />{t('Cambiar')}</button>
      </div>
      <ul className="duels"><DuelRow label="G" a={goalies!.mine} b={goalies!.theirs} ca={ca} cb={cb} stars={stars} /></ul>
      {(real.mine || real.theirs) && <p className="small-print muted sp-picked">{t('En la real jugaron {a} y {b}.', { a: real.mine ?? '—', b: real.theirs ?? '—' })}</p>}
      {chosen.length > 0 && <p className="small-print muted sp-picked">{t('Elegido por ti para este partido: {teams}.', { teams: chosen.join(', ') })}</p>}
      {open && (
        <PlayerPicker key={side} title={t('Portero del partido')} players={franchise.players} options={options} selected={goalies![side]?.id} myTeam={me?.name ?? ''}
          onPick={write} onReset={picked[side] ? () => write() : undefined} resetLabel={t('Volver al probable')} onClose={() => setOpen(false)}>
          <div className="segmented small" role="tablist">
            {(['mine', 'theirs'] as const).map((x) => <button key={x} className={side === x ? 'on' : ''} onClick={() => setSide(x)} role="tab" aria-selected={side === x}>{names[x]}</button>)}
          </div>
          <p className="small-print muted">{t('Solo cambia este partido.')}</p>
        </PlayerPicker>
      )}
    </>
  );
}

const short = (name: string) => { const p = name.split(' '); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : name; };

/** The lines at a glance in the card: who wins each line and pair. */
function MatchupStrip({ m, ca, cb, onOpen }: { m: Matchup; ca: string; cb: string; onOpen: () => void }) {
  const units = unitsOf(m.duels!);
  const [me, rival] = [nickname(m.me!), m.rival ? nickname(m.rival) : m.game!.rival];
  const headline = unitsHeadline(units, me, rival);
  return (
    <button className="mstrip" onClick={onOpen}>
      <span className="gd-sec">{t('Duelos línea a línea')}</span>
      {headline && <span className="un-verdict">{headline}</span>}
      {units.map((u) => <UnitHead key={u.title} u={u} me={me} rival={rival} ca={ca} cb={cb} />)}
    </button>
  );
}
const last = (name: string) => { const p = name.split(' '); return p.length > 1 ? p.slice(1).join(' ') : name; };

function KeyLine({ k }: { k: Key }) {
  return <p className={`keyline ${k.tone}`}><span aria-hidden>{k.tone === 'good' ? '▲' : k.tone === 'bad' ? '▼' : 'ℹ'}</span> {k.text}</p>;
}

/** What a game means for the stories of your season and for the board. `at`: its place among your games. */
function seasonNews(f: Franchise, schedule: Schedule, rows: Record<string, Rec> | undefined, at: number, played: boolean): SeasonNews | undefined {
  const view = seasonView(f, schedule, rows);
  // With games in between, nobody knows how things will stand.
  if (!view || (!played && at !== view.done)) return undefined;
  return played ? { story: storyAfter(view, at + 1), board: f.goal && boardAfter(view, f.goal, at + 1) }
    : { story: storyBefore(view, at), board: f.goal && boardBefore(view, f.goal, at) };
}

/** The two things to do with a game, side by side under its score (Agenda). */
function CardActions({ onPreview, report, onNote, note }: { onPreview?: () => void; /** The game has its report to read */ report?: boolean; onNote: () => void; note: ReactNode }) {
  return (
    <div className="gd-actions">
      {onPreview && <button type="button" className="gd-go" onClick={onPreview}>{report ? t('Leer la crónica') : t('Previa completa')}<ChevronRight size={16} aria-hidden /></button>}
      <button type="button" onClick={onNote}>{note}</button>
    </div>
  );
}

/** «Hoy» / «14/4»: the next game in the strip of the series. */
const stripDay = (g: Game, day: string) => (g.date === day ? t('Hoy') : new Date(`${g.date}T12:00:00`).toLocaleDateString(getLang() === 'en' ? 'en-US' : 'es-ES', { day: 'numeric', month: 'numeric' }));

/** Your next game of the series with the result button, and the other series below (Agenda, in the playoffs). */
export function PlayoffCard({ franchise, schedule, rows, playoffs, onChange, onOpen, onOpenBracket }: {
  franchise: Franchise; schedule: Schedule; rows?: Record<string, Rec>; playoffs: MyPlayoffs; onChange: (f: Franchise) => void;
  /** Opens your next game in Game Day */ onOpen?: () => void; onOpenBracket: () => void;
}) {
  const m = useMatchup(franchise, schedule, null, playoffs);
  const [open, setOpen] = useState<{ key: string; noting?: boolean } | null>(null);
  const { run, bracket } = playoffs;
  const { view } = run;
  const next = view?.next;
  const saved = playoffsOf(franchise);
  const openSeries = (s: Series) => setOpen({ key: s.key });
  if (!m.me) return null;
  const colors = sideColors(m.me, m.rival);
  return (
    <>
      {next && m.game ? (
        <section className="gdcard" aria-label="Game Day">
          <MatchHeader franchise={franchise} m={m} label={gameLabel(m.game, m.day)} seriesScore={view!.score}
            action={<button type="button" onClick={onOpenBracket}>{t('Cuadro')}<ChevronRight aria-hidden /></button>} />
          <CardActions onPreview={onOpen} onNote={() => setOpen({ key: run.series!.key, noting: true })} note={<><Ic as={PenLine} />{t('Apuntar partido {n}', { n: next.n })}</>} />
          <SeriesStrip view={view!} dayLabel={(g) => stripDay(g, m.day)} onOpen={() => openSeries(run.series!)} />
          {next.n === 1 && run.series!.round === 1 && (!saved.seeds || saved.auto) && (
            <p className="gd-guess">{t('Rival según tu clasificación.')} <button type="button" onClick={onOpenBracket}>{t('¿No es este? Corrige los puestos')}</button></p>
          )}
          {m.duels!.filter((d) => d.mine?.overall || d.theirs?.overall).length >= 3 && onOpen && <MatchupStrip m={m} ca={colors.ca} cb={colors.cb} onOpen={onOpen} />}
          {m.keys![0] && <div className="gd-key"><KeyLine k={m.keys![0]} /></div>}
        </section>
      ) : <RunCard franchise={franchise} run={run} bracket={bracket} onOpenSeries={openSeries} onOpenBracket={onOpenBracket} />}
      {!next && onOpen && playoffs.games.length > 0 && <button type="button" className="card gd-lineup" onClick={onOpen}>{t('Leer la crónica del último partido')} ›</button>}
      {run.stage !== 'unknown' && <OtherSeries franchise={franchise} run={run} bracket={bracket} onOpen={openSeries} />}
      {open && <MySeriesSheet key={open.key} franchise={franchise} seriesKey={open.key} rows={rows} noting={open.noting} onChange={onChange} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Your game on a day you are only looking at (Agenda): its headline, the score and what to read of it. */
export function DayGameCard({ franchise, schedule, rows, playoffs, game, onChange, onOpen }: {
  franchise: Franchise; schedule: Schedule; rows?: Record<string, Rec>; /** When the game is one of them */ playoffs?: MyPlayoffs | null; game: Game; onChange: (f: Franchise) => void; onOpen: () => void;
}) {
  const m = useMatchup(franchise, schedule, gameKey(game), playoffs);
  const [scoring, setScoring] = useState(false);
  if (!m.me || !m.game) return null;
  const r = m.resultOf(m.game);
  return (
    <section className="gdcard gd-bare" aria-label="Game Day">
      <MatchHeader franchise={franchise} m={m} label="" />
      {/* A later game of the series cannot be noted before the ones that go first */}
      {!m.spot?.ahead && <CardActions onPreview={onOpen} report={!!r && (!!m.spot || !!franchise.gameStats?.[gameKey(m.game)])} onNote={() => setScoring(true)} note={<><Ic as={PenLine} />{r ? t('Cambiar') : t('Resultado')}</>} />}
      {scoring && m.spot && <MySeriesSheet franchise={franchise} seriesKey={m.spot.series.key} rows={rows} onChange={onChange} onClose={() => setScoring(false)} />}
      {scoring && !m.spot && <ScoreSheet franchise={franchise} games={m.games} game={m.game} onChange={onChange} onClose={() => setScoring(false)} />}
    </section>
  );
}

/** The game in the Agenda: header, the duels at a glance, a key and the next games. */
export function GameDayCard({ franchise, schedule, onChange, onOpen, onAdvance, between }: {
  franchise: Franchise; schedule: Schedule; onChange: (f: Franchise) => void; onOpen: () => void;
  /** Moves the save to the day of the game */ onAdvance: (day: string) => void; /** The rest of the league that day (phones): after the game and before its details */ between?: ReactNode;
}) {
  const m = useMatchup(franchise, schedule);
  const stars = useFranchiseIds(franchise);
  const [scoring, setScoring] = useState(false);
  if (!m.me) return null;
  if (!m.game) return <><section className="card"><h2 style={{ marginTop: 0 }}>{t('Temporada regular terminada')}</h2><p className="muted">{t('Tu equipo ya ha jugado sus {n} partidos.', { n: GAMES })}</p></section>{between}</>;
  const { ca, cb } = sideColors(m.me, m.rival);
  const { date } = m.game;
  const shown = m.duels!.filter((d) => d.mine?.overall || d.theirs?.overall);
  const today = m.game.date === m.day;
  const details = (
    <>
      {(m.goalies!.mine || m.goalies!.theirs) && (
        <div className="gd-sp">
          <Goalies franchise={franchise} m={m} ca={ca} cb={cb} stars={stars} onChange={onChange}>
            <span className="gd-sec"><Ic as={Star} />{t('Porteros probables')}</span>
          </Goalies>
        </div>
      )}
      {shown.length >= 3 && <MatchupStrip m={m} ca={ca} cb={cb} onOpen={onOpen} />}
      {!areRated(franchise.players) && franchise.players.length > 0 && <p className="small-print muted gd-norate">{NO_RATINGS()}</p>}
      <EstimatedNote players={franchise.players} className="gd-norate" />
      <button className="gd-lineup" onClick={onOpen}><Ic as={ListOrdered} />{t('Las líneas de los dos equipos')} ›</button>
      {m.keys![0] && <div className="gd-key"><KeyLine k={m.keys![0]} /></div>}
      {m.upcoming!.length > 0 && (
        <div className="gd-next">
          <span className="gd-sub">{t('Próximos rivales')}</span>
          <RivalStrip franchise={franchise} games={m.upcoming!} />
        </div>
      )}
    </>
  );
  return (
    <>
    {/* The day is right above, so the card opens with the headline: only a game of another day says when it is. */}
    <section className="gdcard gd-bare" aria-label="Game Day">
      <MatchHeader franchise={franchise} m={m} label={today ? undefined : gameLabel(m.game, m.day)}
        action={!today && <button type="button" onClick={() => onAdvance(date)}>{t('Avanzar a ese día')}<ChevronRight aria-hidden /></button>} />
      <CardActions onPreview={onOpen} report={!!m.resultOf(m.game) && !!franchise.gameStats?.[gameKey(m.game)]} onNote={() => setScoring(true)} note={<><Ic as={PenLine} />{m.resultOf(m.game) ? t('Cambiar') : t('Resultado')}</>} />
      {!between && details}
      {scoring && <ScoreSheet franchise={franchise} games={m.games} game={m.game} onChange={onChange} onClose={() => setScoring(false)} />}
    </section>
    {between}
    {between && <section className="gdcard" aria-label={t('Previa del partido')}>{details}</section>}
    </>
  );
}

/** Once the season has no games left: the last ones in a row, to look back at any of them. */
function GamesStrip({ franchise, m, onPick, onCalendar }: { franchise: Franchise; m: Matchup; onPick: (key: string) => void; onCalendar: () => void }) {
  const ref = useRef<HTMLUListElement>(null);
  const list = m.games.slice(-14);
  const logos = useLogos();
  const withLogos = list.some((g) => logos[g.rival]);
  useEffect(() => { if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth; }, []);
  return (
    <section className="gstrip" aria-label={t('Tus partidos')}>
      <div className="gs-head">
        <h2>{t('Últimos partidos')}</h2>
        <span>{t('Tu balance')} <b>{wlo(record(m.games, m.resultOf))}</b></span>
        <button onClick={onCalendar}><Ic as={CalendarDays} />{t('Calendario')}</button>
      </div>
      <ul className="gs-list" ref={ref}>
        {list.map((g) => {
          const r = teamByAbbr(franchise, g.rival);
          const s = m.resultOf(g);
          return (
            <li key={gameKey(g)}>
              <button className="gs-game" onClick={() => onPick(gameKey(g))}>
                {withLogos
                  ? <NextGame abbr={g.rival} name={r?.name} color={r?.color} color2={r?.color2} logo={logos[g.rival]} away={g.away} date={shortDate(g.date)} />
                  : <>
                    <span className="mini" style={{ background: r?.color, boxShadow: `inset 0 -2px 0 ${r?.color2}` }}>{g.away && <i>@</i>}{g.rival}</span>
                    <small>{shortDate(g.date)}</small>
                  </>}
                {s && <b className={won(s) ? 'w' : 'l'}>{scoreText(s)}</b>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Full preview of a game (Game Day page). */
export function GameDayPage({ franchise, onChange, onBack, showBack, onOpenBracket, focus }: { /** Game to open on; the next one if not given */ focus?: string; franchise: Franchise; onChange: (f: Franchise) => void; onBack: () => void; showBack: boolean; onOpenBracket: () => void }) {
  const schedule = useSchedule(franchise);
  const [picked, setPicked] = useState<string | null>(focus ?? null);
  // The save moved to another day (from the agenda column or the calendar): follow the next game again.
  const [shownDay, setShownDay] = useState(franchise.currentDate);
  if (shownDay !== franchise.currentDate) { setShownDay(franchise.currentDate); setPicked(null); }
  const me = myTeam(franchise)?.abbr;
  const rows = useMemo(() => (schedule ? saveRows(franchise, (me && schedule[me]) || []) : undefined), [franchise, schedule, me]);
  // A game of the regular season opened during the playoffs goes through its own calendar.
  const regular = !!picked && picked.slice(0, 10) < playoffsStart(franchise.season);
  const playoffs = useMemo(() => (schedule && !regular ? myPlayoffs(franchise, rows) : null), [franchise, schedule, rows, regular]);
  const m = useMatchup(franchise, schedule, picked, playoffs);
  const stars = useFranchiseIds(franchise);
  const [scoring, setScoring] = useState(false);
  const [calOpen, setCalOpen] = useState(false);

  const head = (
    <>
      {showBack && <button className="backlink" onClick={onBack}>‹ {t('Agenda')}</button>}
      <header className="pagehead hwhead"><small><Ic as={Puck} />{t('Temporada')} {seasonName(franchise.season)}</small><h1>Game Day</h1></header>
    </>
  );
  if (!schedule) return <>{head}<p className="muted">{t('Cargando calendario…')}</p></>;
  const newsOf = (game: Game, spot: PlayoffSpot) => {
    const result = playoffs!.results[gameKey(game)] ?? null;
    return <SeriesNewsCard franchise={franchise} report={!!result} news={seriesNews(franchise, playoffs!, { game, spot, result, me: m.me!, rows, schedule })} />;
  };
  if (m.me && !m.game && playoffs) {
    // With no game to play, the last one: it says how your series ended and who comes next.
    const last = playoffs.games[playoffs.games.length - 1];
    return (
      <div className="gdpage hw">
        {head}
        <PlayoffCard franchise={franchise} schedule={schedule} rows={rows} playoffs={playoffs} onChange={onChange} onOpenBracket={onOpenBracket} />
        {last && newsOf(last, playoffs.spots[gameKey(last)])}
      </div>
    );
  }
  const calendar = calOpen && <SeasonCalendar franchise={franchise} schedule={schedule} onChange={(f) => { setPicked(null); onChange(f); }} onClose={() => setCalOpen(false)} />;
  if (!m.me || !m.game) return (
    <div className="gdpage hw">
      {head}
      {m.games.length > 0 && <GamesStrip franchise={franchise} m={m} onPick={setPicked} onCalendar={() => setCalOpen(true)} />}
      {m.me && ownCalendar(franchise) && !isWhole(m.games)
        ? <UploadSchedule franchise={franchise} schedule={schedule} onChange={onChange} onOpenCalendar={() => setCalOpen(true)} />
        : <p className="card">{t('Tu equipo ya ha jugado sus {n} partidos.', { n: GAMES })}</p>}
      {calendar}
    </div>
  );
  // The arrows go through your playoff games, or through the calendar.
  const at = m.games.findIndex((g) => gameKey(g) === gameKey(m.game!));
  const [before, after] = [m.games[at - 1], m.games[at + 1]];
  const { spot } = m;
  const { ca, cb } = sideColors(m.me, m.rival);
  const hasRival = rivalPlayers(franchise, m.rival).length > 0;
  const [result, stats] = [m.resultOf(m.game), franchise.gameStats?.[gameKey(m.game)]];
  const news = playoffs ? undefined : seasonNews(franchise, schedule, rows, at, !!result);
  return (
    <div className="gdpage hw">
      <header className="gd-bar">
        <div>
          {showBack && <button type="button" className="gd-back" onClick={onBack}><ChevronLeft size={16} aria-hidden />{t('Agenda')}</button>}
          <h1 className={showBack ? 'sr-only' : ''}>Game Day</h1>
        </div>
        <div className="gd-step">
          <button type="button" disabled={!before} onClick={() => setPicked(gameKey(before))} aria-label={t('Partido anterior')}><ChevronLeft size={20} aria-hidden /></button>
          <span aria-live="polite">{spot ? t('Partido {n} de {total}', { n: spot.n, total: HOME_PATTERN.length }) : gameLabel(m.game, m.day)}</span>
          <button type="button" disabled={!after} onClick={() => setPicked(gameKey(after))} aria-label={t('Partido siguiente')}><ChevronRight size={20} aria-hidden /></button>
        </div>
        <button type="button" className="gd-cal" onClick={() => setCalOpen(true)} aria-label={t('Calendario')} title={t('Calendario')}><CalendarDays size={20} aria-hidden /></button>
      </header>
      <section className="gdcard gd-bare" aria-label={t('Previa del partido')}>
        {/* The bar above says the day, except in the playoffs, where it counts the games of the series. */}
        <MatchHeader franchise={franchise} m={m} label={spot && m.game.date !== m.day ? gameLabel(m.game, m.day) : undefined} onScore={() => setScoring(true)}
          below={spot && playoffs && <SeriesStrip view={playoffs.viewOf(spot.series)} dayLabel={(g) => stripDay(g, m.day)} selected={gameKey(m.game)} onPick={setPicked} />} />
      </section>

      {playoffs && spot && newsOf(m.game, spot)}

      {m.forms && !m.resultOf(m.game) && <GameStoryCard news={news} special={m.special} story={gameStory(franchise, schedule, { game: m.game, me: m.me, rival: m.rival, teams: teamsOf(franchise), before: m.before!, resultOf: m.resultOf, forms: m.forms, venue: m.special?.venue, rows, preview: franchise.previews?.[gameKey(m.game)] })} />}

      {!playoffs && result && stats && <GameReportCard news={news} franchise={franchise} special={m.special} report={gameReport(franchise, { game: m.game, result, stats, me: m.me, rival: m.rival, teams: teamsOf(franchise), games: m.games, resultOf: m.resultOf, schedule, rows, seriesTold: m.special?.series })} />}

      {!playoffs && result && !stats && news && (news.story || news.board) && <SeasonNewsCard news={news} />}

      {!playoffs && stats && <GameStatsCard stats={stats} me={m.me} rival={m.rival} rivalAbbr={m.game.rival} ca={ca} cb={cb} />}

      {!playoffs && (franchise.previews?.[gameKey(m.game)] || !m.resultOf(m.game)) && <PreviewCard preview={franchise.previews?.[gameKey(m.game)]} me={m.me} rival={m.rival} rivalAbbr={m.game.rival} ca={ca} cb={cb}
        photo={<SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} compact />} />}

      <section className="card">
        <Goalies franchise={franchise} m={m} ca={ca} cb={cb} stars={stars} onChange={onChange}>
          <h3 className="sectiontitle">{t('Porteros probables')}</h3>
        </Goalies>
        {!(m.goalies!.picked.mine && m.goalies!.picked.theirs) && <p className="small-print muted">{t('El primer portero de cada equipo, o el segundo si también jugó el día anterior.')}</p>}
      </section>

      <GameStars m={m} ids={stars} ca={ca} cb={cb} />

      <XFactorsCard franchise={franchise} onChange={onChange} photo={<SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} compact />}
        sides={[{ team: m.me, name: nickname(m.me), players: franchise.players.filter((p) => !p.team) }, { team: m.rival, name: m.rival ? nickname(m.rival) : m.game.rival, players: rivalPlayers(franchise, m.rival) }]} />

      <LinesCard franchise={franchise} m={m} ca={ca} cb={cb} onChange={onChange} />

      {m.duels!.some((d) => d.mine?.overall || d.theirs?.overall) && <section className="card">
        <div className="sectionhead">
          <h3 className="sectiontitle">{t('Duelos línea a línea')}</h3>
          <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} compact />
        </div>
        <LineDuels m={m} ca={ca} cb={cb} stars={stars} />
        <EstimatedNote players={m.duels!.flatMap((d) => [d.mine, d.theirs]).filter((p): p is Player => !!p)} />
        <p className="small-print muted">
          {hasRival ? t('Las dos primeras líneas y parejas de cada equipo. Toca un duelo para comparar sus atributos.') : t('Haz una foto a la plantilla de {team} en tu partida para ver sus líneas.', { team: m.rival?.name ?? m.game.rival })}
        </p>
      </section>}

      {m.keys!.length > 0 && (
        <section className="card">
          <h3 className="sectiontitle">{t('Claves del partido')}</h3>
          {m.keys!.map((k) => <KeyLine key={k.text} k={k} />)}
        </section>
      )}

      {/* The real form is the regular season's. */}
      {!playoffs && !ownCalendar(franchise) && <section className="card">
        <h3 className="sectiontitle">{t('Forma real de {team}', { team: m.rival ? nickname(m.rival) : m.game.rival })}</h3>
        <div className="formgrid">
          <span><b>{wlo(m.rivalForm!)}</b><small>{t('Balance')}</small></span>
          <span><b>{wlo(m.rivalForm!.last10)}</b><small>{t('Últimos 10')}</small></span>
          <span><b>{m.rivalForm!.streak ? `${m.rivalForm!.streak[0] === 'W' ? t('G') : t('P')}${m.rivalForm!.streak.slice(1)}` : '—'}</b><small>{t('Racha')}</small></span>
          <span><b>{wlo(m.rivalForm!.home)}</b><small>{t('En casa')}</small></span>
          <span><b>{wlo(m.rivalForm!.away)}</b><small>{t('Fuera')}</small></span>
        </div>
      </section>}

      {scoring && m.spot && <MySeriesSheet key={m.spot.series.key} franchise={franchise} seriesKey={m.spot.series.key} rows={rows} onChange={onChange} onClose={() => setScoring(false)} />}
      {scoring && !m.spot && <ScoreSheet franchise={franchise} games={m.games} game={m.game} onChange={onChange} onClose={() => setScoring(false)} />}
      {calendar}
    </div>
  );
}
