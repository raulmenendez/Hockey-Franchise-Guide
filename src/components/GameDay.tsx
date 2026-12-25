import { Ic, Puck } from './Icon';
import { CalendarDays, ListOrdered, PenLine, RotateCcw, Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import EstimatedNote from './EstimatedNote';
import { areRated, type Franchise, type Player, type Rec, ovrText } from '../types';
import { playsPosition, type Line, type Slot } from '../analysis';
import { myTeam, nickname, teamByAbbr, teamsOf, type LeagueTeam } from '../league';
import { MIN_GAMES, gameHeadline, type Standing } from '../headline';
import { byPts, toRecord } from '../realLeague';
import { GAMES, OPENING_DAY, gameKey, loadSchedule, played, realResult, record, seasonName, shortDate, weekday, wlo, won, type Game, type Record3, type Schedule } from '../schedule';
import { bothLines, gameKeys, goalieNamed, lineDuels, probableGoalies, realForm, rivalPlayers, savedResult, scoreText, sideOvr, type Duel, type Key } from '../gameday';
import LinesPhoto from './LinesPhoto';
import { mergePicks } from '../linesOcr';
import PlayerPicker, { type PickerOption } from './PlayerPicker';
import TeamBadge from './TeamBadge';
import { FranchiseBadge } from './Stars';
import { leagueStars } from '../stars';
import { notify } from '../notices';
import { saveRows } from '../saveStandings';
import ScoreSheet from './ScoreSheet';
import SeasonCalendar from './SeasonCalendar';
import SyncPhotos from './SyncPhotos';
import { t } from '../i18n';

/** Everything about the game in focus: the next one from the day your save is on, or one you pick. */
export function useMatchup(franchise: Franchise, schedule: Schedule | null, focusKey?: string | null) {
  return useMemo(() => {
    const me = myTeam(franchise);
    const day = franchise.currentDate ?? OPENING_DAY;
    const games = schedule && me ? schedule[me.abbr] ?? [] : [];
    const game = (focusKey && games.find((g) => gameKey(g) === focusKey)) || games.find((g) => g.date >= day);
    if (!schedule || !me || !game) return { me, day, games, game: undefined } as const;
    const rival = teamByAbbr(franchise, game.rival);
    const lines = bothLines(franchise, rival);
    const duels = lineDuels(lines);
    const goalies = probableGoalies(franchise, schedule, game, lines);
    const series = games.filter((g) => g.rival === game.rival);
    const before = games.filter((g) => gameKey(g) !== gameKey(game) && g.date < game.date);
    return {
      me, day, games, game, before, rival, lines, duels, goalies,
      keys: gameKeys(franchise, schedule, game, duels, goalies),
      myRecord: record(before, (g) => savedResult(franchise, g)),
      rivalForm: realForm(schedule, game.rival, game.date),
      series: { i: series.findIndex((g) => gameKey(g) === gameKey(game)) + 1, n: series.length, real: record(series, realResult), mine: record(series, (g) => savedResult(franchise, g)) },
      upcoming: games.filter((g) => g.date > game.date).slice(0, 6),
    } as const;
  }, [franchise, schedule, focusKey]);
}
type Matchup = ReturnType<typeof useMatchup>;

const NO_RATINGS = () => t('Las plantillas reales vienen sin medias: hasta que las pongas con fotos o a mano, el orden de las líneas no dice quién es mejor.');

const gameLabel = (g: Game, day: string) =>
  `${g.date === day ? t('Hoy') : `${weekday(g.date)} ${shortDate(g.date)}`} · ${g.away ? t('fuera') : t('en casa')}`;

/** W-L-OTL (when known) and whether the team plays at home or away. */
function RecordLine({ wl, away }: { wl?: Record3; away: boolean }) {
  return <small>{wl && <><b>{wlo(wl)}</b><i> · </i></>}<span>{away ? t('Fuera') : t('En casa')}</span></small>;
}

/** Place of a team in its division by your standings, once they are whole and have enough games to mean something. */
function standingOf(f: Franchise, rows: Record<string, Rec> | undefined, abbr: string): Standing | undefined {
  const team = teamByAbbr(f, abbr);
  if (!team || !rows) return undefined;
  const list = teamsOf(f).filter((x) => x.league === team.league && x.division === team.division).map((x) => ({ abbr: x.abbr, ...toRecord(rows[x.abbr] ?? [0, 0, 0]) }));
  if (list.some((x) => played(x) < MIN_GAMES)) return undefined;
  return { league: team.league === 'Conferencia Este' ? 'Este' : 'Oeste', division: team.division, rank: list.sort(byPts).findIndex((x) => x.abbr === abbr) + 1 };
}

/** The navy band of a game: its headline, both teams with their record, the result (or VS) and the averages. */
function MatchHeader({ franchise, m, label, action, onScore }: { franchise: Franchise; m: Matchup; label: string; action?: ReactNode; onScore: () => void }) {
  if (!m.game || !m.me) return null;
  const g = m.game;
  const r = savedResult(franchise, g);
  const real = realResult(g);
  const myAvg = sideOvr(m.duels!, 'mine', m.goalies!.mine);
  const theirAvg = sideOvr(m.duels!, 'theirs', m.goalies!.theirs);
  const rf = m.rivalForm!;
  const save = saveRows(franchise, m.games);
  const wlOf = (abbr: string, or: Record3) => (save?.[abbr] ? toRecord(save[abbr]) : played(or) ? or : undefined);
  const headline = gameHeadline({
    me: nickname(m.me), them: m.rival ? nickname(m.rival) : g.rival, game: g, result: r,
    before: m.before!.map((x) => ({ game: x, result: savedResult(franchise, x) })),
    myGoalie: m.goalies!.mine, theirGoalie: m.goalies!.theirs,
    mine: standingOf(franchise, save, m.me.abbr), theirs: standingOf(franchise, save, g.rival),
  });
  return (
    <div className="mh">
      <div className="mh-top">
        <span className="mh-label"><Ic as={Puck} />{label}</span>
        {action && <span className="mh-action">{action}</span>}
      </div>
      <h3 className="mh-head">{headline}</h3>
      <div className={`mh-teams ${r ? 'scored' : ''}`}>
        <TeamBadge team={m.me} size="lg" />
        <div className="mh-side">
          <b>{nickname(m.me)}</b>
          <RecordLine wl={wlOf(m.me.abbr, m.myRecord!)} away={g.away} />
        </div>
        {r ? (
          <button className="mh-score" onClick={onScore} aria-label={t('Cambiar resultado')}>
            <span>{r[0]}-{r[1]}</span>
            <i className={won(r) ? 'w' : 'l'}>{won(r) ? t('Victoria') : t('Derrota')}{r[2] ? ` ${t('(prór.)')}` : ''}</i>
          </button>
        ) : <button className="mh-vs" onClick={onScore} aria-label={t('Apuntar resultado')}>{g.away ? '@' : 'VS'}</button>}
        <div className="mh-side right">
          <b>{m.rival ? nickname(m.rival) : g.rival}</b>
          <RecordLine wl={wlOf(g.rival, rf)} away={!g.away} />
        </div>
        <TeamBadge team={m.rival} size="lg" />
      </div>
      <div className="mh-foot">
        <div>
          <span>{t('En la vida real')}: {real ? <b className={won(real) ? 'w' : 'l'}>{scoreText(real)}</b> : '—'}{m.series!.n > 1 && <> ({t('partido {i} de {n}', { i: m.series!.i, n: m.series!.n })})</>}</span>
          {myAvg !== null && theirAvg !== null && <span title={t('Media de las dos primeras líneas y parejas y del portero')}>{t('Medias')}: <b>{myAvg}-{theirAvg}</b></span>}
          {myAvg === null && <span>{franchise.players.some((p) => !p.team) ? t('Faltan las medias') : t('Añade tu plantilla')}</span>}
          <span>{t('Serie real')}: <b>{wlo(m.series!.real)}</b></span>
          {played(m.series!.mine) > 0 && <span>{t('Tu serie')}: <b>{wlo(m.series!.mine)}</b></span>}
        </div>
        <button className="mh-result" onClick={onScore}><Ic as={PenLine} />{t('Resultado')}</button>
      </div>
    </div>
  );
}

/** Tug of war from the centre towards the side that wins (a gap of `scale` fills that half). */
function TugBar({ a, b, ca, cb, scale = 10, thin }: { a?: number; b?: number; ca: string; cb: string; scale?: number; thin?: boolean }) {
  if (a === undefined || b === undefined) return <div className={`tug empty ${thin ? 'thin' : ''}`} />;
  const w = a > b ? 'a' : b > a ? 'b' : null;
  const pct = w ? Math.min(50, (Math.abs(a - b) / scale) * 50 + 3) : 0;
  return (
    <div className={`tug ${thin ? 'thin' : ''}`}>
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

/** «◀ Maple Leafs · Ganas 5 de 10 duelos · Bruins ▶» */
function Tally({ duels, me, rival }: { duels: Duel[]; me: LeagueTeam; rival?: LeagueTeam }) {
  const both = duels.filter((d) => d.mine?.overall && d.theirs?.overall);
  const won = both.filter((d) => d.mine!.overall > d.theirs!.overall).length;
  const lost = both.filter((d) => d.mine!.overall < d.theirs!.overall).length;
  if (!both.length) return null;
  return <p className="tally">◀ {nickname(me)} · {t('Ganas {a} de {n} duelos', { a: won, n: both.length })}{lost ? ` · ${t('pierdes {b}', { b: lost })}` : ''} · {rival ? nickname(rival) : ''} ▶</p>;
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

function DuelRow({ label, a, b, ca, cb, stars }: { stars: Set<string>; label: string; a?: Player; b?: Player; ca: string; cb: string }) {
  const [open, setOpen] = useState(false);
  const win = a?.overall && b?.overall ? (a.overall > b.overall ? 'a' : b.overall > a.overall ? 'b' : null) : null;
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
          {a ? <><b className="o" style={win === 'a' ? { background: ca } : undefined}>{ovrText(a)}</b> {short(a.name)}{stars.has(a.id) && <FranchiseBadge short />}</> : <span className="muted">—</span>}
        </span>
        <span className="dpos">{label}</span>
        <span className={`dn right ${win === 'b' ? 'won' : ''}`}>
          {b ? <>{short(b.name)}{stars.has(b.id) && <FranchiseBadge short />} <b className="o" style={win === 'b' ? { background: cb } : undefined}>{ovrText(b)}</b></> : <span className="muted">—</span>}
        </span>
      </button>
      <TugBar a={a?.overall || undefined} b={b?.overall || undefined} ca={ca} cb={cb} />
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
  const names = { mine: m.me ? nickname(m.me) : t('Tu equipo'), theirs: m.rival ? nickname(m.rival) : m.game!.rival };
  const rival = m.rival?.abbr;
  const picks = (mine ? franchise.myLines : rival && franchise.rivalLines?.[rival]) || {};
  const spots = lines.flatMap((l) => l.spots);
  const withLines = (f: Franchise, s: typeof side, next: Record<string, string>): Franchise =>
    (s === 'mine' ? { ...f, myLines: next } : rival ? { ...f, rivalLines: { ...f.rivalLines, [rival]: next } } : f);
  const write = (next: Record<string, string>) => { onChange(withLines(franchise, side, next)); setEditing(null); };
  const savePhoto = (read: Record<typeof side, Record<string, string>>) => {
    let f = franchise;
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
                  const body = <><small>{x.position}{x.picked ? ' •' : ''}</small><span>{x.player ? short(x.player.name) : '—'}</span><b>{ovrText(x.player)}</b></>;
                  return <button key={x.slot} className="ln-spot" onClick={() => setEditing(x.slot)} aria-label={t('Cambiar {slot}: {name}', { slot: x.slot, name: x.player?.name ?? '—' })}>{body}</button>;
                })}
              </div>
              {kind !== 'goalie' && <span className="ln-avg" title={t('Media de la línea')}>{l.ovr ?? '—'}</span>}
            </div>
          ))}
        </div>
      ))}
      <p className="small-print muted">
        {!areRated(team) && team.length > 0 ? `${NO_RATINGS()} ` : ''}{t('La app propone las líneas por OVR y posición. Haz una foto a las del juego o toca un puesto para cambiarlo; los que eliges llevan un punto.')}
      </p>
      {Object.keys(picks).length > 0 && <button className="linkish" onClick={() => write({})}><Ic as={RotateCcw} />{t('Volver a las líneas propuestas')}</button>}
      {editing && (
        <PlayerPicker title={t('Puesto {slot}', { slot: editing })} players={team} selected={spots.find((x) => x.slot === editing)?.player?.id} myTeam={m.me?.name ?? ''} teamOnly
          options={team.filter((p) => playsPosition(p, editPos)).sort((a, b) => Number(b.level === 'NHL') - Number(a.level === 'NHL') || b.overall - a.overall)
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
  const options: PickerOption[] = team.filter((p) => p.primaryPosition === 'G').map((player) => ({ player, tag: tagOf(player) }))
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

/** Duels at a glance in the card: «Matthews 92 [C1] ——|—— 88 Suzuki». */
function MatchupStrip({ duels, ca, cb, onOpen }: { duels: Duel[]; ca: string; cb: string; onOpen: () => void }) {
  const both = duels.filter((d) => d.mine?.overall && d.theirs?.overall);
  const won = both.filter((d) => d.mine!.overall > d.theirs!.overall).length;
  const lost = both.filter((d) => d.mine!.overall < d.theirs!.overall).length;
  return (
    <button className="mstrip" onClick={onOpen} aria-label={t('Duelos línea a línea')}>
      <span className="ms-head">
        <span className="gd-sec">{t('Duelos línea a línea')}</span>
        {both.length > 0 && <span className="ms-tally">{t('Ganas')} <b style={{ color: ca }}>{won}</b>-{lost}</span>}
      </span>
      {duels.filter((d) => d.mine || d.theirs).map((d) => {
        const a = d.mine, b = d.theirs;
        const w = a?.overall && b?.overall ? (a.overall > b.overall ? 'a' : b.overall > a.overall ? 'b' : null) : null;
        return (
          <span key={d.slot} className="ms-row">
            <span className={`ms-n left ${w === 'a' ? 'won' : ''}`}>{a ? last(a.name) : '—'}</span>
            <b className="ms-o" style={{ color: w === 'a' ? ca : undefined }}>{a?.overall || ''}</b>
            <span className="ms-pos">{d.slot}</span>
            <TugBar a={a?.overall || undefined} b={b?.overall || undefined} ca={ca} cb={cb} thin />
            <b className="ms-o" style={{ color: w === 'b' ? cb : undefined }}>{b?.overall || ''}</b>
            <span className={`ms-n ${w === 'b' ? 'won' : ''}`}>{b ? last(b.name) : '—'}</span>
          </span>
        );
      })}
    </button>
  );
}
const last = (name: string) => { const p = name.split(' '); return p.length > 1 ? p.slice(1).join(' ') : name; };

function KeyLine({ k }: { k: Key }) {
  return <p className={`keyline ${k.tone}`}><span aria-hidden>{k.tone === 'good' ? '▲' : k.tone === 'bad' ? '▼' : 'ℹ'}</span> {k.text}</p>;
}

/** The game in the Agenda: header, the duels at a glance, a key and the next games. */
export function GameDayCard({ franchise, schedule, onChange, onOpen, onOpenCalendar }: {
  franchise: Franchise; schedule: Schedule; onChange: (f: Franchise) => void; onOpen: () => void; onOpenCalendar: () => void;
}) {
  const m = useMatchup(franchise, schedule);
  const stars = useFranchiseIds(franchise);
  const [scoring, setScoring] = useState(false);
  if (!m.me) return null;
  if (!m.game) return <section className="card"><h2 style={{ marginTop: 0 }}>{t('Temporada regular terminada')}</h2><p className="muted">{t('Tu equipo ya ha jugado sus {n} partidos.', { n: GAMES })}</p></section>;
  const { ca, cb } = sideColors(m.me, m.rival);
  const shown = m.duels!.filter((d) => d.mine?.overall || d.theirs?.overall);
  return (
    <section className="gdcard" aria-label={t('Día de partido')}>
      <MatchHeader franchise={franchise} m={m} label={`${t('Día de partido')} · ${gameLabel(m.game, m.day)}`} onScore={() => setScoring(true)}
        action={<button className="mh-link" onClick={onOpenCalendar}><Ic as={CalendarDays} />{t('Calendario')}</button>} />
      {(m.goalies!.mine || m.goalies!.theirs) && (
        <div className="gd-sp">
          <Goalies franchise={franchise} m={m} ca={ca} cb={cb} stars={stars} onChange={onChange}>
            <span className="gd-sec"><Ic as={Star} />{t('Porteros probables')}</span>
          </Goalies>
        </div>
      )}
      {shown.length >= 3 && <MatchupStrip duels={m.duels!} ca={ca} cb={cb} onOpen={onOpen} />}
      {!areRated(franchise.players) && franchise.players.length > 0 && <p className="small-print muted gd-norate">{NO_RATINGS()}</p>}
      <EstimatedNote players={franchise.players} className="gd-norate" />
      <button className="gd-lineup" onClick={onOpen}><Ic as={ListOrdered} />{t('Las líneas de los dos equipos')} ›</button>
      {m.keys![0] && <div className="gd-key"><KeyLine k={m.keys![0]} /></div>}
      {m.upcoming!.length > 0 && (
        <div className="gd-next">
          <span className="gd-sub">{t('Próximos rivales')}</span>
          <ul>
            {m.upcoming!.map((g) => {
              const r = teamByAbbr(franchise, g.rival);
              return (
                <li key={gameKey(g)}>
                  <span className="mini" style={{ background: r?.color, boxShadow: `inset 0 -2px 0 ${r?.color2}` }}>{g.away && <i>@</i>}{g.rival}</span>
                  <small>{shortDate(g.date)}</small>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="gd-foot"><button className="gd-go" onClick={onOpen}>{t('Previa completa')} ›</button></div>
      {scoring && <ScoreSheet franchise={franchise} games={m.games} game={m.game} onChange={onChange} onClose={() => setScoring(false)} />}
    </section>
  );
}

/** Your next games in a row, to jump between previews; the calendar itself is the Agenda's. */
function GamesStrip({ franchise, m, onPick, onCalendar }: { franchise: Franchise; m: Matchup; onPick: (key: string) => void; onCalendar: () => void }) {
  const ref = useRef<HTMLUListElement>(null);
  const from = Math.max(0, m.games.findIndex((g) => m.game && gameKey(g) === gameKey(m.game)) - 2);
  const list = m.games.slice(from, from + 14);
  const rec = record(m.games, (g) => savedResult(franchise, g));
  useEffect(() => { ref.current?.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [m.game]);
  return (
    <section className="gstrip" aria-label={t('Tus partidos')}>
      <div className="gs-head">
        <h2>{t('Próximos partidos')}</h2>
        <span>{t('Tu balance')} <b>{wlo(rec)}</b></span>
        <button onClick={onCalendar}><Ic as={CalendarDays} />{t('Calendario')}</button>
      </div>
      <ul className="gs-list" ref={ref}>
        {list.map((g) => {
          const r = teamByAbbr(franchise, g.rival);
          const s = savedResult(franchise, g);
          const on = !!m.game && gameKey(g) === gameKey(m.game);
          return (
            <li key={gameKey(g)}>
              <button className={`gs-game ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onPick(gameKey(g))}>
                <span className="mini" style={{ background: r?.color, boxShadow: `inset 0 -2px 0 ${r?.color2}` }}>{g.away && <i>@</i>}{g.rival}</span>
                <small>{shortDate(g.date)}</small>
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
export function GameDayPage({ franchise, onChange, onBack, showBack }: { franchise: Franchise; onChange: (f: Franchise) => void; onBack: () => void; showBack: boolean }) {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  useEffect(() => { loadSchedule(franchise.season).then(setSchedule); }, [franchise.season]);
  const [picked, setPicked] = useState<string | null>(null);
  // The save moved to another day (from the agenda column or the calendar): follow the next game again.
  const [shownDay, setShownDay] = useState(franchise.currentDate);
  if (shownDay !== franchise.currentDate) { setShownDay(franchise.currentDate); setPicked(null); }
  const m = useMatchup(franchise, schedule, picked);
  const stars = useFranchiseIds(franchise);
  const [scoring, setScoring] = useState(false);
  const [calOpen, setCalOpen] = useState(false);

  const head = (
    <>
      {showBack && <button className="backlink" onClick={onBack}>‹ {t('Agenda')}</button>}
      <header className="pagehead hwhead"><small><Ic as={Puck} />{t('Temporada')} {seasonName(franchise.season)}</small><h1>{t('Día de partido')}</h1></header>
    </>
  );
  if (!schedule) return <>{head}<p className="muted">{t('Cargando calendario…')}</p></>;
  if (!m.me || !m.game) return <>{head}<p className="card">{t('Tu equipo ya ha jugado sus {n} partidos.', { n: GAMES })}</p></>;
  const { ca, cb } = sideColors(m.me, m.rival);
  const hasRival = rivalPlayers(franchise, m.rival).length > 0;
  return (
    <div className="gdpage hw">
      {head}
      <GamesStrip franchise={franchise} m={m} onPick={setPicked} onCalendar={() => setCalOpen(true)} />
      <section className="gdcard">
        <MatchHeader franchise={franchise} m={m} label={gameLabel(m.game, m.day)} onScore={() => setScoring(true)} />
      </section>

      <section className="card">
        <Goalies franchise={franchise} m={m} ca={ca} cb={cb} stars={stars} onChange={onChange}>
          <h3 className="sectiontitle">{t('Porteros probables')}</h3>
        </Goalies>
        {!(m.goalies!.picked.mine && m.goalies!.picked.theirs) && <p className="small-print muted">{t('El primer portero de cada equipo, o el segundo si también jugó el día anterior.')}</p>}
      </section>

      <GameStars m={m} ids={stars} ca={ca} cb={cb} />

      <LinesCard franchise={franchise} m={m} ca={ca} cb={cb} onChange={onChange} />

      {m.duels!.some((d) => d.mine?.overall || d.theirs?.overall) && <section className="card">
        <div className="sectionhead">
          <h3 className="sectiontitle">{t('Duelos línea a línea')}</h3>
          <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} compact />
        </div>
        <Tally duels={m.duels!} me={m.me} rival={m.rival} />
        <ul className="duels">
          {m.duels!.map((d) => <DuelRow key={d.slot} label={d.slot} a={d.mine} b={d.theirs} ca={ca} cb={cb} stars={stars} />)}
        </ul>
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

      <section className="card">
        <h3 className="sectiontitle">{t('Forma real de {team}', { team: m.rival ? nickname(m.rival) : m.game.rival })}</h3>
        <div className="formgrid">
          <span><b>{wlo(m.rivalForm!)}</b><small>{t('Balance')}</small></span>
          <span><b>{wlo(m.rivalForm!.last10)}</b><small>{t('Últimos 10')}</small></span>
          <span><b>{m.rivalForm!.streak ? `${m.rivalForm!.streak[0] === 'W' ? t('G') : t('P')}${m.rivalForm!.streak.slice(1)}` : '—'}</b><small>{t('Racha')}</small></span>
          <span><b>{wlo(m.rivalForm!.home)}</b><small>{t('En casa')}</small></span>
          <span><b>{wlo(m.rivalForm!.away)}</b><small>{t('Fuera')}</small></span>
        </div>
      </section>

      {scoring && <ScoreSheet franchise={franchise} games={m.games} game={m.game} onChange={onChange} onClose={() => setScoring(false)} />}
      {calOpen && <SeasonCalendar franchise={franchise} schedule={schedule} onChange={(f) => { setPicked(null); onChange(f); }} onClose={() => setCalOpen(false)} />}
    </div>
  );
}
