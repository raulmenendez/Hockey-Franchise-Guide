import { ArrowLeftRight, PenLine, Search, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FREE_AGENT, POSITIONS, STRATEGIES, isFreeAgent, isMine, isRetired, levelLabel, teamLabel, type Franchise, type Player, type Position, ovrText } from '../types';
import { evaluateTrade, playerValue, rankCandidates, type Fit } from '../market';
import { depthChart, teamSummary } from '../analysis';
import { newId } from '../storage';
import { logChange } from '../log';
import { notify } from '../notices';
import TradeFromPhoto, { type PhotoOffer } from './TradeFromPhoto';
import TeamSelect from './TeamSelect';
import { myTeam, nickname, rivalTeams, type LeagueTeam } from '../league';
import { t } from '../i18n';
import Advisor, { Fold } from './Advisor';
import FilterBar, { Pills } from './FilterBar';
import Overlay, { CloseButton } from './Overlay';
import PageHead from './PageHead';
import { RosterBox, RosterChips, RosterHero, RosterMore, RosterRow, actStyle, longestWord } from './RosterArt';
import { useTableTeam } from '../tableTeam';
import { norm } from '../players';
import { knowsContract } from '../season';
import { seasonName } from '../schedule';

/** A free agent joins your team, or the one given. */
function signPlayer(franchise: Franchise, onChange: (f: Franchise) => void, p: Player, team?: string) {
  const years = Math.max(1, p.contract.yearsLeft);
  onChange(logChange(franchise, { ...franchise, players: franchise.players.map((x) => (x.id === p.id ? { ...x, team, level: 'NHL', contract: { ...x.contract, yearsLeft: years, status: 'Firmado' } } : x)) }, 'sign'));
  notify(team ? t('Fichado: {name} llega a {team}.', { name: p.name, team }) : t('Fichado: {name} llega a tu equipo.', { name: p.name }));
}

interface Props { franchise: Franchise; onChange: (f: Franchise) => void; onSelect: (p: Player) => void; onAdd: (team: string) => void }

/** Agentes libres: ranked by how much they help your team, following your strategy. Any team can sign them. */
export function FreeAgents({ franchise, onChange, onSelect, onAdd }: Props) {
  const [pos, setPos] = useState('');
  const [query, setQuery] = useState('');
  const fas = useMemo(() => rankCandidates(franchise, franchise.players.filter(isFreeAgent)), [franchise]);
  const q = norm(query);
  const shown = atPosition(fas, pos).filter((f) => !q || norm(f.player.name).includes(q));
  return (
    <>
      <PageHead icon={UserPlus} eyebrow={`${t('Temporada')} ${seasonName(franchise.season)} · ${t('Tu liga')}`} title={t('Bolsa de agentes libres')} brief
        text={t('Jugadores sin equipo en tu liga: despedidos y agentes libres que aún no han firmado. Primero, los que más ayudan a tu equipo. Fíchalos con cualquier equipo.')} />
      <StrategyBar franchise={franchise} onChange={onChange} />
      <FilterBar query={query} onQuery={setQuery} placeholder={t('Buscar jugador…')} team={null} chips={[]}
        count={shown.length === 1 ? t('1 agente libre') : t('{n} agentes libres', { n: shown.length })}>
        <button onClick={() => onAdd(FREE_AGENT)}>+ {t('Añadir agente libre')}</button>
      </FilterBar>
      {fas.length > 0 && <RosterChips value={pos} onPick={setPos} items={[{ id: '', label: t('Todos'), n: fas.length }, ...POSITIONS.map((p) => ({ id: p, label: p, n: atPosition(fas, p).length }))]} />}
      <FitList key={`${pos}|${q}`} hero franchise={franchise} fits={shown} empty={fas.length ? t('Ningún agente libre con estos filtros.') : t('Añade los agentes libres que veas en el juego (a mano, por CSV o con una foto) y te digo cuáles encajan mejor.')}
        action={(f) => <SignRow franchise={franchise} player={f.player} onSign={(team) => signPlayer(franchise, onChange, f.player, team)} />} onSelect={onSelect} />
    </>
  );
}

