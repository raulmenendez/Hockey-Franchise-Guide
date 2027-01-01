import type { Franchise } from '../types';
import { badgeLabel, type NavBadge } from '../badges';
import { LEAGUE, useLeagueLogo } from '../leagueLogo';
import { isFirstSeason } from '../season';
import { t } from '../i18n';
import type { HomeMode } from './Agenda';
import Badge from './Badge';
import { Pills } from './FilterBar';

/**
 * The options of your save and, in a box of its own after them, the real league behind its logo while there is one to
 * follow. On a wide screen, where your league and the real one are sections of the bar, only the first ones.
 */
export default function HomeTabs({ franchise, mode, wide, onMode, onReal, badge }: {
  franchise: Franchise; mode: HomeMode; wide: boolean; onMode: (m: HomeMode) => void; onReal: () => void;
  /** Real results not seen yet */
  badge?: NavBadge;
}) {
  const logo = useLeagueLogo();
  const label = badge ? `${t('Liga real')}, ${badgeLabel(badge)}` : t('Liga real');
  const options: [HomeMode, string][] = [['date', wide ? t('Tu día') : t('Día')], ['team', t('Tu equipo')], ...(wide ? [] : [['league', t('Liga')] as [HomeMode, string]]), ['history', t('Historia')]];
  return (
    <div className="ag-options">
      <Pills big className="ag-tabs" label={t('Agenda de la temporada')} value={mode} onChange={onMode} options={options} />
      {!wide && isFirstSeason(franchise) && (
        <button className="ag-real" onClick={onReal} aria-label={label} title={label}>
          {logo ? <img src={logo} alt="" draggable={false} /> : <b>{LEAGUE.name}</b>}
          <Badge badge={badge} />
        </button>
      )}
    </div>
  );
}
