import { Cross, HeartPulse } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { setInjury, spotOfPlayer, substitutes } from '../injuries';
import { myTeam } from '../league';
import type { Franchise, Player } from '../types';
import { t } from '../i18n';
import PlayerPicker from './PlayerPicker';

/** Red mark of an injured player. */
export const InjuredTag = () => <span className="inj-tag"><Cross aria-hidden />{t('Lesionado')}</span>;

/**
 * Marks a player as injured or healthy, as in the basketball app. For one who is in the lines it asks who
 * takes his spot: `sheet` is that question, to be placed anywhere.
 */
export function useInjury(franchise: Franchise, onChange: (f: Franchise) => void): { toggle: (p: Player) => void; sheet: ReactNode } {
  const [asked, setAsked] = useState<Player | null>(null);
  const toggle = (p: Player) => {
    if (p.injured) onChange(setInjury(franchise, p.id));
    else if (spotOfPlayer(franchise, p)) setAsked(p);
    else onChange(setInjury(franchise, p.id, {}));
  };
  const choose = (sub?: string) => { onChange(setInjury(franchise, asked!.id, sub ? { sub } : {})); setAsked(null); };
  const sheet = asked && (
    <PlayerPicker title={t('¿Quién sale por {name}?', { name: asked.name })} players={franchise.players} myTeam={myTeam(franchise)?.name ?? ''} teamOnly
      options={substitutes(franchise, asked).map(({ player, slot }) => ({ player, tag: slot ? t('Ahora en {slot}', { slot }) : undefined }))}
      onPick={choose} onReset={() => choose()} resetLabel={t('Que lo elija la app')} onClose={() => setAsked(null)} />
  );
  return { toggle, sheet };
}

/** The button of each row of a roster. */
export function InjuryButton({ player, onClick }: { player: Player; onClick: () => void }) {
  const label = player.injured ? t('Marcar como recuperado: {name}', { name: player.name }) : t('Marcar como lesionado: {name}', { name: player.name });
  return (
    <button type="button" className={`inj-btn ${player.injured ? 'on' : ''}`} aria-label={label} title={label} onClick={(e) => { e.stopPropagation(); onClick(); }}>
      {player.injured ? <HeartPulse size={18} aria-hidden /> : <Cross size={18} aria-hidden />}
    </button>
  );
}