/** Sign him for your team with one tap, or for the one you choose. */
function SignRow({ franchise, player, onSign }: { franchise: Franchise; player: Player; onSign: (team?: string) => void }) {
  const [other, setOther] = useState('');
  const me = myTeam(franchise);
  const team = other ? rivalTeams(franchise).find((x) => x.name === other) : me;
  return (
    <div className="rt-sign" style={actStyle(team?.color)}>
      <button type="button" onClick={() => onSign(other || undefined)}><PenLine size={15} aria-hidden />{team ? t('Fichar para los {team}', { team: nickname(team) }) : t('Fichar')}</button>
      <select value={other} onChange={(e) => setOther(e.target.value)} aria-label={t('Equipo que ficha a {name}', { name: player.name })}>
        <option value="">{t('Otro equipo…')}</option>
        {rivalTeams(franchise).map((x) => x.name).sort().map((x) => <option key={x}>{x}</option>)}
      </select>
    </div>
  );
}

/** Traspasos → Asesor: what to improve and whom to sell, and under it the players of other teams and a trade of your own. */
export function AdvisorTab({ franchise, onChange, onSelect, onAdd, open }: Props & { open?: 'trade' }) {
  const [pos, setPos] = useState('');
  const [query, setQuery] = useState('');
  const targets = useMemo(() => rankCandidates(franchise, franchise.players.filter((p) => !isMine(p) && !isFreeAgent(p) && !isRetired(p))), [franchise]);
  // The trade being prepared stays here, so closing it to look at something does not lose it.
  const [give, setGive] = useState<string[]>([]);
  const [get, setGet] = useState<Player[]>([]);
  const [partner, setPartner] = useState('');
  const [trading, setTrading] = useState(open === 'trade');
  const prepare = (a: Player[], b: Player[], team?: LeagueTeam) => { setGive(a.map((p) => p.id)); setGet(b); setPartner(team?.name ?? ''); setTrading(true); };
  const ask = (p: Player) => prepare([], [p], rivalTeams(franchise).find((x) => x.name === p.team));
  const sign = (p: Player) => signPlayer(franchise, onChange, p);
  const q = norm(query);
  const shown = atPosition(targets, pos).filter((f) => !q || norm(f.player.name).includes(q));
  return (
    <>
      <StrategyBar franchise={franchise} onChange={onChange} />
      <Advisor franchise={franchise} onChange={onChange} onSelect={onSelect} onSign={sign} onTrade={prepare}>
        <Fold icon={Search} title={t('Buscar en otros equipos')}>
          <FilterBar query={query} onQuery={setQuery} placeholder={t('Buscar jugador…')} team={null} chips={pos ? [{ label: pos, onRemove: () => setPos('') }] : []}
            count={shown.length === 1 ? t('1 jugador') : t('{n} jugadores', { n: shown.length })}>
            <PosSelect value={pos} onChange={setPos} />
            <button onClick={() => onAdd(rivalTeams(franchise)[0]?.name ?? 'Otro equipo')}>+ {t('Añadir jugador de otro equipo')}</button>
          </FilterBar>
          <FitList key={`${pos}|${q}`} franchise={franchise} fits={shown} empty={t('Añade jugadores de otros equipos que te interesen y te los ordeno por encaje y por lo que costarían.')}
            action={(f) => <div className="rt-sign"><button type="button" onClick={() => ask(f.player)}>{t('Preparar este traspaso')}</button></div>} onSelect={onSelect} />
        </Fold>
        <button className="fold foldbtn" onClick={() => setTrading(true)}><ArrowLeftRight size={16} aria-hidden /><span>{t('Evaluar un traspaso tuyo')}</span>{give.length + get.length > 0 && <em>{t('a medias')}</em>}</button>
      </Advisor>
      {trading && (
        <Overlay className="sheet trademodal" label={t('Preparar traspaso')} onClose={() => setTrading(false)}>
          <div className="mn-head"><h2>{t('Preparar traspaso')}</h2><CloseButton onClick={() => setTrading(false)} /></div>
          <TradeBuilder franchise={franchise} onChange={onChange} give={give} setGive={setGive} get={get} setGet={setGet} partner={partner} setPartner={setPartner} onDone={() => setTrading(false)} />
        </Overlay>
      )}
    </>
  );
}

const atPosition = (l: Fit[], pos: string) => (pos ? l.filter((x) => x.player.primaryPosition === pos || x.position === pos) : l);

function PosSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('Todas las posiciones')}>
      <option value="">{t('Todas las posiciones')}</option>
      {POSITIONS.map((p) => <option key={p}>{p}</option>)}
    </select>
  );
}

