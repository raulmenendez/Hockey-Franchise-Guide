import { useMemo } from 'react';
import { goalText, type Verdict } from '../board';
import { t } from '../i18n';
import { leagueStory } from '../leagueStory';
import { playoffsStart } from '../playoffs';
import { OPENING_DAY, type Schedule } from '../schedule';
import type { SeasonView } from '../seasonView';
import type { Storyline } from '../storylines';
import type { Franchise, GoalId, Rec } from '../types';
import { BoardCard, VerdictCard } from './Board';
import { Item } from './LeagueStories';
import { StorylineCards } from './Storylines';

/** Your own season, apart from the news of the league: what the board thinks of it and the stories that go on. */
export default function YourTeam({ franchise, schedule, rows, ovrs, view, stories, verdict, expected, onGoal, onStory }: {
  franchise: Franchise; schedule: Schedule; /** Your standings today */ rows?: Record<string, Rec>; ovrs: Record<string, number>; view: SeasonView;
  /** The ones of your season that go on */ stories: Storyline[]; /** What the board says of the season, once it is over */ verdict?: Verdict; /** The goal it expects from the next one */ expected?: GoalId;
  onGoal: () => void; onStory: (id: string) => void;
}) {
  const playoffs = (franchise.currentDate ?? OPENING_DAY) >= playoffsStart(franchise.season);
  // With a goal, the board already says how your team is doing; in the playoffs, the series do.
  const mine = useMemo(() => (franchise.goal || playoffs ? undefined : leagueStory(franchise, schedule, rows, ovrs).mine), [franchise, schedule, rows, ovrs, playoffs]);
  return (
    <div className="ls">
      {verdict ? <VerdictCard season={franchise.season} verdict={verdict} next={expected} /> : !playoffs && <BoardCard view={view} onGoal={onGoal} />}
      {/* The games are over but not the season: the board waits to see how it ends. */}
      {!verdict && playoffs && franchise.goal && (
        <section className="st-card bd-card ls-mine">
          <div className="bd-top"><h2 className="sectiontitle">{t('La directiva')}</h2><small>{t('Objetivo: {goal}', { goal: goalText(franchise.goal.id).short })}</small></div>
          <h3>{t('El veredicto, cuando acabe tu temporada')}</h3>
          <p>{t('Saldrá aquí en cuanto el cuadro de playoffs diga hasta dónde has llegado.')}</p>
        </section>
      )}
      {mine && <section className="st-card"><h2 className="sectiontitle">{t('Cómo vas')}</h2><Item franchise={franchise} story={mine} /></section>}
      <StorylineCards list={stories} over={playoffs} onOpen={onStory} />
      {!stories.length && <p className="st-note">{playoffs ? t('Esta temporada no ha dejado ninguna trama.') : t('Aquí saldrán también las tramas de tu temporada: rachas, traspasos y rivales que se te atragantan.')}</p>}
    </div>
  );
}
