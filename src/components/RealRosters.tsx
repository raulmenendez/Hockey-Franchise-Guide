import { Calculator, TriangleAlert } from 'lucide-react';
import { Ic } from './Icon';
import { useEffect, useState } from 'react';
import type { Franchise } from '../types';
import { loadRosters, rosterCount, rosterPlayers, type RosterFile } from '../rosters';
import { t } from '../i18n';
import { notify } from '../notices';

/** Load the real rosters of the 32 teams into this franchise. */
export default function RealRosters({ franchise, onChange }: { franchise: Franchise; onChange: (f: Franchise) => void }) {
  const [file, setFile] = useState<RosterFile | null | undefined>(undefined);
  useEffect(() => { loadRosters().then(setFile); }, []);
  if (file === undefined) return null;
  if (!file) return null;

  const load = () => {
    if (franchise.players.length && !window.confirm(t('Esto reemplaza todas las plantillas de esta partida ({n} jugadores) por las reales. Los contratos no vienen incluidos. ¿Seguir?', { n: franchise.players.length }))) return;
    const players = rosterPlayers(franchise, file);
    onChange({ ...franchise, players, rosterDay: file.activeDate });
    notify(t('Cargados {n} jugadores de los 32 equipos.', { n: players.length }));
  };

  return (
    <section className="card">
      <h2>{t('Plantillas reales de la NHL')}</h2>
      {!file.ratings && <p className="muted"><Ic as={TriangleAlert} />{t('Esta versión aún no trae las medias: se rellenan al leer fotos de las plantillas.')}</p>}
      {file.fields.includes('est') && <p className="muted"><Ic as={Calculator} />{t('Las medias son estimadas a partir de estadísticas reales de Wikipedia y SportsDataverse (CC BY 4.0), no las del juego: llevan ~ delante.')}</p>}
      <p className="muted">
        {t('Los 32 equipos con los jugadores que tienen hoy ({n} jugadores, actualizado el {date}). Los contratos no vienen: añádelos con una foto de la pantalla de contratos.', { n: rosterCount(file), date: file.built })}
      </p>
      <button className="primary" onClick={load}>{t('Cargar plantillas reales')}</button>
    </section>
  );
}
