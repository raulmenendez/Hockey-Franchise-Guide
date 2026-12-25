import { ArrowLeftRight, Camera, ChevronDown, ChevronRight, FileSignature, PenLine, Pencil, Target, TrendingDown, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { advise, type Advice, type Need, type Option } from '../advisor';
import { nickname, type LeagueTeam } from '../league';
import { loadSchedule, type Schedule } from '../schedule';
import { isFirstSeason, knowsContract } from '../season';
import EstimatedNote from './EstimatedNote';
import { areRated, isMine, type Franchise, type Player, ovrText } from '../types';
import { getLang, t } from '../i18n';
import { Ic } from './Icon';
import SyncPhotos from './SyncPhotos';
import TeamBadge from './TeamBadge';

export const useAdvice = (franchise: Franchise): Advice => useMemo(() => advise(franchise), [franchise]);

interface Props {
  franchise: Franchise;
  onChange: (f: Franchise) => void;
  onSelect: (p: Player) => void;
  onSign: (p: Player) => void;
  /** Opens the trade to prepare it, with the other team if it is known */
  onTrade: (give: Player[], get: Player[], team?: LeagueTeam) => void;
}

const money = (n: number) => n.toLocaleString(getLang() === 'es' ? 'es-ES' : 'en-US', { maximumFractionDigits: n >= 10 ? 0 : 1 });
const payroll = (l: Player[]) => l.reduce((n, p) => n + p.contract.salary, 0);

const years = (p: Player) => (p.age ? t('{n} años', { n: p.age }) : '');
const line = (p: Player) => [[p.primaryPosition, ...p.secondaryPositions.slice(0, 2)].join('/'), years(p), p.potential ? `pot ${p.potential}` : '',
  p.contract.salary > 0 ? `${money(p.contract.salary)} M$` : '', p.contract.yearsLeft === 1 ? t('último año') : p.contract.yearsLeft > 1 ? t('{n} años de contrato', { n: p.contract.yearsLeft }) : ''].filter(Boolean).join(' · ');

/** A card that opens, like the ones at the end of the advisor of the basketball app. `start`: open and in view from the beginning. */
export function Fold({ icon: Icon, title, badge, start = false, onOpen, children }: { icon: LucideIcon; title: string; badge?: ReactNode; start?: boolean; onOpen?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (start) ref.current?.scrollIntoView({ block: 'start' }); }, [start]);
  return (
    <details ref={ref} className="fold" open={open} onToggle={(e) => { const now = e.currentTarget.open; if (now && !open) onOpen?.(); setOpen(now); }}>
      <summary><Icon size={16} aria-hidden /><span>{title}</span>{badge}<ChevronDown size={16} aria-hidden /></summary>
      {open && <div className="fold-body">{children}</div>}
    </details>
  );
}

