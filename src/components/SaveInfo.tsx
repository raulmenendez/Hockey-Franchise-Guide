import { OPENING_DAY, longDate, seasonName } from '../schedule';
import { t } from '../i18n';
import type { Franchise } from '../types';

/** Team, season and day of a save, for the lists: two saves of the same team are told apart by their day. */
export default function SaveInfo({ save, note }: { save: Franchise; note?: string }) {
  return (
    <span>
      <strong>{save.team}</strong>
      <small>{t('Temporada')} {seasonName(save.season)} · {longDate(save.currentDate ?? OPENING_DAY)}</small>
      {note && <small>{note}</small>}
    </span>
  );
}
