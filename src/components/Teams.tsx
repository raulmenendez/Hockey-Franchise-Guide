import { Camera, ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { seasonName } from '../schedule';
import { teamDepth, teamLines, teamSummary } from '../analysis';
import { byDivision, myTeam, nickname, teamsOf, type LeagueTeam } from '../league';
import { leagueStars, type StarMove } from '../stars';
import { norm } from '../players';
import EstimatedNote from './EstimatedNote';
import { isFreeAgent, isRetired, levelLabel, teamLabel, type Franchise, type Player, ovrText } from '../types';
import { useTableTeam } from '../tableTeam';
import { t } from '../i18n';
import type { Reality, RealPlayer } from '../reality';
import { rosterPlayers, type RosterFile } from '../rosters';
import { Pills } from './FilterBar';
import PageHead from './PageHead';
import { RealityCard } from './RealityMeter';
import Roster from './Roster';
import SectionTabs from './SectionTabs';
import TeamBadge from './TeamBadge';
import { TeamPositions, TeamStats, weakSpots } from './TeamAnalysis';
import { StarNotes } from './Stars';
import { RosterBox, RosterHead, RosterList, RosterMore, RosterPlayer, RosterRow, RosterSheet } from './RosterArt';

interface Props {
  franchise: Franchise;
  /** Real moves still to do that change the stars of a team */
  changes: StarMove[];
  onChange: (f: Franchise) => void;
  onOpenMove: (c: StarMove) => void;
  onSelect: (p: Player) => void;
  /** `team`: undefined for yours */
  onAdd: (team?: string) => void;
  onPhoto: () => void;
  /** First season only: the rosters you start with, the real ones on the day of your save and how close yours are to them */
  file: RosterFile | null;
  real: Map<string, RealPlayer[]> | null;
  reality: Reality | null;
  onOpenGaps: () => void;
  /** The meter is already in the strip under the header */
  wide: boolean;
}

/** Which rosters: the ones of the start, your league or the real ones */
type Mode = 'start' | 'live' | 'real';

const changesText = (n: number) => (n === 1 ? t('1 cambio') : t('{n} cambios', { n }));

/**
 * Plantillas, as in the basketball app: one team in detail or the 32 of them. It opens on all of them, and
 * each one shows the same: its stars, its players and what it lacks by position.
 */
export default function Teams({ franchise, changes, onChange, onOpenMove, onSelect, onAdd, onPhoto, file, real, reality, onOpenGaps, wide }: Props) {
  const [picked, setMode] = useState<Mode>('live');
  const mode = file && real ? picked : 'live';
  const me = myTeam(franchise);
  const teams = teamsOf(franchise);
  const [layout, setLayout] = useState<'team' | 'all'>('all');
  const [view, setView] = useState<'players' | 'positions'>('players');
  const [teamId, setTeamId] = useState(me?.id ?? teams[0]?.id);
  const team = teams.find((x) => x.id === teamId) ?? me ?? teams[0];
  const mine = !me || team.id === me.id;

  const start = useMemo(() => (mode === 'live' || !file ? NONE : rosterPlayers(franchise, file)), [mode, file, franchise.teams, franchise.myTeamId]);
  const byTeam = useMemo(() => {
    const out = new Map<string, Player[]>();
    if (mode === 'real' && real) {
      // The full card of each real player comes from the starting rosters.
      const cards = new Map(start.map((p) => [`${p.name}|${p.overall}`, p]));
      for (const [abbr, list] of real) {
        const x = teams.find((y) => y.abbr === abbr);
        if (x) out.set(x.name, list.flatMap((r) => cards.get(`${r.name}|${r.ovr}`) ?? []));
      }
      return out;
    }
    for (const p of mode === 'start' ? start : franchise.players) {
      if (isFreeAgent(p) || isRetired(p)) continue;
      const key = p.team ?? me?.name ?? '';
      const list = out.get(key);
      if (list) list.push(p); else out.set(key, [p]);
    }
    return out;
  }, [franchise.players, me?.name, mode, start, real]);
  const players = byTeam.get(me ? team.name : '') ?? NONE;
  const stars = useMemo(() => leagueStars(franchise), [franchise]);
  const depth = useMemo(() => teamDepth(players), [players]);
  const needs = depth.filter((d) => d.flags.length).length;
  // Teams whose stars have already changed in the real league, so the red dot of the section leads somewhere.
  const dueIn = (x: LeagueTeam) => (mode === 'live' ? changes.filter((c) => c.due && c.teams.includes(x.abbr)).length : 0);

  // Same order as the list: league, division, name.
  const groups = byDivision(teams).flatMap((l) => l.divisions.map((d) => ({ ...d, league: l.league })));
  const order = groups.flatMap((g) => g.teams);
  const step = (n: number) => setTeamId(order[(order.findIndex((x) => x.id === team.id) + n + order.length) % order.length].id);
  const s = stars.find((x) => x.team.id === team.id);
  const art = useTableTeam(franchise);
  // A team opens from its top, and going back leaves the list where you were.
  const listScroll = useRef(0);
  const show = (next: 'team' | 'all') => { if (next === layout) return; if (next === 'team' && window.scrollY) listScroll.current = window.scrollY; setLayout(next); };
  const last = useRef(layout);
  useEffect(() => { if (last.current === layout) return; last.current = layout; window.scrollTo(0, layout === 'team' ? 0 : listScroll.current); }, [layout]);

  return (
    <>
      <PageHead icon={Users} eyebrow={`${t('Temporada')} ${seasonName(franchise.season)} · ${mode === 'live' ? t('Tu liga') : mode === 'real' ? t('Liga real') : t('Inicio')}`}
        title={mode === 'live' ? t('Plantillas de tu liga') : mode === 'real' ? t('Plantillas reales') : t('Plantillas del inicio')} brief
        text={mode === 'live' ? t('Las plantillas actuales de tu liga, con todos los traspasos, fichajes y retiradas que has hecho.')
          : mode === 'real' ? t('Los 23 mejores jugadores de cada equipo en la liga real, en el día de tu partida. Solo para consultar.')
            : t('Las plantillas con las que empieza la partida (las reales del día en que se cargaron). Solo para consultar.')} />
      {!wide && reality && mode === 'live' && <RealityCard r={reality} onOpen={onOpenGaps} />}
      <SectionTabs active={layout}>
        <div className="pillrow">
          {file && real && <Pills label={t('Plantillas')} value={mode} onChange={setMode} options={[['start', t('Inicio')], ['live', t('Tu liga')], ['real', t('Real')]]} />}
          <Pills label={t('Vista')} value={layout} onChange={show} options={[['all', t('Todos los equipos')], ['team', t('Detalle de equipo')]]} />
        </div>
      </SectionTabs>

      {layout === 'team' && <EstimatedNote players={players} />}
      {layout === 'all' ? (
        <AllTeams key={mode} franchise={franchise} groups={groups} mine={me?.id} live={mode === 'live'} dueIn={dueIn} playersOf={(x) => byTeam.get(x.name) ?? NONE} onSelect={onSelect}
          onOpen={(id) => { listScroll.current = window.scrollY; setTeamId(id); show('team'); }} />
      ) : (
        <>
          <div className="teampicker">
            <button onClick={() => step(-1)} aria-label={t('Equipo anterior')}><ChevronLeft size={20} aria-hidden /></button>
            <TeamBadge team={team} />
            <select value={team.id} onChange={(e) => setTeamId(e.target.value)} aria-label={t('Equipo')}>
              {groups.map((g) => (
                <optgroup key={g.league + g.division} label={`${t(g.league)} · ${t(g.division)}`}>
                  {g.teams.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === me?.id ? ` (${t('Mi equipo')})` : ''}{dueIn(x) ? ` · ${changesText(dueIn(x))}` : ''}</option>)}
                </optgroup>
              ))}
            </select>
            <button onClick={() => step(1)} aria-label={t('Equipo siguiente')}><ChevronRight size={20} aria-hidden /></button>
          </div>
          {!mine && <button className="linkish backtomine" onClick={() => setTeamId(me!.id)}>‹ {t('Volver a mi equipo')}</button>}

          {mode !== 'live' ? <ReadOnly franchise={franchise} team={team} players={players} real={mode === 'real'} /> : <>
          <RosterSheet team={art(team.abbr)} city={cityOf(team)} line={bandLine(team, players)}>
            {players.length > 0 && <TeamStats players={players} budget={mine ? franchise.budget : undefined} />}
            <div className="rt-tools">
              <button type="button" onClick={() => onAdd(mine ? undefined : team.name)}><Plus size={16} aria-hidden />{t('Añadir jugador')}</button>
              <button type="button" onClick={onPhoto}><Camera size={16} aria-hidden />{t('Leer fotos')}</button>
            </div>
            {s && <StarNotes s={s} franchise={franchise} changes={changes.filter((c) => c.teams.includes(team.abbr))} onChange={onChange} onOpenMove={onOpenMove} />}
          </RosterSheet>

          <Pills big label={team.name} value={view} onChange={setView} options={[
            ['players', t('Jugadores')], ['positions', <>{t('Por posición')}{needs > 0 && <small title={needs === 1 ? t('1 a reforzar') : t('{n} a reforzar', { n: needs })}>{needs}</small>}</>],
          ]} />
          {view === 'players'
            ? <Roster key={team.id} franchise={franchise} team={art(team.abbr)} players={players} stars={s} onChange={onChange} onSelect={onSelect} />
            : players.length ? <TeamPositions team={art(team.abbr)} depth={depth} onSelect={onSelect} />
              : <p className="muted">{t('Añade jugadores o impórtalos desde el menú, en Datos y liga, para ver el análisis del equipo.')}</p>}
          </>}
        </>
      )}
    </>
  );
}
const NONE: Player[] = [];

