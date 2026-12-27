import { useState } from 'react';
import { t } from '../i18n';
import { leaderStat, leadersNote, leadersRead, placesIn } from '../leaders';
import { myTeam, nickname, teamByAbbr } from '../league';
import { shortDate } from '../schedule';
import type { Franchise, LeaderStat } from '../types';
import TeamBadge from './TeamBadge';

/** The ten best of your league in each stat you have read, with your players marked. */
export default function LeagueLeaders({ franchise }: { franchise: Franchise }) {
  const stats = leadersRead(franchise);
  const [picked, setPicked] = useState<LeaderStat>('points');
  const stat = stats.find((s) => s.key === picked) ?? stats[0];
  if (!stat) return null;
  const { rows, date } = franchise.leaders![stat.key]!;
  const me = myTeam(franchise)?.abbr;
  const places = placesIn(rows);
  const note = leadersNote(franchise, rows);
  return (
    <section className="st-card">
      <h2 className="sectiontitle">{t('Líderes de la liga')}</h2>
      {stats.length > 1 && (
        <div className="ld-stats" role="group" aria-label={t('Estadística')}>
          {stats.map((s) => <button key={s.key} aria-pressed={s === stat} className={s === stat ? 'on' : ''} onClick={() => setPicked(s.key)}>{t(s.label)}</button>)}
        </div>
      )}
      {note && <p className="ld-note">{note}</p>}
      <table className="st-table ld-table">
        <thead><tr><th className="c">#</th><th className="l">{t('Jugador')}</th><th>{t('PJ')}</th><th title={t(stat.label)}>{t(leaderStat(stat.key).short)}</th></tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const team = teamByAbbr(franchise, r.team);
            return (
              <tr key={i} className={r.team === me ? 'me' : ''}>
                <td className="c pl">{places[i]}</td>
                <td className="st-team"><div><TeamBadge team={team} size="sm" /><span>{r.name}<small>{team ? nickname(team) : r.team}</small></span></div></td>
                <td>{r.gp}</td>
                <td className="b">{r.value}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {date && <p className="st-note">{t('Leídos el {date} de tu partida.', { date: shortDate(date) })}</p>}
    </section>
  );
}