/** How the advice weighs now against the future, for free agents and trades alike, and what your team pays. */
function StrategyBar({ franchise, onChange }: { franchise: Franchise; onChange: (f: Franchise) => void }) {
  const strategy = franchise.strategy ?? 'balanced';
  const sum = teamSummary(franchise.players.filter(isMine));
  return (
    <div className="strategy">
      <Pills big label={t('Estrategia')} value={strategy} onChange={(s) => onChange({ ...franchise, strategy: s })} options={STRATEGIES.map((s) => [s.id, t(s.label)])} />
      <p className="muted">{[
        myTeam(franchise)?.name ?? franchise.team,
        sum.contracts && `${t('salarios')} ${sum.payroll.toFixed(0)} M$`,
        franchise.budget && `${t('presupuesto')} ${franchise.budget} M$`,
        t(STRATEGIES.find((s) => s.id === strategy)!.hint),
      ].filter(Boolean).join(' · ')}</p>
    </div>
  );
}

const PAGE = 30;
/** Players ranked by how much they help you: the first one in large (`hero`) and a row that unfolds for each of the others. */
function FitList({ franchise, fits, empty, action, onSelect, hero }: { franchise: Franchise; fits: Fit[]; empty: string; action: (f: Fit) => JSX.Element; onSelect: (p: Player) => void; hero?: boolean }) {
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState('');
  const art = useTableTeam(franchise);
  if (!fits.length) return <p className="muted">{empty}</p>;
  const abbrs = new Map(rivalTeams(franchise).map((x) => [x.name, x.abbr]));
  // A free agent is nobody's: no team colours, and his position in place of a logo.
  const slab = (p: Player) => {
    const abbr = p.team && abbrs.get(p.team);
    return { ...(abbr ? art(abbr) : { id: p.id, abbr: p.primaryPosition, color: '#3f4654', color2: '#8a93a5' }), name: p.name };
  };
  const facts = (p: Player) => [[p.primaryPosition, ...p.secondaryPositions].join('/'), t('{n} años', { n: p.age }), p.potential && `Pot ${p.potential}`].filter(Boolean).join(' · ');
  const body = (f: Fit) => (
    <>
      <p className="rt-tip">{[
        knowsContract(f.player) ? `${f.cost.toFixed(1)} ${t('M$/año')}${f.player.contract.yearsLeft ? ` · ${t('{n} años', { n: f.player.contract.yearsLeft })}` : ''}` : t('Contrato sin apuntar'), `${t('valor')} ${f.value.toFixed(0)}`,
      ].join(' · ')}</p>
      <ul className="rt-hints">{f.reasons.map((r, j) => <li key={r} className={f.tones[j] === 'pro' ? 'good' : f.tones[j] === 'con' ? 'bad' : ''}>{r}</li>)}</ul>
      {action(f)}
      <RosterMore label={t('Ver su ficha')} onClick={() => onSelect(f.player)} />
    </>
  );
  const best = hero ? fits[0] : undefined;
  const rest = fits.slice(best ? 1 : 0, shown);
  return (
    <div className="rt-stack tight">
      {best && (
        <RosterHero key={best.player.id} team={slab(best.player)} big={ovrText(best.player)} kicker={`${t('El que más te ayuda')} · ${best.player.primaryPosition}`} name={best.player.name} longest={longestWord(best.player.name)} line={facts(best.player)}>{body(best)}</RosterHero>
      )}
      {rest.length > 0 && (
        <RosterBox>
          {rest.map((f) => (
            <RosterRow key={f.player.id} team={slab(f.player)} line={facts(f.player)} openLine={f.player.team && !isFreeAgent(f.player) ? `${facts(f.player)} · ${teamLabel(f.player)}` : facts(f.player)} value={ovrText(f.player)}
              gain={f.gain > 0 ? `+${f.gain.toFixed(0)}` : undefined} gainTitle={t('Lo que gana tu equipo en esa posición')}
              open={open === f.player.id} onToggle={() => setOpen(open === f.player.id ? '' : f.player.id)}>{body(f)}</RosterRow>
          ))}
        </RosterBox>
      )}
      {fits.length > shown && <button className="more" onClick={() => setShown(shown + PAGE)}>{t('Ver más')}</button>}
    </div>
  );
}

interface TBProps { franchise: Franchise; onChange: (f: Franchise) => void; give: string[]; setGive: (g: string[]) => void; get: Player[]; setGet: (g: Player[]) => void; /** Name of the other team, '' for any */ partner: string; setPartner: (v: string) => void; onDone: () => void }

