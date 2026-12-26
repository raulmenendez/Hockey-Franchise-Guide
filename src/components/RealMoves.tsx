import { ArrowRight, Check, ChevronUp, GraduationCap, MoreHorizontal, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { myTeam, nickname, teamByAbbr, teamsOf } from '../league';
import {
  abbrOf, doMove, headliner, indexMoves, isKeyMove, loadDraft, loadMoves, movedPlayers, moveTitle, signElsewhere, skipMove, teamsIn, undoMove,
  type DraftFile, type Extra, type Move, type MovesFile, type MoveIndex, type MoveStatus, type MovesSection, type Retirement, type Single,
} from '../moves';
import { notify } from '../notices';
import { norm } from '../players';
import { OPENING_DAY, monthName, shortDate } from '../schedule';
import { FREE_AGENT, isRetired, ovrText, type Franchise, type Player } from '../types';
import { getLang, t, tx } from '../i18n';
import { AdvisorTab } from './Market';
import BackToTop from './BackToTop';
import FilterBar, { KeyMoves, Pills, TeamFilter, inTeamFilter, teamFilterName, type Sort } from './FilterBar';
import PageHead from './PageHead';
import SwipeRow from './SwipeRow';
import TeamBadge from './TeamBadge';
import RumorsView from './RumorsView';
import SectionTabs from './SectionTabs';
import { useNewRumors } from '../hooks/useNewRumors';
import { hasLiveRumors, readRumors } from '../rumors';

interface Props { franchise: Franchise; onChange: (f: Franchise) => void }
/** What Traspasos or Fichajes opens on: the whole list, only what is still to be done, or the advisor (and what to show in it). */
export type MovesView = 'done' | 'pending' | 'advisor' | 'trade';
type StatusFilter = 'all' | 'pending' | 'done' | 'skipped';

const PAGE = 40;
const SORT_KEY = 'hfg-moves-sort';
/** «ronda 2 de 2027», money or something else */
const extraText = (x: Extra) => { const m = x.match(/^(\d{4})-(\d)$/); return m ? t('ronda {n} de {y}', { n: m[2], y: m[1] }) : x === 'cash' ? t('dinero') : t('otras compensaciones'); };
const KIND: Record<Single['k'], string> = { s: 'Agente libre', w: 'Waivers', r: 'Rescisión' };
const LEVEL = ['Menor', 'Importante', 'Bombazo'];
/** Options of the level filter, from the biggest to the smallest */
const LEVEL_FILTER: Record<MovesSection, [string, string, string]> = {
  trades: ['Solo bombazos', 'Traspasos importantes', 'Traspasos menores'],
  signings: ['Solo bombazos', 'Fichajes importantes', 'Fichajes menores'],
  retirements: ['Solo estrellas', 'Titulares', 'Resto'],
};
const DONE: Record<MovesSection, string> = { trades: 'Ejecutados', signings: 'Fichados', retirements: 'Retirados' };

type TradesTab = 'done' | 'rumors' | 'advisor';

/** Tabs of Traspasos, shared with the later seasons (which have no rumors). */
export function TradesTabs({ view, setView, done, rumors, fresh = 0 }: { view: TradesTab; setView: (v: TradesTab) => void; done: number; rumors?: number; fresh?: number }) {
  return (
    <SectionTabs active={view}>
      <Pills className="big" label={tx('Traspasos', 'Trades')} value={view} onChange={setView} options={[
        ['done', <>{t('Hechos')}{done > 0 && <small>{done}</small>}</>],
        ...(rumors === undefined ? [] : [['rumors', <>{t('Rumores')}{view !== 'rumors' && fresh > 0 ? <small className="new"><span aria-hidden>{fresh}</span><span className="sr-only"> {fresh === 1 ? t('1 nuevo') : t('{n} nuevos', { n: fresh })}</span></small> : rumors > 0 && <small>{rumors}</small>}</>] as [TradesTab, ReactNode]]),
        ['advisor', t('Asesor')],
      ]} />
    </SectionTabs>
  );
}

/** Traspasos: the real ones to copy in the save, the rumors of the real league and the advisor for your own. */
export function Trades({ franchise, onChange, onSelect, onAdd, initialView = 'done', initialSearch = '' }: Props & { onSelect: (p: Player) => void; onAdd: (team: string) => void; initialView?: MovesView; initialSearch?: string }) {
  // Rumors only exist for the season being played now.
  const hasRumors = hasLiveRumors(franchise);
  const [view, setView] = useState<TradesTab>(initialView === 'advisor' || initialView === 'trade' ? 'advisor' : 'done');
  const [team, setTeam] = useState('');
  const [search, setSearch] = useState(initialSearch); // player of a rumor that came true, or who is missing from his real team
  const newRumors = useNewRumors(hasRumors);
  const file = useFile<MovesFile>(loadMoves);
  const [depth, setDepth] = useState(showAll);
  // As many as the list shows: without the depth ones, unless you ask for them.
  const done = useMemo(() => {
    const trades = (file?.moves ?? []).filter((m) => m.k === 't');
    if (depth || !file) return trades.length;
    const index = indexMoves(franchise, file.moves);
    const me = myTeam(franchise)?.abbr;
    return trades.filter((m) => isKeyMove(m, index, me)).length;
  }, [file, franchise, depth]);
  return (
    <>
      <PageHead title={tx('Traspasos', 'Trades')} team={view === 'advisor' ? undefined : teamFilterName(franchise, team)} brief
        text={view === 'advisor' ? t('Qué reforzar en tu equipo, a quién fichar y qué ofrecer a cambio.') : t('Los traspasos reales de la temporada 2026-27, con su fecha. Márcalos como hechos para mover a los jugadores en tu liga, u omite los que no quieras copiar.')} />
      <TradesTabs view={view} setView={(v) => { setView(v); if (v === 'done') setSearch(''); }} done={done} rumors={hasRumors ? readRumors()?.items.length ?? 0 : undefined} fresh={newRumors} />
      {view === 'advisor' && <AdvisorTab franchise={franchise} onChange={onChange} onSelect={onSelect} onAdd={onAdd} open={initialView === 'trade' ? initialView : undefined} />}
      {view === 'rumors' && <RumorsView franchise={franchise} moves={file?.moves ?? NO_MOVES} onOpenTrade={(player) => { setSearch(player); setTeam(''); setView('done'); }} />}
      {view === 'done' && <MoveList key={search} view="trades" franchise={franchise} onChange={onChange} team={team} setTeam={setTeam} search={search} pendingOnly={initialView === 'pending'} onDepth={setDepth} />}
    </>
  );
}

/** Fichajes: real signings, waivers and releases, to copy them in the save. */
export function Signings({ franchise, onChange, initialView = 'done', initialSearch = '' }: Props & { initialView?: MovesView; initialSearch?: string }) {
  const [team, setTeam] = useState('');
  return (
    <>
      <PageHead title={t('Fichajes de agentes libres')} team={teamFilterName(franchise, team)} brief
        text={t('Jugadores que cambiaron de equipo sin traspaso: agencia libre, waivers y rescisiones. Márcalos como fichados para moverlos en tu liga, o ficha tú a quien quieras desde Agentes libres.')} />
      <MoveList view="signings" franchise={franchise} onChange={onChange} team={team} setTeam={setTeam} search={initialSearch} pendingOnly={initialView === 'pending'} />
    </>
  );
}

/** Retiradas: the real ones of the season and its winter. A retired player leaves his team, or the free agents. */
export function Retirements({ franchise, onChange, initialView = 'done', initialSearch = '' }: Props & { initialView?: MovesView; initialSearch?: string }) {
  const [team, setTeam] = useState('');
  return (
    <>
      <PageHead title={t('Retiradas')} team={teamFilterName(franchise, team)}
        text={t('Retiradas reales de esta temporada. Márcalas para seguir la historia u omítelas para que el jugador siga en activo en tu liga. También puedes retirar a cualquier jugador a mano desde Plantillas: ábrelo y elige «Retirado» en su equipo.')} />
      <MoveList view="retirements" franchise={franchise} onChange={onChange} team={team} setTeam={setTeam} search={initialSearch} pendingOnly={initialView === 'pending'} />
    </>
  );
}

const NO_MOVES: Move[] = [];

function useFile<T>(load: () => Promise<T | null>): T | null | undefined {
  const [file, setFile] = useState<T | null | undefined>(undefined);
  useEffect(() => { let on = true; load().then((x) => on && setFile(x)); return () => { on = false; }; }, [load]);
  return file;
}

const readSort = (): Sort => { try { return localStorage.getItem(SORT_KEY) === 'newest' ? 'newest' : 'oldest'; } catch { return 'oldest'; } };
/** The kind of filter remembered between lists: whoever asks for the depth moves wants them everywhere. */
let showAll = false;

function MoveList({ view, franchise, onChange, team, setTeam, search, pendingOnly, onDepth }: Props & { view: MovesSection; team: string; setTeam: (v: string) => void; search: string; pendingOnly: boolean; onDepth?: (v: boolean) => void }) {
  const file = useFile<MovesFile>(loadMoves);
  const day = franchise.currentDate ?? OPENING_DAY;
  const list = useMemo(() => (file?.moves ?? []).filter((m) => (view === 'trades' ? m.k === 't' : view === 'retirements' ? m.k === 'x' : m.k !== 't' && m.k !== 'x')), [file, view]);
  const months = useMemo(() => [...new Set(list.map((m) => m.d.slice(0, 7)))], [list]);
  const [when, setWhen] = useState(pendingOnly ? 'due' : ''); // '' the whole season, 'due' up to the day of your save, or a month
  const [status, setStatus] = useState<StatusFilter>(pendingOnly ? 'pending' : 'all');
  const [level, setLevel] = useState('');
  const [sort, setSort] = useState(readSort);
  const [depth, setDepthState] = useState(showAll);
  const [query, setQuery] = useState(search);
  const [shown, setShown] = useState(PAGE);
  const index = useMemo(() => indexMoves(franchise, file?.moves ?? []), [franchise, file]);
  useEffect(() => setShown(PAGE), [when, status, level, sort, depth, query, team]);

  if (file === undefined) return <p className="muted">{t('Cargando movimientos…')}</p>;
  if (!file) return <p className="muted">{t('No he podido cargar los movimientos reales. Comprueba la conexión y vuelve a abrir esta sección.')}</p>;

  const setDepth = (v: boolean) => { showAll = v; setDepthState(v); onDepth?.(v); };
  const q = norm(query);
  const me = myTeam(franchise)?.abbr;
  const found = (m: Move) => movedPlayers(m).some(([n]) => norm(n).includes(q)) || teamsIn(m).some((a) => norm(`${a} ${teamByAbbr(franchise, a)?.name ?? ''}`).includes(q));
  const matches = list.filter((m) => {
    if (q && !found(m)) return false;
    if (when === 'due' ? m.d > day : when && m.d.slice(0, 7) !== when) return false;
    if (!inTeamFilter(franchise, team, teamsIn(m))) return false;
    if (level && String(index.level(m)) !== level) return false;
    const s = index.status(m);
    // What the starting roster already had counts as done.
    return status === 'all' || (status === 'done' ? s === 'done' || s === 'included' : s === status);
  });
  // Depth moves stay hidden unless you ask for them, look for somebody, or they are your team's.
  const visible = q || depth || level === '0' ? matches : matches.filter((m) => isKeyMove(m, index, me));
  const hidden = matches.length - visible.length;
  const sorted = sort === 'newest' ? [...visible].reverse() : visible;
  const decide = (m: Move, next: Franchise, text: string) => {
    onChange(next);
    notify({ text, detail: moveTitle(franchise, m, index), undo: (f) => undoMove(f, m.id, m) });
  };
  const whenLabel = (x: string) => (x === '' ? t('Toda la temporada') : x === 'due' ? t('Hasta hoy') : `${monthName(Number(x.slice(5, 7)))}${x.startsWith('2026') ? '' : ` ${x.slice(0, 4)}`}`);
  const statusLabel: Record<StatusFilter, string> = { all: t('Todos'), pending: t('Pendientes'), done: t(DONE[view]), skipped: t('Omitidos') };
  const levels: [string, string][] = LEVEL_FILTER[view].map((x, i) => [String(2 - i), t(x)]);
  const n = visible.length;
  return (
    <>
      <FilterBar query={query} onQuery={setQuery}
        placeholder={view === 'trades' ? t('Buscar jugador, equipo o traspaso…') : t('Buscar jugador o equipo…')}
        team={<TeamFilter franchise={franchise} value={team} onChange={setTeam} />}
        chips={[
          ...(when ? [{ label: whenLabel(when), onRemove: () => setWhen('') }] : []),
          ...(status !== 'all' ? [{ label: statusLabel[status], onRemove: () => setStatus('all') }] : []),
          ...(level ? [{ label: levels.find(([id]) => id === level)![1], onRemove: () => setLevel('') }] : []),
        ]}
        count={view === 'trades' ? (n === 1 ? t('1 traspaso') : t('{n} traspasos', { n })) : view === 'signings' ? (n === 1 ? t('1 fichaje') : t('{n} fichajes', { n })) : n === 1 ? t('1 retirada') : t('{n} retiradas', { n })}
        sort={sort} onSort={(s) => { setSort(s); try { localStorage.setItem(SORT_KEY, s); } catch { /* ignore */ } }}>
        <select value={when} onChange={(e) => setWhen(e.target.value)} aria-label={t('Fecha')}>
          {['', 'due', ...months].map((x) => <option key={x} value={x}>{whenLabel(x)}</option>)}
        </select>
        <Pills label={t('Estado')} value={status} onChange={setStatus} options={(['all', 'pending', 'done', 'skipped'] as const).map((x) => [x, statusLabel[x]])} />
        <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t('Nivel')}>
          <option value="">{t('Todos los niveles')}</option>
          {levels.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </FilterBar>
      {!q && level !== '0' && index.rated && <KeyMoves all={depth} hidden={hidden} onToggle={() => setDepth(!depth)} />}
      {n === 0 && (
        <div className="card nomatch">
          <b>{view === 'trades' ? t('No hay traspasos que coincidan') : view === 'signings' ? t('No hay fichajes que coincidan') : t('No hay retiradas que coincidan')}</b>
          <p className="muted">{t('Prueba a borrar la búsqueda o a quitar el filtro de estado.')}</p>
        </div>
      )}
      <ul className="moves">
        {sorted.slice(0, shown).map((m) => {
          const s = index.status(m);
          const done = () => decide(m, doMove(franchise, m, index), t('Hecho'));
          const skip = () => decide(m, skipMove(franchise, m.id), t('Omitido'));
          return (
            <SwipeRow key={m.id} onDone={done} onSkip={skip} doneLabel={t('Hecho')} skipLabel={t('Omitir')} disabled={s !== 'pending' && s !== 'absent'}>
              <MoveCard move={m} franchise={franchise} index={index} status={s} later={m.d > day} onDone={done} onSkip={skip}
                onElsewhere={(abbr) => decide(m, signElsewhere(franchise, m as Single, abbr, index), t('Hecho'))}
                onUndo={() => onChange(undoMove(franchise, m.id, m))} />
            </SwipeRow>
          );
        })}
      </ul>
      {n > shown && <button className="more" onClick={() => setShown(shown + PAGE)}>{t('Ver más')}</button>}
      <p className="muted small">
        {t('Fuente: Wikipedia, datos del {d}.', { d: shortDate(file.built) })}
      </p>
      <BackToTop />
    </>
  );
}

const month = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'es' ? 'es-ES' : 'en-US', { month: 'short' }).replace('.', '');

