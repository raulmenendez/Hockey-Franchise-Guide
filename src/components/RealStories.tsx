import { useMemo } from 'react';
import { MIN_GAMES } from '../headline';
import { t } from '../i18n';
import { myTeam } from '../league';
import { useLeaders } from '../realGame';
import { gameDays } from '../realLeague';
import { realLeagueStory } from '../realStory';
import { shortDate, type Schedule } from '../schedule';
import type { Franchise, Rec } from '../types';
import DivisionTracks from './DivisionTracks';
import { Lead, Races, StoryRow, Strongest } from './LeagueStories';
import { RosterBox, RosterHead } from './RosterArt';

/** The front page of the real league, up to the day your save is on. */
export default function RealStories({ franchise, schedule, day, mine, onPower }: {
  franchise: Franchise; schedule: Schedule; /** Last day with results before yours */ day: string; /** Standings of your save */ mine?: Record<string, Rec>; onPower: () => void;
}) {
  const leaders = useLeaders();
  const page = useMemo(() => realLeagueStory(franchise, schedule, day, leaders, mine), [franchise, schedule, day, leaders, mine]);
  const over = useMemo(() => gameDays(schedule).pop()! <= day, [schedule, day]);
  const { lead, mine: own, more, power, races, tracks, since, young } = page;
  const notes = [
    young && t('Las historias de toda la liga empiezan cuando cada equipo lleva {n} partidos.', { n: MIN_GAMES }),
    since && t('Las flechas comparan con el power ranking del {date}.', { date: shortDate(since) }),
    t('Liga real hasta el {date}', { date: shortDate(day) }) + '.',
  ].filter(Boolean);
  return (
    <div className="stories rt-stack tight">
      {lead && <Lead franchise={franchise} story={lead} label={over ? t('Así acabó la temporada regular') : undefined} />}
      {own && <><RosterHead title={t('Tu equipo en la vida real')} /><RosterBox><ul><StoryRow franchise={franchise} story={own} /></ul></RosterBox></>}
      {more.length > 0 && <><RosterHead title={t('Más historias')} /><RosterBox><ul>{more.map((s) => <StoryRow key={s.abbr} franchise={franchise} story={s} />)}</ul></RosterBox></>}
      <Strongest franchise={franchise} rows={power} onPower={onPower} />
      <Races franchise={franchise} races={races} />
      {tracks.length > 0 && <DivisionTracks franchise={franchise} tracks={tracks} me={myTeam(franchise)?.abbr} hint={t('Puesto en la división a lo largo de la temporada. Toca un equipo para seguirlo.')} />}
      <p className="st-note">{notes.join(' ')}</p>
    </div>
  );
}
