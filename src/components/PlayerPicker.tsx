import { Check, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { guestId, norm } from '../players';
import { FREE_AGENT, RETIRED, type Player, ovrText } from '../types';
import Overlay, { CloseButton } from './Overlay';
import { t } from '../i18n';

export interface PickerOption { player: Player; tag?: string }

/**
 * Choose one player: the likely ones first, anyone else of the league by searching, and if he is
 * not in your save, just the name you type (see guestId()).
 */
export default function PlayerPicker({ title, options, players, selected, myTeam, onPick, onReset, resetLabel, onClose, teamOnly, children }: {
  title: string; options: PickerOption[]; players: Player[]; selected?: string; myTeam: string;
  onPick: (id: string) => void; onReset?: () => void; resetLabel?: string; onClose: () => void; /** Nobody from outside the options' team, and no typed names */ teamOnly?: boolean; children?: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const q = norm(query);
  const shown = q ? options.filter((o) => norm(o.player.name).includes(q)) : options;
  const others = useMemo(() => {
    if (q.length < 2) return [];
    const here = new Set(options.map((o) => o.player.id));
    return players.filter((p) => !here.has(p.id) && p.team !== RETIRED && norm(p.name).includes(q)).sort((a, b) => b.overall - a.overall).slice(0, 15);
  }, [q, options, players]);
  const teamName = (p: Player) => (p.team === FREE_AGENT ? t('Agente libre') : p.team ?? myTeam);
  const isNew = !teamOnly && q.length >= 3 && !players.some((p) => norm(p.name) === q);
  const row = (p: Player, note?: string) => (
    <li key={p.id}>
      <button className={p.id === selected ? 'on' : ''} aria-pressed={p.id === selected} onClick={() => onPick(p.id)}>
        <b>{ovrText(p)}</b><span>{p.name}{note && <small>{note}</small>}</span><i>{p.primaryPosition}</i>{p.id === selected && <Check size={16} aria-hidden />}
      </button>
    </li>
  );
  // Outside the agenda column, which can trap a fixed sheet.
  return createPortal(
    <Overlay className="sheet pickersheet" label={title} onClose={onClose}>
      <div className="mn-head"><h2>{title}</h2><CloseButton onClick={onClose} /></div>
      {children}
      <label className="pk-search"><Search size={16} aria-hidden /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Busca por nombre')} aria-label={t('Busca por nombre')} /></label>
      {onReset && <button className="pk-reset" onClick={onReset}>{resetLabel}</button>}
      {shown.length > 0 && <ul className="pk-list">{shown.map((o) => row(o.player, o.tag))}</ul>}
      {others.length > 0 && <><h3 className="sectiontitle">{teamOnly ? t('De otras posiciones') : t('De otros equipos')}</h3><ul className="pk-list">{others.map((p) => row(p, teamOnly ? undefined : teamName(p)))}</ul></>}
      {isNew && <button className="pk-new" onClick={() => onPick(guestId(query))}>{t('Usar «{name}» (no está en tu partida)', { name: query.trim() })}</button>}
      {!q && !teamOnly && <p className="small-print muted">{t('Escribe un nombre para buscar en toda la liga.')}</p>}
    </Overlay>,
    document.body,
  );
}
