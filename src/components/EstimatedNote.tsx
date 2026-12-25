import { Calculator } from 'lucide-react';
import type { Player } from '../types';
import { t } from '../i18n';
import { Ic } from './Icon';

/** Says what "~" means, while any of these players has an estimated overall. */
export default function EstimatedNote({ players, className = '' }: { players: Player[]; className?: string }) {
  if (!players.some((p) => p.estimated)) return null;
  return <p className={`small-print muted ${className}`}><Ic as={Calculator} />{t('Las medias con ~ son estimadas a partir de las estadísticas reales de cada jugador, no las del juego. Se sustituyen al leer una foto de la plantilla o al escribirlas en su ficha.')}</p>;
}
