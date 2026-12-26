import { STATS, statNumber } from '../gameStats';
import { t } from '../i18n';
import { nickname, type LeagueTeam } from '../league';
import type { GameStats } from '../types';
import TeamBadge from './TeamBadge';

/** The team stats of a game you played, yours on the left: the better one stands out, with a bar that splits what both add up to. */
export default function GameStatsCard({ stats, me, rival, rivalAbbr, ca, cb }: { stats: GameStats; me: LeagueTeam; rival?: LeagueTeam; rivalAbbr: string; ca: string; cb: string }) {
  return (
    <section className="card gs-card" aria-label={t('Estadísticas del partido')}>
      <h3 className="sectiontitle">{t('Estadísticas del partido')}</h3>
      <div className="rg-teams">
        <span><TeamBadge team={me} size="sm" /><b>{nickname(me)}</b></span>
        <span><TeamBadge team={rival} size="sm" /><b>{rival ? nickname(rival) : rivalAbbr}</b></span>
      </div>
      {STATS.filter((s) => stats[s.key]).map((s) => {
        const [a, b] = stats[s.key]!;
        const [x, y] = [a, b].map((v) => (v ? statNumber(s.format, v) : NaN));
        const best = x === y || Number.isNaN(x + y) ? 0 : (x > y) === !s.less ? 1 : -1;
        return (
          <div key={s.key} className="gs-row">
            <div><b className={best > 0 ? 'top' : ''}>{a || '–'}</b><small>{t(s.label)}</small><b className={best < 0 ? 'top' : ''}>{b || '–'}</b></div>
            {x + y > 0 && <div className="rg-bar" aria-hidden><i style={{ flexGrow: x, background: ca }} /><i style={{ flexGrow: y, background: cb }} /></div>}
          </div>
        );
      })}
    </section>
  );
}
