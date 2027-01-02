import { STATS, statNumber } from '../gameStats';
import { t } from '../i18n';
import type { LeagueTeam } from '../league';
import type { GameStats } from '../types';
import { DuelColors, DuelLines, DuelTeams } from './DuelArt';
import { DuelPart, teamName } from './PreviewDuels';

/** The team stats of a game you played, yours on the left: the better one on its colour, with a bar that splits what both add up to. */
export default function GameStatsCard({ stats, me, rival, rivalAbbr, ca, cb }: { stats: GameStats; me: LeagueTeam; rival?: LeagueTeam; rivalAbbr: string; ca: string; cb: string }) {
  return (
    <DuelColors a={ca} b={cb}>
      <DuelPart title={t('Estadísticas del partido')}>
        <DuelTeams a={teamName(me)} b={teamName(rival, rivalAbbr)} />
        <DuelLines items={STATS.flatMap((s) => {
          const pair = stats[s.key];
          if (!pair) return [];
          const [a, b] = pair.map((v) => (v ? statNumber(s.format, v) : NaN));
          return [{ label: t(s.label), a: a || 0, b: b || 0, ta: pair[0] || '–', tb: pair[1] || '–', less: s.less, flat: Number.isNaN(a + b) }];
        })} />
      </DuelPart>
    </DuelColors>
  );
}
