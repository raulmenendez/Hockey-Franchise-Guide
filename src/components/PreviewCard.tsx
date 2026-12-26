import type { ReactNode } from 'react';
import { t } from '../i18n';
import { nickname, type LeagueTeam } from '../league';
import { PREVIEW_STATS, placeText } from '../preview';
import type { GamePreview } from '../types';
import TeamBadge from './TeamBadge';

/** What your save says about both teams before the game, yours on the left: their numbers with their place in the league, their leaders and their last meeting. */
export default function PreviewCard({ preview, me, rival, rivalAbbr, ca, cb, photo }: {
  preview?: GamePreview; me: LeagueTeam; rival?: LeagueTeam; rivalAbbr: string; ca: string; cb: string; photo: ReactNode;
}) {
  const row = (label: string, a: ReactNode, b: ReactNode, best = 0, name = '') => (
    <div><b className={`${name} ${best > 0 ? 'top' : ''}`}>{a}</b><small>{label}</small><b className={`${name} ${best < 0 ? 'top' : ''}`}>{b}</b></div>
  );
  return (
    <section className="card gs-card pv-card" aria-label={t('Cómo llegan en tu partida')}>
      <div className="sectionhead"><h3 className="sectiontitle">{t('Cómo llegan en tu partida')}</h3>{photo}</div>
      {!preview ? <p className="small-print muted">{t('Haz una foto a «Matchup» y a «Grudge Match», en el menú principal de tu partida, y aquí sale cómo llega cada equipo.')}</p> : <>
        <div className="rg-teams">
          <span><TeamBadge team={me} size="sm" /><b>{nickname(me)}</b></span>
          <span><TeamBadge team={rival} size="sm" /><b>{rival ? nickname(rival) : rivalAbbr}</b></span>
        </div>
        {PREVIEW_STATS.filter((s) => preview.stats?.[s.key]).map((s) => {
          const pair = preview.stats![s.key]!;
          const [x, y] = pair.map((v) => parseFloat(v.value));
          const best = x === y || Number.isNaN(x + y) ? 0 : (x > y) === !s.less ? 1 : -1;
          const [a, b] = pair.map((v) => <>{v.value || '–'}{v.rank && <small className="pv-rank">{placeText(v.rank)}</small>}</>);
          return (
            <div key={s.key} className="gs-row">
              {row(t(s.label), a, b, best)}
              {x + y > 0 && <div className="rg-bar" aria-hidden><i style={{ flexGrow: x, background: ca }} /><i style={{ flexGrow: y, background: cb }} /></div>}
            </div>
          );
        })}
        {preview.leaders && (() => {
          const [a, b] = preview.leaders.map((l) => <>{l.name || '–'}{l.points !== undefined && <small className="pv-rank">{l.points} PTS</small>}</>);
          return <div className="gs-row">{row(t('Líder en puntos'), a, b, 0, 'pv-name')}</div>;
        })()}
        {preview.record && <div className="gs-row">{row(t('Ganados entre los dos'), ...preview.record, preview.record[0] - preview.record[1])}</div>}
        {preview.last && <div className="gs-row">{row(t('Último partido entre los dos'), ...preview.last, preview.last[0] - preview.last[1])}</div>}
        {preview.star && <p className="pv-star">{t('Primera estrella del último partido')}: <b>{preview.star.name}</b>{preview.star.team && ` (${preview.star.team})`}<small>{preview.star.stats.map((s) => `${s.label} ${s.value}`).join(' · ')}</small></p>}
      </>}
    </section>
  );
}
