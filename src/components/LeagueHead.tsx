import { type ComponentProps, useEffect, useMemo } from 'react';
import type { Franchise } from '../types';
import { WIDE_QUERY } from '../hooks/useMediaQuery';
import { myTeam, nickname, teamsOf } from '../league';
import { LEAGUE, useLeagueLogo } from '../leagueLogo';
import { useLogos } from '../logos';
import { useSchedule } from '../mySchedule';
import { linesOf } from '../playoffs';
import { byPts, leaguesOf, realLines, resultDays } from '../realLeague';
import { saveRows } from '../saveStandings';
import { OPENING_DAY, seasonName, shortDate, wlo } from '../schedule';
import { t } from '../i18n';
import LeagueHero, { type LeagueFact } from './LeagueHero';
import { TeamCrest, useHeroWatch } from './TeamHero';

/** Cover of your league or of the real one up to your day, with who leads each conference and your team; nothing without a logo to put on it. */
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
  const mine = !real && me;
  if (!mine && !logo) return null;

  const teams = teamsOf(franchise);
  const facts = leaguesOf(franchise).flatMap((league) => {
    const table = lines.filter((x) => teams.find((y) => y.abbr === x.abbr)?.league === league).sort(byPts);
    if (!table.some((x) => x.w + x.l > 0)) return [];
    return table.flatMap((x, i): (LeagueFact & { mine: boolean })[] => {
      const team = teams.find((y) => y.abbr === x.abbr)!;
      const mine = x.abbr === me?.abbr;
      if (i > 0 && !mine) return [];
      return [{ id: x.abbr, label: t(PLACE[league] ?? '{n}.º', { n: i + 1 }), value: wlo(x), logo: logos[x.abbr], abbr: x.abbr, color: team.color ?? '#555', color2: team.color2, name: nickname(team), mine: mine && i > 0 }];
    });
  }).sort((a, b) => Number(a.mine) - Number(b.mine)); // Yours goes last, unless it leads
  const played = real && schedule ? resultDays(schedule).filter((d) => d < day).pop() : undefined;
  const season = seasonName(franchise.season);
  return (
    <Cover art={mine ? <TeamCrest team={mine} /> : <img className="lgh-logo" src={logo!} alt={LEAGUE.name} draggable={false} />} real={real} facts={facts} title={real ? t('Liga real') : t('Tu liga')}
      eyebrow={`${real ? t('Temporada') : t('Tu partida')} ${real ? '' : '· '}${season}`}
      text={!real ? shortDate(day) : played ? t('Hasta el {date}', { date: shortDate(played) }) : schedule ? t('Sin empezar') : ''} />
  );
}

/** The cover, in line with the bar over it: the one of the real league also paints the status bar of the phone. */
function Cover(props: Omit<ComponentProps<typeof LeagueHero>, 'titleRef'>) {
  const title = useHeroWatch();
  const { real } = props;
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!real || !meta || window.matchMedia(WIDE_QUERY).matches) return;
    const before = meta.getAttribute('content') ?? '';
    meta.setAttribute('content', LEAGUE.color);
    return () => meta.setAttribute('content', before);
  }, [real]);
  return <LeagueHero {...props} titleRef={title} />;
}

const PLACE: Record<string, string> = { 'Conferencia Este': '{n}.º Este', 'Conferencia Oeste': '{n}.º Oeste' };
