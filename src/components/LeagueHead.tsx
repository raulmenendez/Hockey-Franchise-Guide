import { useMemo } from 'react';
import type { Franchise } from '../types';
import { myTeam, teamsOf } from '../league';
import { useLeagueLogo } from '../leagueLogo';
import { useLogos } from '../logos';
import { useSchedule } from '../mySchedule';
import { linesOf } from '../playoffs';
import { byPts, leaguesOf, realLines, resultDays } from '../realLeague';
import { saveRows } from '../saveStandings';
import { OPENING_DAY, seasonName, shortDate, wlo } from '../schedule';
import { t } from '../i18n';
import LeagueHero, { type LeagueFact } from './LeagueHero';

/** Cover of your league or of the real one up to your day, with who leads each conference and your team; nothing without the logo of the league. */
export default function LeagueHead({ franchise, world }: { franchise: Franchise; world: 'mine' | 'real' }) {
  const logo = useLeagueLogo();
  const logos = useLogos();
  const schedule = useSchedule(franchise);
  const me = myTeam(franchise);
  const day = franchise.currentDate ?? OPENING_DAY;
  const real = world === 'real';
  const lines = useMemo(() => {
    if (real) return schedule ? realLines(schedule, day) : [];
    return linesOf(schedule && me ? saveRows(franchise, schedule[me.abbr] ?? []) : franchise.saveStandings?.rows);
  }, [real, franchise, schedule, me, day]);
  if (!logo) return null;

  const teams = teamsOf(franchise);
  const facts = leaguesOf(franchise).flatMap((league) => {
    const table = lines.filter((x) => teams.find((y) => y.abbr === x.abbr)?.league === league).sort(byPts);
    if (!table.some((x) => x.w + x.l > 0)) return [];
    return table.flatMap((x, i): (LeagueFact & { mine: boolean })[] => {
      const team = teams.find((y) => y.abbr === x.abbr)!;
      const mine = x.abbr === me?.abbr;
      if (i > 0 && !mine) return [];
      return [{ id: x.abbr, label: t(PLACE[league] ?? '{n}.º', { n: i + 1 }), value: wlo(x), logo: logos[x.abbr], abbr: x.abbr, color: team.color ?? '#555', mine: mine && i > 0 }];
    });
  }).sort((a, b) => Number(a.mine) - Number(b.mine)); // Yours goes last, unless it leads
  const played = real && schedule ? resultDays(schedule).filter((d) => d < day).pop() : undefined;
  const season = seasonName(franchise.season);
  return (
    <LeagueHero logo={logo} real={real} facts={facts} title={real ? t('Liga real') : t('Tu liga')}
      eyebrow={`${real ? t('Temporada') : t('Tu partida')} ${real ? '' : '· '}${season}`}
      text={!real ? shortDate(day) : played ? t('Hasta el {date}', { date: shortDate(played) }) : schedule ? t('Sin empezar') : ''} />
  );
}

const PLACE: Record<string, string> = { 'Conferencia Este': '{n}.º Este', 'Conferencia Oeste': '{n}.º Oeste' };