/** Starting or real roster of a team, to look at; in the real one, who is somewhere else in your league. */
function ReadOnly({ franchise, team, players, real }: { franchise: Franchise; team: LeagueTeam; players: Player[]; real: boolean }) {
  const art = useTableTeam(franchise);
  const now = useMemo(() => {
    const out = new Map<string, Player>();
    for (const p of franchise.players) { const k = norm(p.name); const old = out.get(k); if (!old || p.overall > old.overall) out.set(k, p); }
    return out;
  }, [franchise.players]);
  const me = myTeam(franchise);
  const list = real ? players : [...players].sort((a, b) => Number(b.level === 'NHL') - Number(a.level === 'NHL') || b.overall - a.overall);
  return (
    <RosterSheet team={art(team.abbr)} city={cityOf(team)} line={bandLine(team, players)}>
      {!list.length && <p className="rt-why">{t('Sin jugadores')}</p>}
      <ul>
        {list.map((p) => {
          const mine = now.get(norm(p.name));
          const away = real && mine && (mine.team ?? me?.name) !== (p.team ?? me?.name) ? teamLabel(mine) : null;
          return (
            <RosterPlayer key={p.id} num={p.primaryPosition} name={p.name} value={ovrText(p)} sub={<>
              {[...p.secondaryPositions.slice(0, 2), p.age && t('{n} años', { n: p.age }), p.level !== 'NHL' && levelLabel(p.level)].filter(Boolean).join(' · ')}
              {away && <span className="rt-warn"> · {t('en tu liga: {team}', { team: away })}</span>}
            </>} />
          );
        })}
      </ul>
    </RosterSheet>
  );
}

