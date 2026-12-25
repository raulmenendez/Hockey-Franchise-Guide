import { ArrowLeftRight, ChevronRight, PenLine, UserPlus } from 'lucide-react';
import { nickname, teamByAbbr, myTeam } from '../league';
import { logChange } from '../log';
import { sectionOf, type MovesSection } from '../moves';
import { notify } from '../notices';
import type { Gap, Reality } from '../reality';
import { FREE_AGENT, RETIRED, levelLabel, ovrText, type Franchise } from '../types';
import { t } from '../i18n';
import Overlay, { CloseButton } from './Overlay';
import TeamBadge from './TeamBadge';

const tone = (pct: number) => (pct >= 85 ? 'good' : pct >= 65 ? 'mid' : 'bad');
const away = (n: number) => (n === 0 ? t('Todos los jugadores reales en su equipo') : n === 1 ? t('1 jugador fuera de su equipo real') : t('{n} jugadores fuera de su equipo real', { n }));

/** «Tu liga frente a la liga real»: bar and percentage, in the strip under the header (PC). */
export function RealityStripMeter({ r }: { r: Reality }) {
  return (
    <div className={`rl-meter ${tone(r.pct)}`}>
      <div>
        <span className="rl-title">{t('Tu liga frente a la liga real')} <small>{t('{n}/{of} titulares reales en su equipo', { n: r.starters, of: r.startersOf })} · {t('{n}/{of} suplentes', { n: r.bench, of: r.benchOf })}</small></span>
        <span className="rl-bar"><i style={{ width: `${r.pct}%` }} /></span>
      </div>
      <b>{r.pct}%</b>
    </div>
  );
}

export function RealityGapsButton({ r, onOpen }: { r: Reality; onOpen: () => void }) {
  return (
    <button className={`rl-gaps ${r.gaps.length ? 'todo' : ''}`} onClick={onOpen}>
      <span>{away(r.gaps.length)}</span>
      <b>{r.gaps.length ? t('Ver qué falta') : t('Detalles')}<ChevronRight size={14} aria-hidden /></b>
    </button>
  );
}

/** Phones and portrait tablets: the same, as a card in Plantillas. */
export function RealityCard({ r, onOpen }: { r: Reality; onOpen: () => void }) {
  return <section className="card rl-card"><RealityStripMeter r={r} /><RealityGapsButton r={r} onOpen={onOpen} /></section>;
}

const MAX = 60;

/** Everything that keeps your league from 100% real, starters first, each with its fix. */
export function RealityGapsSheet({ r, franchise, onChange, onOpenMoves, onClose }: {
  r: Reality; franchise: Franchise; onChange: (f: Franchise) => void; onOpenMoves: (section: MovesSection, player: string) => void; onClose: () => void;
}) {
  const name = (abbr: string) => { const tm = teamByAbbr(franchise, abbr); return abbr === FREE_AGENT ? t('Agente libre') : abbr === RETIRED ? t('Retirado') : tm ? nickname(tm) : abbr; };
  const bring = (g: Gap) => {
    const team = g.real === myTeam(franchise)?.abbr ? undefined : teamByAbbr(franchise, g.real)?.name;
    onChange(logChange(franchise, { ...franchise, players: franchise.players.map((p) => (p.id === g.player.id ? { ...p, team } : p)) }, 'edit'));
    notify(t('{name} pasa a {team}.', { name: g.name, team: name(g.real) }));
  };
  const groups: [string, Gap[]][] = [[t('Titulares'), r.gaps.filter((g) => g.starter)], [t('Suplentes'), r.gaps.filter((g) => !g.starter)]];
  return (
    <Overlay className="sheet" label={t('Qué falta para el 100%')} onClose={onClose}>
      <div className="mn-head"><h2>{t('Qué falta para el 100%')}</h2><CloseButton onClick={onClose} /></div>
      <p className="muted">{r.gaps.length === 1 ? t('1 jugador fuera de su equipo real') : r.gaps.length ? t('{n} jugadores fuera de su equipo real', { n: r.gaps.length }) : t('Tu liga ya tiene a los titulares y suplentes reales en su equipo en esta fecha.')}</p>
      {groups.filter(([, l]) => l.length).map(([label, list]) => (
        <section key={label}>
          <h3 className="sectiontitle">{label} · {list.length}</h3>
          <ul className="rl-list">
            {list.slice(0, MAX).map((g) => (
              <li key={g.player.id}>
                <TeamBadge team={teamByAbbr(franchise, g.real)} size="sm" />
                <span><b>{g.name}</b><small>{g.pos} · {ovrText({ overall: g.ovr, estimated: g.player.estimated })}{g.player.level !== 'NHL' ? ` · ${levelLabel(g.player.level)}` : ''} · {t('ahora en {team}', { team: name(g.now) })}</small></span>
                {g.move
                  ? <button className="rl-fix move" onClick={() => { onClose(); onOpenMoves(sectionOf(g.move!), g.name); }}>{g.move.k === 't' ? <><ArrowLeftRight size={14} aria-hidden />{t('Ir al traspaso')}</> : <><PenLine size={14} aria-hidden />{t('Ir al fichaje')}</>}</button>
                  : <button className="rl-fix" onClick={() => bring(g)}><UserPlus size={14} aria-hidden />{t('Llevar a {team}', { team: name(g.real) })}</button>}
              </li>
            ))}
          </ul>
          {list.length > MAX && <p className="muted">{t('y {n} más', { n: list.length - MAX })}</p>}
        </section>
      ))}
    </Overlay>
  );
}
