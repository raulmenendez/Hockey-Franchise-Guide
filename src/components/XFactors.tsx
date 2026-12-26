import { Cross, HeartPulse } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { type LeagueTeam } from '../league';
import type { Franchise, Player, XFactor, XFactorTier } from '../types';
import { ABILITIES, MAX_XFACTORS, TIERS, abilityNote, withXFactors } from '../xfactors';
import { t } from '../i18n';
import { Ic } from './Icon';
import { InjuredTag, useInjury } from './Injury';
import Overlay, { CloseButton } from './Overlay';
import TeamBadge from './TeamBadge';

const tierClass = (tier?: XFactorTier) => (tier ? `xf-${tier.toLowerCase().replace('-', '')}` : '');

/** An ability with the colour of its tier in the game. */
const Chip = ({ x }: { x: XFactor }) => (
  <span className={`xf-chip ${tierClass(x.tier)}`} title={[x.tier, abilityNote(x.name)].filter(Boolean).join(' · ')}>
    <i aria-hidden />{x.name}{x.tier && <span className="sr-only"> ({x.tier})</span>}
  </span>
);

/** X-Factors of both teams in this game; the injured, at the end and marked. */
export default function XFactorsCard({ franchise, sides, onChange, photo }: {
  franchise: Franchise; sides: { team?: LeagueTeam; name: string; players: Player[] }[]; onChange: (f: Franchise) => void; /** Button to read a photo */ photo: ReactNode;
}) {
  const [open, setOpen] = useState<Player | null>(null);
  const lists = sides.map((s) => withXFactors(s.players));
  const some = lists.some((l) => l.length > 0);
  return (
    <section className="card">
      <div className="sectionhead"><h3 className="sectiontitle">X-Factors</h3>{photo}</div>
      {some && (
        <div className="xf">
          {sides.map((s, i) => {
            const out = lists[i].filter((p) => p.injured).length;
            return (
              <div key={i}>
                <span className="gst-team"><TeamBadge team={s.team} size="sm" />{s.name}</span>
                {lists[i].length > 0 && <small className="xf-count">{out ? t('{n} disponibles · {out} de baja', { n: lists[i].length - out, out }) : t('{n} disponibles', { n: lists[i].length })}</small>}
                <ul>
                  {lists[i].map((p) => (
                    <li key={p.id}>
                      <button type="button" className={p.injured ? 'out' : ''} onClick={() => setOpen(p)}>
                        <span className="xf-name"><b>{p.name.replace(/^(\S)\S* /, '$1. ')}</b><small>{p.primaryPosition}</small></span>
                        {p.injured && <InjuredTag />}
                        {p.xFactors!.map((x) => <Chip key={x.name} x={x} />)}
                      </button>
                    </li>
                  ))}
                </ul>
                {!lists[i].length && <p className="muted small-print">{t('Falta su foto.')}</p>}
              </div>
            );
          })}
        </div>
      )}
      <p className="small-print muted">
        {some ? t('La foto de «Overview X-Factor» solo enseña las habilidades del jugador elegido. Toca a otro para ponérselas, o haz otra foto con él elegido.')
          : t('Haz una foto a «Overview X-Factor» de cada equipo, en tu partida, y aquí salen sus estrellas.')}
      </p>
      {open && <PlayerSheet franchise={franchise} player={open} onChange={onChange} onClose={() => setOpen(null)} />}
    </section>
  );
}

function PlayerSheet({ franchise, player, onChange, onClose }: { franchise: Franchise; player: Player; onChange: (f: Franchise) => void; onClose: () => void }) {
  const [list, setList] = useState(player.xFactors ?? []);
  const now = franchise.players.find((p) => p.id === player.id) ?? player;
  const { toggle, sheet } = useInjury(franchise, onChange);
  const save = (xFactors?: XFactor[]) => { onChange({ ...franchise, players: franchise.players.map((p) => (p.id === player.id ? { ...p, xFactors } : p)) }); onClose(); };
  return createPortal(
    <>
      <Overlay className="sheet" label={player.name} onClose={onClose}>
        <div className="mn-head"><h2>{player.name}</h2><CloseButton onClick={onClose} /></div>
        <div className="row">
          {now.injured && <InjuredTag />}
          <button type="button" onClick={() => toggle(now)}><Ic as={now.injured ? HeartPulse : Cross} />{now.injured ? t('Marcar como recuperado') : t('Marcar como lesionado')}</button>
        </div>
        <XFactorFields value={list} onChange={setList} goalie={player.primaryPosition === 'G'} />
        <div className="row">
          <button type="button" className="primary" onClick={() => save(list.filter((x) => x.name))}>{t('Guardar')}</button>
          <button type="button" onClick={() => save(undefined)}>{t('No tiene X-Factors')}</button>
        </div>
      </Overlay>
      {sheet}
    </>,
    document.body,
  );
}

/** The abilities of a player, to choose by hand. */
export function XFactorFields({ value, onChange, goalie }: { value: XFactor[]; onChange: (x: XFactor[]) => void; goalie: boolean }) {
  const rows = [...value, ...(value.length < MAX_XFACTORS ? [{ name: '' } as XFactor] : [])];
  const set = (i: number, x: XFactor) => onChange(rows.map((r, k) => (k === i ? x : r)).filter((r) => r.name));
  const names = ABILITIES.filter((a) => !!a.goalie === goalie).map((a) => a.name);
  return (
    <div className="xf-fields">
      {rows.map((r, i) => (
        <div key={i}>
          <select value={r.name} aria-label={t('Habilidad {n}', { n: i + 1 })} onChange={(e) => set(i, { ...r, name: e.target.value })}>
            <option value="">{t('Añadir habilidad…')}</option>
            {[...new Set([...(r.name ? [r.name] : []), ...names])].filter((n) => n === r.name || !value.some((x) => x.name === n)).sort().map((n) => <option key={n}>{n}</option>)}
          </select>
          {r.name && (
            <select value={r.tier ?? ''} aria-label={t('Nivel de {name}', { name: r.name })} onChange={(e) => set(i, { ...r, tier: (e.target.value || undefined) as XFactorTier | undefined })}>
              <option value="">{t('Nivel')}…</option>
              {TIERS.map((x) => <option key={x}>{x}</option>)}
            </select>
          )}
          {r.name && abilityNote(r.name) && <small className="muted">{abilityNote(r.name)}</small>}
        </div>
      ))}
    </div>
  );
}
