import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { teamOvrs } from '../advisor';
import { expectedGoal, rosterRank, verdictOf } from '../board';
import { myOutcome } from '../history';
import { t } from '../i18n';
import { myTeam, nickname, teamByAbbr } from '../league';
import { leagueStory } from '../leagueStory';
import { playoffsStart } from '../playoffs';
import { OPENING_DAY, type Game, type Schedule } from '../schedule';
import { seasonView } from '../seasonView';
import { storylines } from '../storylines';
import type { Franchise, Rec } from '../types';
import { BoardCard, BoardWaits, GoalPage, VerdictCard } from './Board';
import { StoryRow } from './LeagueStories';
import { RosterBox, RosterHead, RosterNums } from './RosterArt';
import { StorylineCards } from './Storylines';
import { useTableTeam } from '../tableTeam';
import TeamPlay, { useTeamNums } from './TeamPlay';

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
  const art = useTableTeam(franchise);
  const nums = useTeamNums(franchise, games, me && rows?.[me.abbr]);
  if (!view || !me) return null;

  if (choosing) return <div className="ag-full yt" ref={top}><GoalPage view={view} ovrs={ovrs} onChange={onChange} onBack={() => setChoosing(false)} /></div>;
  return (
    <div className="ag-full yt" ref={top}>
      <div className="ui-tabs" role="tablist" aria-label={t('Tu equipo')}>
        {PARTS.map((x) => <button key={x} role="tab" aria-selected={part === x} onClick={() => setPart(x)}>{t(PART_LABEL[x])}</button>)}
      </div>
      {part === 'goal' && (
        <div className="rt-stack tight">
          {verdict ? <VerdictCard season={franchise.season} team={art(me.abbr)} verdict={verdict} nums={nums} next={expectedGoal(rosterRank(franchise, ovrs))} />
            : !playoffs ? <BoardCard view={view} nums={nums} onGoal={() => setChoosing(true)} />
            : franchise.goal ? <BoardWaits view={view} goal={franchise.goal.id} nums={nums} />
            : (
              <>
                {nums.length > 0 && <RosterBox><RosterNums items={nums} /></RosterBox>}
                <p className="st-note">{t('Esta temporada la jugaste sin objetivo. Podrás elegir uno al empezar la próxima.')}</p>
              </>
            )}
          {mine && <><RosterHead title={t('Cómo vas')} /><RosterBox><ul><StoryRow franchise={franchise} story={mine} /></ul></RosterBox></>}
        </div>
      )}
      {part === 'stories' && (
        <div>
          <StorylineCards view={view} list={stories} over={playoffs} />
          {!stories.length && <p className="st-note">{playoffs ? t('Esta temporada no ha dejado ninguna trama.') : t('Aquí saldrán las tramas de tu temporada: rachas, traspasos y rivales que se te atragantan.')}</p>}
        </div>
      )}
      {part === 'play' && <TeamPlay franchise={franchise} games={games} nums={nums} onAdd={onAdd} />}
    </div>
  );
}
