import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { teamOvrs } from '../advisor';
import { expectedGoal, goalText, rosterRank, verdictOf } from '../board';
import { myOutcome } from '../history';
import { t } from '../i18n';
import { myTeam, nickname, teamByAbbr } from '../league';
import { leagueStory } from '../leagueStory';
import { playoffsStart } from '../playoffs';
import { OPENING_DAY, type Game, type Schedule } from '../schedule';
import { seasonView } from '../seasonView';
import { storylines } from '../storylines';
import type { Franchise, Rec } from '../types';
import { BoardCard, GoalPage, VerdictCard } from './Board';
import { Item } from './LeagueStories';
import { StorylineCards } from './Storylines';
import TeamPlay, { PlayTiles } from './TeamPlay';

type Part = 'goal' | 'stories' | 'play';
const PARTS: Part[] = ['goal', 'stories', 'play'];
const PART_LABEL: Record<Part, string> = { goal: 'Objetivo', stories: 'Tramas', play: 'Tu juego' };

/** Agenda → Tu equipo: your own season, apart from the news of the league. What the board thinks of it, the stories that go on and how you play. */
export default function YourTeam({ franchise, schedule, rows, games, onChange, onAdd }: {
  franchise: Franchise; schedule: Schedule; /** Your standings today */ rows?: Record<string, Rec>; /** Your schedule */ games: Game[]; onChange: (f: Franchise) => void; /** Goes to where games are noted */ onAdd: () => void;
}) {
  const [part, setPart] = useState<Part>('goal');
  // Choosing the goal opens in place of the rest.
  const [choosing, setChoosing] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const was = useRef(choosing);
  useLayoutEffect(() => { if (was.current !== choosing) top.current?.scrollIntoView({ block: 'start' }); was.current = choosing; }, [choosing]);

  const playoffs = (franchise.currentDate ?? OPENING_DAY) >= playoffsStart(franchise.season);
  const ovrs = useMemo(() => teamOvrs(franchise), [franchise]);
  const view = useMemo(() => seasonView(franchise, schedule, rows), [franchise, schedule, rows]);
  const stories = useMemo(() => (view ? storylines(view) : []), [view]);
  const verdict = useMemo(() => {
    if (!view || !franchise.goal || !playoffs) return undefined;
    const outcome = myOutcome(franchise, schedule), rival = outcome.rival && teamByAbbr(franchise, outcome.rival);
    return verdictOf(view, franchise.goal, outcome, rival ? nickname(rival) : undefined);
  }, [view, schedule, franchise, playoffs]);
  // With a goal, the board already says how your team is doing; in the playoffs, the series do.
  const mine = useMemo(() => (franchise.goal || playoffs ? undefined : leagueStory(franchise, schedule, rows, ovrs).mine), [franchise, schedule, rows, ovrs, playoffs]);
  const me = myTeam(franchise);
  if (!view || !me) return null;

  if (choosing) return <div className="ag-full yt" ref={top}><GoalPage view={view} ovrs={ovrs} onChange={onChange} onBack={() => setChoosing(false)} /></div>;
  const tiles = <PlayTiles franchise={franchise} games={games} row={rows?.[me.abbr]} />;
  return (
    <div className="ag-full yt" ref={top}>
      <div className="st-modes" role="tablist" aria-label={t('Tu equipo')}>
        {PARTS.map((x) => <button key={x} role="tab" aria-selected={part === x} className={part === x ? 'on' : ''} onClick={() => setPart(x)}>{t(PART_LABEL[x])}</button>)}
      </div>
      {part === 'goal' && (
        <>
          {tiles}
          <div className="ls">
            {verdict ? <VerdictCard season={franchise.season} verdict={verdict} next={expectedGoal(rosterRank(franchise, ovrs))} /> : !playoffs && <BoardCard view={view} onGoal={() => setChoosing(true)} />}
            {/* The games are over but not the season: the board waits to see how it ends. */}
            {!verdict && playoffs && franchise.goal && (
              <section className="st-card bd-card ls-mine">
                <div className="bd-top"><h2 className="sectiontitle">{t('La directiva')}</h2><small>{t('Objetivo: {goal}', { goal: goalText(franchise.goal.id).short })}</small></div>
                <h3>{t('El veredicto, cuando acabe tu temporada')}</h3>
                <p>{t('Saldrá aquí en cuanto el cuadro de playoffs diga hasta dónde has llegado.')}</p>
              </section>
            )}
            {playoffs && !franchise.goal && <p className="st-note">{t('Esta temporada la jugaste sin objetivo. Podrás elegir uno al empezar la próxima.')}</p>}
            {mine && <section className="st-card"><h2 className="sectiontitle">{t('Cómo vas')}</h2><Item franchise={franchise} story={mine} /></section>}
          </div>
        </>
      )}
      {part === 'stories' && (
        <div className="ls">
          <StorylineCards view={view} list={stories} over={playoffs} />
          {!stories.length && <p className="st-note">{playoffs ? t('Esta temporada no ha dejado ninguna trama.') : t('Aquí saldrán las tramas de tu temporada: rachas, traspasos y rivales que se te atragantan.')}</p>}
        </div>
      )}
      {part === 'play' && <>{tiles}<TeamPlay franchise={franchise} games={games} onAdd={onAdd} /></>}
    </div>
  );
}
