import { useState } from 'react';
import type { Franchise } from '../types';
import { rivalTeams, teamByAbbr } from '../league';
import { putGames, type Matchup } from '../mySchedule';
import type { Game } from '../schedule';
import TeamSelect from './TeamSelect';
import { t } from '../i18n';

/** At home or away, and against whom. */
export default function MatchupPick({ franchise, rival, away, onChange }: { franchise: Franchise; /** Abbreviation, '' for none yet */ rival: string; away: boolean; onChange: (x: Matchup) => void }) {
  return (
    <span className="mpick">
      <button type="button" onClick={() => onChange({ rival, away: !away })} aria-label={away ? t('Fuera: cambiar a casa') : t('En casa: cambiar a fuera')} title={away ? t('Fuera') : t('En casa')}>{away ? '@' : 'vs'}</button>
      <TeamSelect teams={rivalTeams(franchise)} value={teamByAbbr(franchise, rival)?.name ?? ''} placeholder={t('Rival…')}
        onChange={(name) => onChange({ rival: rivalTeams(franchise).find((x) => x.name === name)?.abbr ?? '', away })} />
    </span>
  );
}

/** Adds, changes or removes the game of a day by hand, from the second season on. */
export function DayGame({ franchise, date, game, onChange }: { franchise: Franchise; date: string; game?: Game; onChange: (f: Franchise) => void }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<Matchup>({ rival: game?.rival ?? '', away: game?.away ?? false });
  const save = (x: Matchup | null) => { onChange(putGames(franchise, { [date]: x })); setOpen(false); setPick(x ?? { rival: '', away: false }); };
  if (!open) return <button className="dp-add" onClick={() => setOpen(true)}>{game ? t('Cambiar o quitar el partido') : `+ ${t('Añadir partido este día')}`}</button>;
  return (
    <div className="dp-form">
      <MatchupPick franchise={franchise} {...pick} onChange={setPick} />
      <button className="primary" disabled={!pick.rival} onClick={() => save(pick)}>{t('Guardar')}</button>
      {game && <button onClick={() => save(null)}>{t('Quitar')}</button>}
      <button onClick={() => setOpen(false)}>{t('Cancelar')}</button>
    </div>
  );
}