function MoveCard({ move: m, franchise, index, status, later, onDone, onSkip, onUndo, onElsewhere }: {
  move: Move; franchise: Franchise; index: MoveIndex; status: MoveStatus; later: boolean; onDone: () => void; onSkip: () => void; onUndo: () => void; onElsewhere: (abbr: string) => void;
}) {
  const [more, setMore] = useState(false);
  const level = index.level(m);
  const best = headliner(m, index);
  const [star, starPos, starTo] = best[0] ? best : movedPlayers(m)[0] ?? best;
  // Edge in the colour of the team that gets the best player.
  const edge = teamByAbbr(franchise, m.k === 'r' ? m.from! : m.k === 'x' ? m.from ?? '' : starTo)?.color;
  const team = teamByAbbr(franchise, starTo);
  const facts = (name: string, pos: string) => { const p = index.player(name); return `${pos}${p?.overall ? ` · ${ovrText(p)}` : ''}`; };
  const mark = franchise.moves?.[m.id];
  const open = status === 'pending' || status === 'absent';
  return (
    <article className={`move ${status}`} style={{ borderLeftColor: edge }}>
      <div className="mvdate"><b>{Number(m.d.slice(8))}</b><small>{month(m.d)}</small><i>{m.d.slice(0, 4)}</i></div>
      <div className="mvbody">
        <div className="mvtags">
          {index.rated && <span className={`mvtag l${level}`}>{t(LEVEL[level])}</span>}
          {m.k !== 't' && m.k !== 'x' && <span className="muted">{t(KIND[m.k])}</span>}
          {later && open && <span className="muted">{t('Aún no toca')}</span>}
          {(status === 'done' || status === 'included') && <span className="mvstate ok"><Check size={14} aria-hidden /> {t('Hecho')}</span>}
          {status === 'skipped' && <span className="mvstate">{t('Omitido')}</span>}
        </div>
        {m.k === 't' ? (
          <>
            <h3>{!star ? teamsIn(m).join(' / ') : t('{name} a los {team}', { name: star, team: team ? nickname(team) : starTo })}{star && <small>{facts(star, starPos)}</small>}</h3>
            <ul className="mvlegs">
              {m.legs.map(([abbr, players, extras]) => (
                <li key={abbr}>
                  <i className="rmdot" style={{ background: teamByAbbr(franchise, abbr)?.color }} aria-hidden />
                  <span>
                    <b title={teamByAbbr(franchise, abbr)?.name}>{abbr}</b> {t('recibe')}{' '}
                    {players.map(([n, p]) => <span key={n} className="mvp"><b>{n}</b> <small>{facts(n, p)}</small></span>)}
                    {extras.map((x) => <span key={x} className="mvp">{extraText(x)}</span>)}
                    {!players.length && !extras.length && <span className="mvp">{t('sin detallar')}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h3>{m.n}<small>{facts(m.n, m.p)}</small></h3>
            {m.k === 'x' ? <RetiredPlayer m={m} franchise={franchise} player={index.player(m.n)} /> : (
              <div className="mvroute">
                {m.from ? <Team franchise={franchise} abbr={m.from} /> : <span className="muted"><i>{t('Agente libre')}</i></span>}
                <ArrowRight size={16} aria-hidden />
                {mark?.to ? <Team franchise={franchise} abbr={mark.to} strong /> : m.to ? <Team franchise={franchise} abbr={m.to} strong /> : <span className="muted"><i>{t('Agente libre')}</i></span>}
              </div>
            )}
          </>
        )}
        {more && <MoveMore m={m} franchise={franchise} index={index} onElsewhere={open ? onElsewhere : undefined} />}
        <div className="mvactions">
          {open ? (
            <>
              <button className="mv-done" onClick={onDone}><Check size={16} aria-hidden /> {t('Hecho en mi partida')}</button>
              <button className="mv-ghost" onClick={onSkip}>{t('Omitir')}</button>
            </>
          ) : status === 'included' ? <span className="muted">{t('Ya reflejado en tu plantilla')}</span>
            : <button className="mv-ghost" onClick={onUndo}><RotateCcw size={16} aria-hidden /> {t('Volver a pendiente')}</button>}
          <button className="mv-ghost mv-more" aria-expanded={more} onClick={() => setMore(!more)} aria-label={more ? t('Ocultar detalles') : t('Ver detalles')} title={more ? t('Ocultar detalles') : t('Ver detalles')}>
            {more ? <ChevronUp size={16} aria-hidden /> : <MoreHorizontal size={16} aria-hidden />}
          </button>
        </div>
      </div>
    </article>
  );
}

/** Under ⋯: where its players are in your save, how to copy the move, and whether he signed with somebody else in it. */
function MoveMore({ m, franchise, index, onElsewhere }: { m: Move; franchise: Franchise; index: MoveIndex; onElsewhere?: (abbr: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [alt, setAlt] = useState('');
  const at = abbrOf(franchise);
  const where = (name: string) => {
    const p = index.player(name);
    if (!p) return t('no está en tu partida');
    const a = at(p), tm = teamByAbbr(franchise, a);
    return a === FREE_AGENT ? t('Agente libre') : isRetired(p) ? t('Retirado') : tm ? nickname(tm) : a;
  };
  return (
    <div className="mvmore">
      <h4>{t('En tu partida ahora')}</h4>
      <ul>{movedPlayers(m).map(([n]) => <li key={n}>{n}: <b>{where(n)}</b></li>)}</ul>
      <h4>{t('Cómo copiarlo')}</h4>
      <ol>
        {m.k === 't' ? <li>{t('Para copiar movimientos entre otros equipos tienes que controlarlos en el juego (opción de controlar los 32).')}</li>
          : m.k === 'x' ? <li>{t('Si en tu partida sigue en activo, omítela: el juego decide sus propias retiradas al acabar la temporada.')}</li>
            : <li>{t('Si el jugador aún tiene contrato, primero tiene que dejarlo libre su equipo; después lo ficha el nuevo. Para hacerlo con otros equipos tienes que controlarlos en el juego.')}</li>}
        <li>{t('Pulsa «Hecho en mi partida» y la app lo refleja en las plantillas de tu liga.')}</li>
      </ol>
      {onElsewhere && (m.k === 's' || m.k === 'w') && (editing ? (
        <div className="mv-alt">
          <label htmlFor={`alt-${m.id}`}>{t('Fichó por otro equipo en tu partida:')}</label>
          <select id={`alt-${m.id}`} value={alt} onChange={(e) => setAlt(e.target.value)}>
            <option value="">{t('Elige equipo…')}</option>
            {teamsOf(franchise).filter((x) => x.abbr !== m.to).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.abbr}>{x.name}</option>)}
          </select>
          <button className="primary" disabled={!alt} onClick={() => onElsewhere(alt)}>{t('Aplicar')}</button>
        </div>
      ) : <button className="mv-edit" onClick={() => setEditing(true)}><SlidersHorizontal size={16} aria-hidden /> {t('Editar y aplicar')}</button>)}
    </div>
  );
}

/** Who retires, from which team, and what he leaves behind. */
function RetiredPlayer({ m, franchise, player }: { m: Retirement; franchise: Franchise; player?: Player }) {
  const now = player && !isRetired(player) ? player.team ?? myTeam(franchise)?.name : undefined;
  const elsewhere = now && now !== FREE_AGENT && now !== (m.from && teamByAbbr(franchise, m.from)?.name);
  return (
    <>
      {m.from && <div className="mvroute"><span className="muted">{t('Último equipo')}</span> <Team franchise={franchise} abbr={m.from} strong /></div>}
      {elsewhere && <p className="mvnote">{t('En tu partida está en {team}', { team: now })}</p>}
    </>
  );
}

function Team({ franchise, abbr, strong }: { franchise: Franchise; abbr: string; strong?: boolean }) {
  const tm = teamByAbbr(franchise, abbr);
  return <span className={`mvteam ${strong ? 'strong' : ''}`} title={tm?.name}><TeamBadge team={tm} size="sm" /> {tm ? nickname(tm) : abbr}</span>;
}

/** Draft: the real one of June 2026. */
export function Draft({ franchise, onChange }: Props) {
  const file = useFile<DraftFile>(loadDraft);
  const me = myTeam(franchise)?.abbr ?? '';
  const [team, setTeam] = useState(me);
  const [round, setRound] = useState(1);
  const [query, setQuery] = useState('');
  const rounds = useMemo(() => [...new Set((file?.picks ?? []).map((p) => p[1]))], [file]);
  if (file === undefined) return <p className="muted">{t('Cargando el draft…')}</p>;
  if (!file) return <p className="muted">{t('No he podido cargar el draft. Comprueba la conexión y vuelve a abrir esta sección.')}</p>;
  const q = norm(query);
  // A team shows all its picks; the whole league, one round at a time.
  const picks = file.picks.filter((p) => (q ? norm(p[3]).includes(q) : inTeamFilter(franchise, team, [p[2]]) && (!!team || p[1] === round)));
  return (
    <>
      <PageHead icon={GraduationCap} eyebrow={`${t('Temporada')} 2026 · ${t('Liga real')}`} title={t('Draft de 2026')} team={teamFilterName(franchise, team)}
        text={t('El draft real de junio de 2026. Si un jugador no sale en el draft de tu partida, elige uno de su posición y edad.')} />
      <FilterBar query={query} onQuery={setQuery} placeholder={t('Buscar jugador…')} team={<TeamFilter franchise={franchise} value={team} onChange={setTeam} />} chips={[]}
        count={picks.length === 1 ? t('1 elección') : t('{n} elecciones', { n: picks.length })}>
        <select value={team ? '' : round} onChange={(e) => { setTeam(''); setRound(Number(e.target.value)); }} disabled={!!q} aria-label={t('Ronda')}>
          {team && <option value="">{t('Todas las rondas')}</option>}
          {rounds.map((r) => <option key={r} value={r}>{t('Ronda {n}', { n: r })}</option>)}
        </select>
      </FilterBar>
      <ul className="picks">
        {picks.map(([n, r, abbr, name, pos, club, country]) => {
          const id = `d${n}`, done = !!franchise.moves?.[id];
          return (
            <li key={n} className={done ? 'done' : ''}>
              <span className="pkn"><b>{n}</b><small>R{r}</small></span>
              <TeamBadge team={teamByAbbr(franchise, abbr)} size="sm" />
              <span className="pkwho">
                <span><b>{name}</b> <small>{pos}</small></span>
                <small className="muted">
                  {[club, country].filter(Boolean).join(' · ')}
                </small>
              </span>
              <button className={`pkdone ${done ? 'on' : ''}`} aria-pressed={done} aria-label={t('Marcar a {name} como elegido en tu partida', { name })}
                onClick={() => onChange(done ? undoMove(franchise, id) : { ...franchise, moves: { ...franchise.moves, [id]: { s: 'done' } } })}>
                <Check size={16} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="muted small">{t('Fuente: Wikipedia, datos del {d}.', { d: shortDate(file.built) })}</p>
    </>
  );
}