/** Traspasos → Asesor: what to improve, whom to go after and what to offer. `children`: the hockey tools, before your players. */
export default function Advisor({ franchise, onChange, onSelect, onSign, onTrade, children }: Props & { children?: ReactNode }) {
  const a = useAdvice(franchise);
  const first = isFirstSeason(franchise);
  const mine = useMemo(() => franchise.players.filter(isMine).sort((x, y) => Number(y.level === 'NHL') - Number(x.level === 'NHL') || y.overall - x.overall), [franchise.players]);
  if (!a.needs.length && !a.sales.length && !franchise.players.some((p) => !p.team)) {
    return <p className="muted">{t('Añade jugadores o impórtalos desde el menú, en Datos y liga, para ver el análisis del equipo.')}</p>;
  }
  return (
    <div className="advisor">
      {!first && <Freshness franchise={franchise} onChange={onChange} a={a} />}
      <EstimatedNote players={mine} />
      <h2><Ic as={Target} />{t('Qué reforzar primero')}</h2>
      {!areRated(mine) && <p className="card adv-norate">{t('El asesor necesita las medias (OVR) de los jugadores, y las plantillas reales vienen sin ellas. Haz fotos a las plantillas de tu partida, pega una tabla en Datos y liga o ponlas a mano aquí abajo.')}</p>}
      {areRated(mine) && !a.needs.length && <p className="muted">{t('Ninguna posición por debajo de la liga y nadie al alcance que te mejore. Prueba otra estrategia.')}</p>}
      {a.needs.map((n, i) => <NeedCard key={n.position} n={n} place={i + 1} open={i < 2} onSelect={onSelect} onSign={onSign} onTrade={onTrade} />)}

      {a.sales.length > 0 && (
        <>
          <h2><Ic as={TrendingDown} />{t('A quién puedes vender')}</h2>
          <ul className="fits">
            {a.sales.map(({ player: p, reason, teams }) => (
              <li key={p.id} className="card adv-opt">
                <PlayerLine p={p} onSelect={onSelect} />
                <p>{reason}</p>
                <div className="adv-chips">
                  <span className="muted">{t('Mejoraría a:')}</span>
                  {teams.map((x) => (
                    <button key={x.id} onClick={() => onTrade([p], [], x)} aria-label={t('Preparar traspaso con {team}', { team: x.name })}>
                      <TeamBadge team={x} size="sm" />{x.abbr}<ArrowLeftRight size={14} aria-hidden />
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {a.renewals.length > 0 && (
        <>
          <h2><Ic as={FileSignature} />{t('Contratos que acaban')}</h2>
          <ul className="fits card">
            {a.renewals.map(({ player: p, keep, reason }) => (
              <li key={p.id} className="adv-renew">
                <PlayerLine p={p} onSelect={onSelect} />
                <p className={keep ? 'pro' : 'con'}>{reason}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      {children}

      <Fold icon={Users} title={t('Afina los datos de tu plantilla')}>
        <p className="muted">{t('Toca un jugador para poner su OVR, salario y años según tu juego. Cuantos más pongas, mejores consejos.')}</p>
        {first && <Freshness franchise={franchise} onChange={onChange} a={a} />}
        <ul className="adv-mine">{mine.map((p) => <li key={p.id}><PlayerLine p={p} onSelect={onSelect} /></li>)}</ul>
      </Fold>

      <details className="gem-how">
        <summary>{t('¿Cómo lo calcula?')}</summary>
        <p>{t('Compara tus dos primeras líneas y parejas y tu portero con la media de los 32 equipos en cada posición y busca quién te mejora sin dejarte otro hueco. Para la oferta tiene en cuenta lo que quiere el otro equipo: los que reconstruyen prefieren jóvenes, los que compiten quieren ayuda ya, los rivales de división piden más y no se venden las estrellas.')}</p>
        <p>{t('El precio es una estimación de la app, no el del juego: si te dicen que no, añade una pieza. Tus jugadores franquicia nunca se ofrecen.')}</p>
        {first && <p>{t('Estos movimientos no son los reales: si los haces, tu liga se parecerá menos a la realidad.')}</p>}
      </details>
    </div>
  );
}

function NeedCard({ n, place, open: startOpen, onSelect, onSign, onTrade }: { n: Need; place: number; open: boolean } & Pick<Props, 'onSelect' | 'onSign' | 'onTrade'>) {
  const [open, setOpen] = useState(startOpen);
  const many = n.starters.length > 1;
  return (
    <section className={`card adv-need ${n.urgent ? 'urgent' : ''}`}>
      <button className="adv-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="pos">{n.position}</span>
        <span className="adv-title">
          <b>{n.starters.length === 0 ? t('Sin titular') : many ? t('{n} titulares, media {x}', { n: n.starters.length, x: n.level.toFixed(0) }) : `${n.starters[0].name} · ${n.level.toFixed(0)}`}</b>
          <small>{t('{r}.º de {of} en la liga · media {x}', { r: n.rank, of: n.of, x: n.league.toFixed(0) })}</small>
        </span>
        <span className={`adv-tag ${n.urgent ? 'urgent' : ''}`}>{n.urgent ? (place === 1 ? t('Lo primero') : t('A reforzar')) : t('Mejorable')}</span>
        <ChevronDown size={18} className={open ? 'flip' : ''} aria-hidden />
      </button>
      {open && (
        <>
          {n.reasons.length > 0 && <ul className="reasons">{n.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
          {!n.options.length && <p className="muted">{t('No veo a nadie a tu alcance que mejore esta posición con lo que tienes para ofrecer.')}</p>}
          {n.options.map((o) => <OptionRow key={o.player.id} o={o} onSelect={onSelect} onSign={onSign} onTrade={onTrade} />)}
        </>
      )}
    </section>
  );
}

function OptionRow({ o, onSelect, onSign, onTrade }: { o: Option } & Pick<Props, 'onSelect' | 'onSign' | 'onTrade'>) {
  return (
    <div className="adv-opt">
      <div className="adv-kind">
        {o.kind === 'free' ? <><Ic as={PenLine} />{t('Agente libre')}</> : <><TeamBadge team={o.team} size="sm" /> {t('Traspaso con {team}', { team: o.team.name })}</>}
        <em title={t('Lo que gana tu equipo')}>+{Math.max(1, Math.round(o.gain))} OVR</em>
      </div>
      <PlayerLine p={o.player} onSelect={onSelect} />
      {o.kind === 'trade' && (
        <div className="adv-offer">
          <small>{t('Ofrece')}</small>
          {o.offer.map((p) => <button key={p.id} onClick={() => onSelect(p)}><b>{ovrText(p)}</b> {p.name} <span>{p.primaryPosition}{p.age ? ` · ${p.age}${t('a')}` : ''}{p.level !== 'NHL' ? ` · ${p.level}` : ''}</span></button>)}
          {[...o.offer, o.player].every(knowsContract) && <p>{t('Salarios: das {a} M$, recibes {b} M$', { a: money(payroll(o.offer)), b: money(o.player.contract.salary) })}</p>}
        </div>
      )}
      {(o.notes.length > 0 || o.stale) && (
        <ul className="reasons">
          {o.notes.map((x) => <li key={x}>{x}</li>)}
          {o.stale && <li className="con">{t('Sin confirmar esta temporada: comprueba en el juego su media y su equipo.')}</li>}
        </ul>
      )}
      <div className="row">
        {o.kind === 'free'
          ? <button className="primary" onClick={() => onSign(o.player)}>{t('Fichar')}</button>
          : <button className="primary" onClick={() => onTrade(o.offer, [o.player], o.team)}>{t('Preparar este traspaso')}</button>}
      </div>
    </div>
  );
}

const PlayerLine = ({ p, onSelect }: { p: Player; onSelect: (p: Player) => void }) => (
  <button className="adv-player" onClick={() => onSelect(p)}><span className="ovr">{ovrText(p)}</span><span><b>{p.name}</b><small>{line(p)}</small></span><Pencil size={14} aria-hidden /></button>
);

const Teams = ({ teams }: { teams: LeagueTeam[] }) => <span className="adv-teams">{teams.map((x) => <span key={x.id}><TeamBadge team={x} size="sm" />{nickname(x)}</span>)}</span>;

/** What the advice is based on, and which photos would make it better. */
function Freshness({ franchise, onChange, a }: { franchise: Franchise; onChange: (f: Franchise) => void; a: Advice }) {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  useEffect(() => { loadSchedule(franchise.season).then(setSchedule); }, [franchise.season]);
  const first = isFirstSeason(franchise);
  const missing = [!a.contracts && t('los contratos'), !a.potentials && t('el potencial')].filter(Boolean).join(t(' y '));
  if (first && !missing) return null;
  return (
    <section className="card adv-data">
      <h3 className="sectiontitle"><Ic as={Camera} />{first ? t('Afina los consejos con una foto') : t('Plantillas de {n}', { n: franchise.season })}</h3>
      {!first && (
        <ul className="adv-read">
          <li className={a.mineRead ? 'ok' : ''}><b>{a.mineRead ? '✓' : '—'}</b>{t('Tu equipo')}</li>
          <li className={a.read ? 'ok' : ''}><b>{a.read}/29</b>{t('Rivales')}</li>
          <li className={a.freeRead ? 'ok' : ''}><b>{a.freeRead ? '✓' : '—'}</b>{t('Libres')}</li>
        </ul>
      )}
      <p className="muted">
        {first ? t('Faltan {x} de tu equipo: el juego no los publica. Con una foto a tu plantilla, el asesor cuenta con ellos.', { x: missing })
          : !a.mineRead ? t('Empieza por tu plantilla: las medias, la edad y los contratos han cambiado desde la temporada pasada.')
            : a.toRead.length ? <>{t('Lo más útil ahora es una foto a estos equipos, con los que tienes opciones:')} <Teams teams={a.toRead} /></>
              : !a.freeRead ? t('Haz una foto a los agentes libres para que te proponga a los de ahora.')
                : t('Los consejos usan lo que has leído esta temporada.')}
      </p>
      {schedule && <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} />}
    </section>
  );
}

/** Agenda: the first positions to improve and the best option for each, one tap from the advisor. */
export function AdvisorCard({ franchise, onOpen }: { franchise: Franchise; onOpen: () => void }) {
  const a = useAdvice(franchise);
  const top = a.needs.filter((n) => n.options.length).slice(0, 3);
  if (!top.length) return null;
  return (
    <section className="card adv-card">
      <h2><Ic as={Target} />{t('Qué reforzar primero')}</h2>
      <ul>
        {top.map((n) => {
          const o = n.options[0];
          return (
            <li key={n.position}>
              <span className="pos">{n.position}</span>
              <span><b>{o.player.name} · {ovrText(o.player)}</b><small>{o.kind === 'free' ? t('Agente libre') : t('Traspaso con {team}', { team: nickname(o.team) })}</small></span>
              {o.kind === 'trade' && <TeamBadge team={o.team} size="sm" />}
              <em title={t('Lo que gana tu equipo')}>+{Math.max(1, Math.round(o.gain))}</em>
            </li>
          );
        })}
      </ul>
      <button className="adv-open" onClick={onOpen}>{t('Abrir el asesor de fichajes')}<ChevronRight size={16} aria-hidden /></button>
    </section>
  );
}
