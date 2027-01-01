import { useState } from 'react';
import { t } from '../i18n';
import { leadersNote, leadersRead, placesIn } from '../leaders';
import { myTeam } from '../league';
import { shortDate } from '../schedule';
import type { Franchise, LeaderStat } from '../types';
import { useTableTeam } from '../tableTeam';
import { RosterBox, RosterHead, RosterPick } from './RosterArt';

/** The ten best of your league in each stat you have read, with your players marked. */
export default function LeagueLeaders({ franchise }: { franchise: Franchise }) {
  const stats = leadersRead(franchise);
  const [picked, setPicked] = useState<LeaderStat>('points');
  const art = useTableTeam(franchise);
  const stat = stats.find((s) => s.key === picked) ?? stats[0];
  if (!stat) return null;
  const { rows, date } = franchise.leaders![stat.key]!;
  const me = myTeam(franchise)?.abbr;
  const places = placesIn(rows);
  const note = leadersNote(franchise, rows);
  return (
    <section>
      <RosterHead title={t('Líderes de la liga')} />
      {stats.length > 1 && (
        <div className="rt-chips" role="group" aria-label={t('Estadística')}>
          {stats.map((s) => <button key={s.key} aria-pressed={s === stat} onClick={() => setPicked(s.key)}>{t(s.label)}</button>)}
        </div>
      )}
      <RosterBox>
        {note && <p className="rt-why">{note}</p>}
        <ol>
          {rows.map((r, i) => (
            <RosterPick key={i} team={art(r.team)} title={art(r.team).name} num={places[i]} name={<>{r.name}{r.team === me && <i className="rt-flag">{t('De tu equipo')}</i>}</>} sub={`${art(r.team).name} · ${t('{n} PJ', { n: r.gp })}`} action={<strong title={t(stat.label)}>{r.value}</strong>} />
          ))}
        </ol>
      </RosterBox>
      {date && <p className="st-note">{t('Leídos el {date} de tu partida.', { date: shortDate(date) })}</p>}
    </section>
  );
}
