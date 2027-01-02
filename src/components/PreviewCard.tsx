import type { ReactNode } from 'react';
import { t } from '../i18n';
import type { LeagueTeam } from '../league';
import { PREVIEW_STATS, placeText } from '../preview';
import type { GamePreview } from '../types';
import { DuelColors, DuelFacts, DuelLines, DuelTeams } from './DuelArt';
import { DuelPart, teamName } from './PreviewDuels';

/** What your save says about both teams before the game, yours on the left: their numbers with their place in the league, their leaders and their last meeting. */
export default function PreviewCard({ preview, me, rival, rivalAbbr, ca, cb, photo }: {
  preview?: GamePreview; me: LeagueTeam; rival?: LeagueTeam; rivalAbbr: string; ca: string; cb: string; photo: ReactNode;
}) {
  const lines = PREVIEW_STATS.flatMap((s) => {
    const pair = preview?.stats?.[s.key];
    if (!pair) return [];
    const [a, b] = pair.map((v) => parseFloat(v.value));
    const [ta, tb] = pair.map((v) => <>{v.value || '–'}{v.rank && <small>{placeText(v.rank)}</small>}</>);
    return [{ label: t(s.label), a: a || 0, b: b || 0, ta, tb, less: s.less, flat: Number.isNaN(a + b) }];
  });
  const best = ([a, b]: [number, number]) => (a === b ? undefined : a > b ? ('a' as const) : ('b' as const));
  const points = preview?.leaders?.map((l) => (l.points === undefined ? '–' : `${l.points} PTS`));
  const facts = preview ? [
    ...(preview.leaders ? [{ label: t('Líder en puntos'), a: preview.leaders[0].name || '–', b: preview.leaders[1].name || '–' }] : []),
    ...(points?.some((x) => x !== '–') ? [{ label: t('Puntos del líder'), a: points[0], b: points[1], best: best([preview.leaders![0].points ?? 0, preview.leaders![1].points ?? 0]) }] : []),
    ...(preview.record ? [{ label: t('Ganados entre los dos'), a: String(preview.record[0]), b: String(preview.record[1]), best: best(preview.record) }] : []),
    ...(preview.last ? [{ label: t('Último partido entre los dos'), a: String(preview.last[0]), b: String(preview.last[1]), best: best(preview.last) }] : []),
  ] : [];
  return (
    <DuelColors a={ca} b={cb}>
      <DuelPart title={t('Cómo llegan en tu partida')} foot={photo}>
        {!preview ? <p className="du-say">{t('Haz una foto a «Matchup» y a «Grudge Match», en el menú principal de tu partida, y aquí sale cómo llega cada equipo.')}</p> : <>
          <DuelTeams a={teamName(me)} b={teamName(rival, rivalAbbr)} />
          {lines.length > 0 && <DuelLines items={lines} />}
          {facts.length > 0 && <DuelFacts items={facts} />}
          {preview.star && <p className="du-say">{t('Primera estrella del último partido')}: <b>{preview.star.name}</b>{preview.star.team && ` (${preview.star.team})`}. {preview.star.stats.map((s) => `${s.label} ${s.value}`).join(' · ')}</p>}
        </>}
      </DuelPart>
    </DuelColors>
  );
}