function TradeBuilder({ franchise, onChange, give, setGive, get, setGet, partner, setPartner, onDone }: TBProps) {
  const mine = franchise.players.filter(isMine).sort((a, b) => b.overall - a.overall);
  const others = franchise.players.filter((p) => !isMine(p) && !isRetired(p) && (!partner || p.team === partner) && !get.some((g) => g.id === p.id)).sort((a, b) => b.overall - a.overall);
  const givePlayers = mine.filter((p) => give.includes(p.id));
  const result = givePlayers.length || get.length ? evaluateTrade(franchise, givePlayers, get) : null;
  const [quick, setQuick] = useState({ name: '', pos: 'C' as Position, ovr: '', age: '', salary: '', years: '', pot: '', team: '' });

  const addQuick = () => {
    if (!quick.name) return;
    setGet([...get, {
      id: newId(), name: quick.name, primaryPosition: quick.pos, secondaryPositions: [], age: Number(quick.age) || 27, overall: Number(quick.ovr) || 78,
      potential: quick.pot || undefined, shoots: 'L', level: 'NHL', ratings: {}, team: quick.team || partner || t('Otro equipo'),
      contract: { salary: Number(quick.salary) || 0, yearsLeft: Number(quick.years) || 1, status: 'Firmado' },
    }]);
    setQuick({ ...quick, name: '', ovr: '', age: '', salary: '', years: '', pot: '' });
  };

  /** The offer of a photo joins the trade, and the save keeps the contracts and the teams that it shows. */
  const readOffer = (o: PhotoOffer) => {
    const seen = new Map(o.players.map((p) => [p.id, p]));
    const known = new Set(franchise.players.map((p) => p.id));
    if (seen.size) onChange({ ...franchise, players: [...franchise.players.map((p) => seen.get(p.id) ?? p), ...o.players.filter((p) => !known.has(p.id))] });
    if (o.partner) setPartner(o.partner);
    const ids = new Set([...o.give, ...o.get.map((p) => p.id)]);
    setGive([...give.filter((id) => !ids.has(id)), ...o.give]);
    setGet([...get.filter((p) => !ids.has(p.id) && (!o.partner || p.team === o.partner)), ...o.get]);
  };

  // When you give less value than you get, suggest bench or farm-team pieces that would balance it
  const balancers = useMemo(() => {
    if (!result || result.valueGet - result.valueGive < 5) return [];
    const starters = new Set(depthChart(franchise.players).flatMap((d) => d.starters.map((s) => s.id)));
    const gap = result.valueGet - result.valueGive;
    return mine.filter((p) => !give.includes(p.id) && !starters.has(p.id))
      .map((p) => ({ p, v: playerValue(p, franchise.strategy) }))
      .filter((x) => x.v > 2)
      .sort((a, b) => Math.abs(a.v - gap) - Math.abs(b.v - gap))
      .slice(0, 3);
  }, [result, franchise, give, mine]);

  const accept = () => {
    if (!result) return;
    const otherTeam = get.find((p) => p.team && p.team !== FREE_AGENT)?.team ?? (partner || t('Otro equipo'));
    const getIds = new Set(get.map((p) => p.id));
    // Players typed in for this trade join their team first, so the log knows where they came from.
    const before = { ...franchise, players: franchise.players.concat(get.filter((p) => !franchise.players.some((x) => x.id === p.id))) };
    const players = before.players
      .map((p) => (give.includes(p.id) ? { ...p, team: otherTeam } : getIds.has(p.id) ? { ...p, team: undefined } : p));
    onChange(logChange(before, { ...before, players }, 'trade'));
    setGive([]); setGet([]);
    notify(t('Traspaso hecho: llegan {a} y se van {b}.', { a: get.map((p) => p.name).join(', ') || t('nadie'), b: givePlayers.map((p) => p.name).join(', ') || t('nadie') }));
    onDone();
  };

  return (
    <>
      <label className="tr-with">{t('Traspaso con')}
        <select value={partner} onChange={(e) => { setPartner(e.target.value); setGet(get.filter((p) => !e.target.value || p.team === e.target.value)); }}>
          <option value="">{t('Cualquier equipo')}</option>
          {rivalTeams(franchise).map((x) => x.name).sort().map((x) => <option key={x}>{x}</option>)}
        </select>
      </label>
      <TradeFromPhoto franchise={franchise} onRead={readOffer} />
      <div className="tradecols">
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t('Das')}</h2>
          <select value="" onChange={(e) => e.target.value && setGive([...give, e.target.value])}>
            <option value="">+ {t('Añadir jugador tuyo…')}</option>
            {mine.filter((p) => !give.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{ovrText(p)} · {p.name} · {p.primaryPosition}{p.level !== 'NHL' ? ` · ${levelLabel(p.level)}` : ''}</option>)}
          </select>
          <PlayerChips players={givePlayers} strategy={franchise.strategy} onRemove={(id) => setGive(give.filter((x) => x !== id))} />
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t('Recibes')}</h2>
          <select value="" onChange={(e) => { const p = others.find((x) => x.id === e.target.value); if (p) setGet([...get, p]); }}>
            <option value="">+ {t('Añadir jugador…')}</option>
            {others.map((p) => <option key={p.id} value={p.id}>{ovrText(p)} · {p.name} · {p.primaryPosition} · {teamLabel(p)}</option>)}
          </select>
          <details>
            <summary className="muted">{t('O añade uno rápido')}</summary>
            <div className="grid quick">
              <label>{t('Nombre')}<input value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} /></label>
              <label>Pos<select value={quick.pos} onChange={(e) => setQuick({ ...quick, pos: e.target.value as Position })}>{POSITIONS.map((p) => <option key={p}>{p}</option>)}</select></label>
              <label>OVR<input type="number" value={quick.ovr} onChange={(e) => setQuick({ ...quick, ovr: e.target.value })} /></label>
              <label>{t('Edad')}<input type="number" value={quick.age} onChange={(e) => setQuick({ ...quick, age: e.target.value })} /></label>
              <label>Pot<input value={quick.pot} maxLength={1} onChange={(e) => setQuick({ ...quick, pot: e.target.value.toUpperCase() })} /></label>
              <label>{t('Salario')} M$<input type="number" step="0.1" value={quick.salary} onChange={(e) => setQuick({ ...quick, salary: e.target.value })} /></label>
              <label>{t('Años')}<input type="number" value={quick.years} onChange={(e) => setQuick({ ...quick, years: e.target.value })} /></label>
              <label>{t('Equipo')}<TeamSelect teams={rivalTeams(franchise)} value={quick.team} onChange={(v) => setQuick({ ...quick, team: v })} placeholder={t('Elige…')} /></label>
            </div>
            <button onClick={addQuick} disabled={!quick.name}>{t('Añadir')}</button>
          </details>
          <PlayerChips players={get} strategy={franchise.strategy} onRemove={(id) => setGet(get.filter((x) => x.id !== id))} />
        </section>
      </div>

      {result && (
        <section className={`card verdict ${result.verdict}`}>
          <h2 style={{ marginTop: 0 }}>{result.headline}</h2>
          <div className="bars">
            <ValueBar label={t('Das')} value={result.valueGive} max={Math.max(result.valueGive, result.valueGet, 1)} />
            <ValueBar label={t('Recibes')} value={result.valueGet} max={Math.max(result.valueGive, result.valueGet, 1)} />
          </div>
          <ul className="reasons">{result.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          {result.positionChanges.length > 0 && (
            <p className="muted">{t('Cambios en titulares')}: {result.positionChanges.map((c) => `${c.position} ${c.before?.toFixed(0) ?? '–'}→${c.after?.toFixed(0) ?? '–'}`).join(' · ')}</p>
          )}
          {balancers.length > 0 && (
            <p className="muted">{t('Si la IA del juego no acepta, podrías añadir')}: {balancers.map((b) => `${b.p.name} (${b.p.primaryPosition}, ${t('valor')} ${b.v.toFixed(0)})`).join(', ')}.</p>
          )}
          <div className="row">
            <button className="primary" onClick={accept}>{t('Lo he aceptado en el juego: aplicar')}</button>
            <button onClick={() => { setGive([]); setGet([]); }}>{t('Limpiar')}</button>
          </div>
        </section>
      )}
    </>
  );
}

function PlayerChips({ players, strategy, onRemove }: { players: Player[]; strategy: Franchise['strategy']; onRemove: (id: string) => void }) {
  if (!players.length) return <p className="muted">{t('Nadie todavía.')}</p>;
  return (
    <ul className="chiplist">
      {players.map((p) => (
        <li key={p.id}>
          <span className="ovr">{ovrText(p)}</span> {p.name} <span className="muted">{p.primaryPosition} · {p.age}{t('a')} · {p.contract.salary.toFixed(1)} M$ · {t('valor')} {playerValue(p, strategy).toFixed(0)}</span>
          <button className="ghost-dark" aria-label={t('Quitar a {name}', { name: p.name })} onClick={() => onRemove(p.id)}>✕</button>
        </li>
      ))}
    </ul>
  );
}

function ValueBar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="vbar">
      <span>{label}</span>
      <div><i style={{ width: `${(value / max) * 100}%` }} /></div>
      <b>{value.toFixed(0)}</b>
    </div>
  );
}
