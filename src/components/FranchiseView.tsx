import { ArrowLeftRight, CalendarDays, GraduationCap, PenLine, UserMinus, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Franchise, Player } from '../types';
import Teams from './Teams';
import ImportExport from './ImportExport';
import PlayerForm from './PlayerForm';
import PhotoImport from './PhotoImport';
import { FreeAgents } from './Market';
import { Draft, Retirements, Signings, Trades, type MovesView } from './RealMoves';
import { SeasonDraft, SeasonRetirements, SeasonSignings, SeasonTrades } from './LaterSeasons';
import { isFirstSeason } from '../season';
import { useNewRumors } from '../hooks/useNewRumors';
import { hasLiveRumors } from '../rumors';
import { inRealSeason, indexMoves, loadMoves, type MovesFile, type MovesSection } from '../moves';
import { OPENING_DAY, loadSchedule, seasonName, shortDate, type Schedule } from '../schedule';
import { ownCalendar, useSchedule } from '../mySchedule';
import { newResults, useRealSeen } from '../realNews';
import { navBadges, pendingMoves, type NavBadge } from '../badges';
import { notify } from '../notices';
import Badge from './Badge';
import Notices from './Notices';
import { leagueStars, pendingStarMoves } from '../stars';
import { myTeam, rivalTeams, teamColors } from '../league';
import Agenda, { type HomeMode } from './Agenda';
import AgendaResizer from './AgendaResizer';
import GameSetup from './GameSetup';
import { GameDayPage } from './GameDay';
import RealRosters from './RealRosters';
import LogoImporter from './LogoImporter';
import Standings, { showBracket } from './Standings';
import SaveWeek from './SaveWeek';
import SeasonCalendar from './SeasonCalendar';
import TeamHero from './TeamHero';
import { teamLine } from '../teamLine';
import Header, { type Section, type Tab } from './Header';
import MoveLog from './MoveLog';
import { logChange } from '../log';
import { t, tx } from '../i18n';
import { teamTheme } from '../teamTheme';
import NextUp from './NextUp';
import { compareWithReal, realRosters } from '../reality';
import { loadRosters, type RosterFile } from '../rosters';
import { RealityGapsButton, RealityGapsSheet, RealityStripMeter } from './RealityMeter';
import { WIDE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';

interface Props { franchise: Franchise; onChange: (f: Franchise) => void; saves: Franchise[]; onOpenSave: (id: string) => void; onBack: () => void; onDelete: () => void }

export default function FranchiseView({ franchise, onChange, saves, onOpenSave, onBack, onDelete }: Props) {
  // PC and landscape tablet show the agenda as a side column, so they open on the results of your save instead, as in the basketball app.
  const wide = useMediaQuery(WIDE_QUERY);
  const [{ tab, landed }, setPlace] = useState<{ tab: Tab; /** Opened by the app, not picked by you */ landed: boolean }>(() => (window.matchMedia?.(WIDE_QUERY).matches ? LANDING : { tab: 'agenda', landed: false }));
  // The home screen has four options on a phone; on a wide screen your league is a section of its own.
  const [home, setHome] = useState<HomeMode>('date');
  const go = (x: Tab) => { if (x !== 'gameday' && tab !== 'gameday') setLook(null); setFocusGame(undefined); if (!wide) setHome(x === 'league' ? 'league' : 'date'); if (!wide && x === 'league') x = 'agenda'; setPlace(wide && x === 'agenda' ? LANDING : { tab: x, landed: false }); setRequest((r) => (r.view === 'done' && !r.search ? r : { view: 'done', n: r.n + 1 })); window.scrollTo(0, 0); };
  const first = isFirstSeason(franchise);
  // Turning the tablet: your league goes from an option of the home screen to its own section, and back.
  useEffect(() => {
    if (wide && tab === 'agenda') { setPlace(home === 'league' ? { tab: 'league', landed: false } : LANDING); if (home === 'league') setHome('date'); }
    if (!wide && tab === 'league') { setPlace({ tab: 'agenda', landed: false }); setHome('league'); }
  }, [wide, tab, home]);
  const openBracket = () => { showBracket(); go('league'); };
  // The day on screen, one for the agenda and for your league: the one of your save unless you are looking at another.
  const [look, setLook] = useState<{ day: string; from?: string } | null>(null);
  const shown = (look?.from === franchise.currentDate && look?.day) || (franchise.currentDate ?? OPENING_DAY);
  const showDay = (d: string | null) => setLook(d && d !== (franchise.currentDate ?? OPENING_DAY) ? { day: d, from: franchise.currentDate } : null);
  const advance = (d: string) => {
    const before = franchise.currentDate;
    onChange({ ...franchise, currentDate: d });
    notify({ text: t('Tu partida está en el {d}', { d: shortDate(d) }), undo: (f) => ({ ...f, currentDate: before }) });
  };
  /** Calendar open, on a day */
  const [calDay, setCalDay] = useState<string | null>(null);
  const openCalendar = (d?: string) => setCalDay(d ?? shown);
  /** Game that Game Day opens on */
  const [focusGame, setFocusGame] = useState<string | undefined>();
  const [editing, setEditing] = useState<Player | 'new' | null>(null);
  const [newTeam, setNewTeam] = useState<string | undefined>(undefined);

  const addPlayer = (team?: string) => { setNewTeam(team); setEditing('new'); };
  const savePlayer = (edited: Player) => {
    const p = { ...edited, seen: franchise.season };
    const exists = franchise.players.some((x) => x.id === p.id);
    onChange(logChange(franchise, { ...franchise, players: exists ? franchise.players.map((x) => (x.id === p.id ? p : x)) : [...franchise.players, p] }, 'edit'));
    setEditing(null);
  };
  const deletePlayer = (id: string) => {
    onChange({ ...franchise, players: franchise.players.filter((x) => x.id !== id) });
    notify(t('Jugador borrado.'));
    setEditing(null);
  };

  // Badges, as in the basketball app: real moves due by the day of the save and what is new in the real league
  const day = franchise.currentDate ?? OPENING_DAY;
  const [real, setReal] = useState<{ moves: MovesFile | null; schedule: Schedule } | null>(null);
  useEffect(() => {
    let on = true;
    // From the second season on there are no real results to announce.
    const own = ownCalendar(franchise);
    Promise.all([loadMoves(), own ? {} : loadSchedule()]).then(([moves, schedule]) => on && setReal({ moves, schedule }));
    return () => { on = false; };
  }, [franchise.season]);
  // From the second season on everything is new: no real moves to copy, so no tasks, badges or notices about them.
  const follows = inRealSeason(franchise);
  const moves = useMemo(() => (follows && real?.moves?.moves) || [], [real, follows]);
  const index = useMemo(() => indexMoves(franchise, moves), [franchise, moves]);
  const pending = useMemo(() => pendingMoves(franchise, moves, index, day), [franchise, moves, index, day]);
  const seen = useRealSeen(franchise.id);
  const results = useMemo(() => (real ? newResults(real.schedule, day, seen) : 0), [real, day, seen]);
  const rumors = useNewRumors(hasLiveRumors(franchise));
  // Opens Traspasos or Fichajes on what a notice is about (n remounts it there); any other way in starts it as usual.
  const [request, setRequest] = useState<{ view: MovesView; n: number; search?: string }>({ view: 'done', n: 0 });
  const openMoves = (section: MovesSection, view: MovesView, search?: string) => { go(section); setRequest((r) => ({ view, n: r.n + 1, search })); };
  // How close your league is to the real one: only while there is a real one to follow.
  const [rosters, setRosters] = useState<RosterFile | null>(null);
  useEffect(() => { let on = true; if (follows) loadRosters().then((x) => on && setRosters(x)); else setRosters(null); return () => { on = false; }; }, [follows]);
  const realTeams = useMemo(() => (rosters && moves.length ? realRosters(rosters, moves, day) : null), [rosters, moves, day]);
  const reality = useMemo(() => (realTeams ? compareWithReal(franchise, realTeams, moves, index, day) : null), [franchise, realTeams, moves, index, day]);
  const [gapsOpen, setGapsOpen] = useState(false);
  const starMoves = useMemo(() => pendingStarMoves(franchise, leagueStars(franchise), moves, index, day), [franchise, moves, index, day]);
  const badges = useMemo(() => navBadges(franchise, pending, starMoves.some((c) => c.due), { rumors, results }), [franchise, pending, starMoves, rumors, results]);

  // Agenda and Game Day take your team's colours (on :root, so the sheets opened over the page get them too).
  const tc = teamColors(franchise);
  useEffect(() => {
    if (!tc) return;
    const vars = teamTheme(tc.color, tc.color2);
    const root = document.documentElement.style;
    for (const [k, v] of Object.entries(vars)) root.setProperty(k, v);
    return () => { for (const k of Object.keys(vars)) root.removeProperty(k); };
  }, [tc?.color, tc?.color2]);

  // Your team and how it is doing, for the header
  const me = myTeam(franchise);
  const calendar = useSchedule(franchise);
  const line = useMemo(() => teamLine(franchise, (me && calendar?.[me.abbr]) || []), [franchise, calendar, me?.abbr]);
  const [savesOpen, setSavesOpen] = useState(false);

  const agendaEl = <Agenda franchise={franchise} onChange={onChange} mode={home} onModeChange={setHome} shown={shown} onShow={showDay} onAdvance={advance} onOpenCalendar={openCalendar} weekAbove={wide && tab === 'league'} wide={wide} goTo={go} onOpenBracket={openBracket} pending={follows && real?.moves ? pending : null} file={follows ? real?.moves ?? null : null} moveIndex={index} onOpenMoves={(section, pendingOnly) => openMoves(section, pendingOnly ? 'pending' : 'done')} onEvaluateTrade={() => openMoves('trades', 'trade')} onOpenAdvisor={() => openMoves('trades', 'advisor')} onOpenGameDay={(key) => { go('gameday'); setFocusGame(key); }} />;

  const navBtn = ({ id, short, icon }: (typeof BOTTOM)[number]) => (
    <NavBtn key={id} icon={icon!} label={short()} on={tab === id} onClick={() => go(id)} badge={badges[id]} />
  );

  return (
    <div className={`page hw hwbg ${wide ? 'layout-wide' : 'layout-narrow'}`}>
      <Header line={line} savesOpen={savesOpen} onSavesOpen={setSavesOpen} franchise={franchise} onChange={onChange} saves={saves} onOpenSave={onOpenSave} onBack={onBack} onDelete={onDelete} wide={wide} tab={tab} go={go} sections={SECTIONS.filter((x) => x.id !== 'standings' || first)} badges={badges}
        strip={reality ? <RealityStripMeter r={reality} /> : !follows && <span className="muted">{t('Desde la segunda temporada, tu liga sigue su propio camino.')}</span>}
        stripSide={reality && <RealityGapsButton r={reality} onOpen={() => setGapsOpen(true)} />}
        hero={wide && tab === 'league' && me && <TeamHero key={me.id} team={me} line={line} season={seasonName(franchise.season)} onSeason={() => setSavesOpen(true)}>{calendar && <SaveWeek franchise={franchise} schedule={calendar} shown={shown} onShow={showDay} onOpenCalendar={openCalendar} onOpenBracket={openBracket} file={follows ? real?.moves ?? null : null} moveIndex={index} />}</TeamHero>} />
      <div className="shell">
        <main className={`content ${wide ? '' : 'withnav'}`}>
          {tab === 'agenda' && !wide && <div className="agenda hw">{agendaEl}</div>}
          {tab === 'roster' && <Teams franchise={franchise} changes={starMoves} onChange={onChange} onOpenMove={(c) => openMoves(c.move.k === 't' ? 'trades' : c.move.k === 'x' ? 'retirements' : 'signings', 'pending')} onSelect={setEditing} onAdd={addPlayer} onPhoto={() => go('photo')}
            file={follows ? rosters : null} real={realTeams} reality={reality} onOpenGaps={() => setGapsOpen(true)} wide={wide} />}
          {tab === 'trades' && (first ? <Trades key={request.n} initialView={request.view} initialSearch={request.search} franchise={franchise} onChange={onChange} onSelect={setEditing} onAdd={addPlayer} />
            : <SeasonTrades key={request.n} open={request.view === 'trade' ? 'trade' : undefined} franchise={franchise} onChange={onChange} onSelect={setEditing} onAdd={addPlayer} />)}
          {tab === 'signings' && (first ? <Signings key={request.n} initialView={request.view} initialSearch={request.search} franchise={franchise} onChange={onChange} />
            : <SeasonSignings franchise={franchise} onOpenFree={() => go('freeAgents')} />)}
          {tab === 'retirements' && (first ? <Retirements key={request.n} initialView={request.view} initialSearch={request.search} franchise={franchise} onChange={onChange} /> : <SeasonRetirements franchise={franchise} />)}
          {tab === 'freeAgents' && <FreeAgents franchise={franchise} onChange={onChange} onSelect={setEditing} onAdd={addPlayer} />}
          {tab === 'draft' && (first ? <Draft franchise={franchise} onChange={onChange} /> : <SeasonDraft franchise={franchise} onSelect={setEditing} />)}
          {tab === 'photo' && <PhotoImport franchise={franchise} onChange={onChange} onDone={() => go('roster')} />}
          {tab === 'data' && (
            <>
              <RealRosters franchise={franchise} onChange={onChange} />
              <LogoImporter myAbbr={me?.abbr} />
              <ImportExport franchise={franchise} onChange={onChange} />
            </>
          )}
          {tab === 'setup' && <GameSetup />}
          {tab === 'log' && <MoveLog franchise={franchise} onChange={onChange} onOpenMoves={() => go('trades')} />}
          {tab === 'league' && wide && <Standings key="mine" world="mine" onWorld={() => go('standings')} franchise={franchise} onChange={onChange} landed={landed} shown={shown} />}
          {tab === 'standings' && first && <Standings key="real" world="real" onWorld={() => go('league')} franchise={franchise} onChange={onChange} />}
          {tab === 'gameday' && <GameDayPage key={focusGame} focus={focusGame} franchise={franchise} onChange={onChange} onBack={() => go('agenda')} showBack={!wide} onOpenBracket={openBracket} />}
        </main>
        {/* PC and landscape tablet: the whole agenda, fixed beside every section; its left edge can be dragged */}
        {wide && (
          <aside className="agendacol" aria-label={t('Agenda de la temporada')}>
            <AgendaResizer />
            <div className="agendascroll"><div className="agenda hw">{agendaEl}</div></div>
          </aside>
        )}
      </div>
      {!wide && (
        <>
          {tab !== 'agenda' && tab !== 'gameday' && tab !== 'standings' && <NextUp franchise={franchise} onChange={onChange} due={pending.all} index={index} onOpen={() => go('agenda')} />}
          <nav className="bottomnav" aria-label={t('Secciones')}>
            {BOTTOM.slice(0, 3).map(navBtn)}
            <button className={`navcenter ${tab === 'agenda' || tab === 'gameday' ? 'on' : ''}`} onClick={() => (tab === 'agenda' && home === 'date' ? openCalendar() : go('agenda'))} aria-current={tab === 'agenda' ? 'page' : undefined} ><span className="sr-only">{t('Agenda y calendario')}</span>
              <span className="navcircle" aria-hidden><CalendarDays size={24} strokeWidth={2} /></span>
              <Badge badge={badges.agenda} />
            </button>
            {BOTTOM.slice(3).map(navBtn)}
          </nav>
        </>
      )}
      {gapsOpen && reality && <RealityGapsSheet r={reality} franchise={franchise} onChange={onChange} onOpenMoves={(s, player) => openMoves(s, 'pending', player)} onClose={() => setGapsOpen(false)} />}
      {calDay && calendar && me && <SeasonCalendar franchise={franchise} schedule={calendar} start={calDay} onShow={showDay} onChange={onChange} onClose={() => setCalDay(null)} />}
      <Notices franchise={franchise} onChange={onChange} />
      {editing && (
        <PlayerForm
          player={editing === 'new' ? null : editing}
          defaultTeam={newTeam}
          teams={rivalTeams(franchise)}
          onSave={savePlayer}
          onDelete={editing === 'new' ? undefined : () => deletePlayer(editing.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** What a wide screen opens on: the results of your league, beside the agenda. */
const LANDING = { tab: 'league' as Tab, landed: true };

/** Same sections, names and order as the basketball app. */
const SECTIONS: (Section & { icon?: LucideIcon })[] = [
  { id: 'trades', label: () => tx('Traspasos', 'Trades'), short: () => tx('Traspasos', 'Trades'), icon: ArrowLeftRight },
  { id: 'signings', label: () => t('Fichajes'), short: () => t('Fichajes'), icon: PenLine },
  { id: 'retirements', label: () => t('Retiradas'), short: () => tx('Retiradas', 'Retire'), icon: UserMinus },
  { id: 'roster', label: () => t('Plantillas'), short: () => t('Plantillas'), icon: Users },
  { id: 'freeAgents', label: () => t('Agentes libres'), short: () => t('Libres'), icon: UserPlus },
  { id: 'draft', label: () => t('Draft'), short: () => t('Draft'), icon: GraduationCap },
  { id: 'league', label: () => t('Tu liga'), short: () => t('Liga') },
  { id: 'standings', label: () => t('Liga real'), short: () => t('Real') },
];
/** The bottom bar has the agenda in the middle; your league is one of its options and the real one is behind the cup of the header. */
const BOTTOM = SECTIONS.filter((x) => x.icon);

function NavBtn({ icon: Icon, label, on, onClick, badge }: { icon: LucideIcon; label: string; on: boolean; onClick: () => void; badge?: NavBadge }) {
  return (
    <button className={on ? 'on' : ''} onClick={onClick} aria-current={on ? 'page' : undefined}>
      <Icon size={20} strokeWidth={on ? 2.25 : 1.75} aria-hidden /><small>{label}</small><Badge badge={badge} />
    </button>
  );
}
