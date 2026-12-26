import { useState } from 'react';
import { CalendarDays, Check } from 'lucide-react';
import type { Franchise } from '../types';
import { myTeam } from '../league';
import { isWhole, monthsOf } from '../mySchedule';
import { GAMES, monthShort, seasonName, type Schedule } from '../schedule';
import { Ic } from './Icon';
import SyncPhotos from './SyncPhotos';
import { t } from '../i18n';

/** From the second season on the game makes up the calendar: asks for it, month by month, until all the games are in. */
export default function UploadSchedule({ franchise, schedule, onChange, onOpenCalendar }: {
  franchise: Franchise; schedule: Schedule; onChange: (f: Franchise) => void; onOpenCalendar: () => void;
}) {
  const games = schedule[myTeam(franchise)?.abbr ?? ''] ?? [];
  const whole = isWhole(games);
  // It stays until you leave once the last month is in, with its review open.
  const [asking] = useState(!whole);
  if (!asking) return null;
  return (
    <section className="card upcal">
      <h3 className="sectiontitle"><Ic as={CalendarDays} />{whole ? t('Calendario completo') : games.length ? t('Completa tu calendario') : t('Sube el calendario de la {season}', { season: seasonName(franchise.season) })}</h3>
      <p>{whole ? t('Ya están tus {n} partidos.', { n: games.length }) : games.length
        ? t('Tienes {n} de {total} partidos. Sube los meses que faltan.', { n: games.length, total: GAMES })
        : t('Desde la segunda temporada el calendario lo crea el juego. Haz una foto a cada mes en su pantalla de calendario y la app pondrá tus partidos.')}</p>
      <ul className="upmonths">
        {monthsOf(franchise.season, games).map((m) => (
          <li key={m.month} className={m.games ? 'has' : ''}><b>{monthShort(m.month)}</b><small>{m.games ? <><Check size={11} strokeWidth={3} aria-hidden />{m.games}</> : '–'}</small></li>
        ))}
      </ul>
      <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} ask={{ title: t('Subir fotos del calendario'), text: t('Mejor antes de jugar: los partidos ya jugados salen sin el nombre del rival.') }} />
      <button className="upcal-hand" onClick={onOpenCalendar}>{t('Añadir partidos a mano')} ›</button>
    </section>
  );
}