/** Nick of a player in the list of a team: «Van Riemsdyk» */
const lastName = (name: string) => name.replace(/^\S+ /, '');
const byOverall = (a: Player, b: Player) => b.overall - a.overall;
const cityOf = (x: LeagueTeam) => x.name.slice(0, x.name.length - nickname(x).length).trim() || x.league;
const countText = (n: number) => (n === 1 ? t('1 jugador') : t('{n} jugadores', { n }));
const bandLine = (x: LeagueTeam, players: Player[]) => {
  const { avgOvr } = teamSummary(players);
  return [t(x.division), countText(players.length), avgOvr > 0 && t('Media {n}', { n: avgOvr.toFixed(0) })].filter(Boolean).join(' · ');
};

/** The 32 teams by division, a row each: its first line, pair and goalie unfold, and from there the whole roster opens. */
function AllTeams({ franchise, groups, mine, live, dueIn, playersOf, onOpen, onSelect }: {
  franchise: Franchise; groups: { league: string; division: string; teams: LeagueTeam[] }[]; mine?: string; /** Your league, and not one only to look at */ live: boolean; dueIn: (x: LeagueTeam) => number;
  playersOf: (x: LeagueTeam) => Player[]; onOpen: (id: string) => void; onSelect: (p: Player) => void;
}) {
  const art = useTableTeam(franchise);
  const [open, setOpen] = useState<string[]>(mine ? [mine] : []);
  const row = (x: LeagueTeam) => {
    const players = playersOf(x);
    const { avgOvr } = teamSummary(players);
    const out = live ? players.filter((p) => p.injured) : [];
    const weak = players.length ? weakSpots(players) : 0;
    const due = dueIn(x);
    const isOpen = open.includes(x.id);
    const line = [countText(players.length), weak === 0 ? t('Sin huecos claros') : weak === 1 ? t('1 a reforzar') : t('{n} a reforzar', { n: weak })].join(' · ');
    const first = isOpen ? teamLines(players, live ? (x.id === mine ? franchise.myLines : franchise.rivalLines?.[x.abbr]) : undefined).filter((l) => l.n === 1).flatMap((l) => l.spots) : [];
    return (
      <RosterRow key={x.id} team={art(x.abbr)} open={isOpen} onToggle={() => setOpen(isOpen ? open.filter((id) => id !== x.id) : [...open, x.id])}
        line={[...players].sort(byOverall).slice(0, 3).map((p) => lastName(p.name)).join(', ') || t('Sin jugadores')}
        openLine={players.length ? line : t('Sin jugadores')}
        badge={due > 0 ? changesText(due) : undefined}
        injured={{ n: out.length, label: t('Lesionados') }}
        value={avgOvr > 0 ? avgOvr.toFixed(0) : undefined} valueTitle={t('Media OVR del primer equipo')}>
        {players.length > 0 && <div className="rt-cap"><span>{t('Primera línea, pareja y portero')}</span><span>OVR</span></div>}
        <RosterList players={first.flatMap(({ slot, position, player: p, replaces }) => (p ? [{
          id: slot, pos: position, name: p.name, note: replaces && t('por {name}', { name: lastName(replaces.name) }), value: p.overall > 0 ? ovrText(p) : undefined, onClick: live ? () => onSelect(p) : undefined,
        }] : []))} />
        {out.length > 0 && <p className="rt-out"><b>{t('Lesionados')}:</b> {out.map((p) => p.name).join(', ')}</p>}
        <RosterMore label={live ? t('Plantilla completa y acciones') : t('Plantilla completa')} onClick={() => onOpen(x.id)} />
      </RosterRow>
    );
  };
  return (
    <div className="rt-stack">
      {groups.map((g) => (
        <section key={g.league + g.division}>
          <RosterHead title={t(g.division)} note={t(g.league)} />
          <RosterBox>{g.teams.map(row)}</RosterBox>
        </section>
      ))}
    </div>
  );
}
