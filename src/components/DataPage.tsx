import { useState } from 'react';
import { t } from '../i18n';
import { myTeam } from '../league';
import { useSchedule } from '../mySchedule';
import { seasonName } from '../schedule';
import type { RosterFile } from '../rosters';
import type { Franchise } from '../types';
import BackupButtons from './BackupButtons';
import { CloseSeasonButton } from './CloseSeason';
import CsvImport from './CsvImport';
import LeagueEditor from './LeagueEditor';
import LeagueLogoImporter from './LeagueLogoImporter';
import LogoImporter from './LogoImporter';
import RealRosters, { useRosterFile } from './RealRosters';
import { SetupSection } from './SetupArt';
import SyncPhotos from './SyncPhotos';

/** «Datos y liga»: everything you bring into the app (logos, photos, rosters, backups) and the teams of your league. */
export default function DataPage({ franchise, onChange }: { franchise: Franchise; onChange: (f: Franchise) => void }) {
  const schedule = useSchedule(franchise);
  const file: RosterFile | null | undefined = useRosterFile();
  const [budget, setBudget] = useState(franchise.budget?.toString() ?? '');
  return (
    <div className="cf">
      <h1 className="ui-title">{t('Datos y liga')}</h1>
      <div className="cf cf-cols">
        <SetupSection title={t('Logos de los equipos')}>
          <LogoImporter myAbbr={myTeam(franchise)?.abbr} />
          <LeagueLogoImporter />
        </SetupSection>
        <div className="cf">
          {schedule && (
            <SetupSection title={t('Fotos de tu partida')}>
              <div className="cf-act"><SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} /></div>
            </SetupSection>
          )}
          <SetupSection title={t('Copia de tu partida')}>
            <div className="cf-act">
              <p>{t('Plantillas, resultados, clasificaciones y movimientos de esta partida. Al restaurar una copia se sustituye lo que hay ahora.')}</p>
              <BackupButtons franchise={franchise} onChange={onChange} className="cf-two" button="cf-btn" />
            </div>
          </SetupSection>
          <SetupSection title={t('Ajustes de la franquicia')} note={seasonName(franchise.season)}>
            <div className="cf-act">
              <label className="cf-field">{t('Presupuesto')} (M$)
                <input type="number" step="0.1" inputMode="decimal" value={budget} onChange={(e) => { setBudget(e.target.value); onChange({ ...franchise, budget: e.target.value ? Number(e.target.value) : undefined }); }} />
              </label>
              <CloseSeasonButton franchise={franchise} onChange={onChange} className="cf-btn ui-go" />
            </div>
          </SetupSection>
        </div>
      </div>
      <LeagueEditor franchise={franchise} onChange={onChange} />
      <div className="cf cf-cols">
        {file && <RealRosters file={file} franchise={franchise} onChange={onChange} />}
        <CsvImport franchise={franchise} onChange={onChange} />
      </div>
    </div>
  );
}
