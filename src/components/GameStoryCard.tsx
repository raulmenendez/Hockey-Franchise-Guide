import { ChevronDown, Star } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { t } from '../i18n';
import type { GameReport } from '../gameReport';
import type { GameStory, TeamStory } from '../gameStory';
import { teamByAbbr } from '../league';
import type { SeriesNews } from '../seriesStory';
import type { SpecialGame } from '../special';
import { won } from '../schedule';
import type { Franchise, Score } from '../types';
import type { NewsPart } from '../board';
import type { StoryNews } from '../storylines';
import { MoodBar } from './Board';
import RivalStrip from './RivalStrip';
import TeamBadge from './TeamBadge';

/** The last results of a team, oldest first. */
function Last({ list, real, label }: { list: Score[]; real?: boolean; label?: string }) {
  if (!list.length) return null;
  return (
    <div className="nw-last">
      <span>{label ?? (real ? t('Últimos {n} en la vida real', { n: list.length }) : t('Últimos {n}', { n: list.length }))}</span>
      {list.map((r, i) => {
        const [cls, letter, name] = won(r) ? ['w', t('G'), t('Victoria')] : r[2] ? ['o', t('PP'), t('Derrota en la prórroga')] : ['l', t('P'), t('Derrota')];
        return <i key={i} className={cls} title={`${name} ${r[0]}-${r[1]}`}><span aria-hidden>{letter}</span><span className="sr-only">{name}</span></i>;
      })}
    </div>
  );
}

function Side({ story }: { story: TeamStory }) {
  return (
    <div className="nw-team">
      <div className="nw-head"><TeamBadge team={story.team} size="sm" /><h4>{story.title}</h4></div>
      <Last list={story.last} real={story.real} />
      {story.text && <p>{story.text}</p>}
    </div>
  );
}

/** What makes the game more than another one, ahead of the rest of the news. */
function SpecialPart({ special }: { special?: SpecialGame }) {
  if (!special) return null;
  return (
    <div className="nw-special">
      <small><Star size={14} aria-hidden />{t('Partido especial')}</small>
      <h4>{special.title}</h4>
      {special.text && <p>{special.text}</p>}
    </div>
  );
}

/** What the game means for the stories of your season and for the board. */
export interface SeasonNews { story?: StoryNews; board?: NewsPart }
function SeasonParts({ news }: { news?: SeasonNews }) {
  return (
    <>
      {news?.story && <div className="nw-part"><small>{news.story.label}</small><h4>{news.story.title}</h4><p>{news.story.text}</p></div>}
      {news?.board && <div className="nw-part"><small>{news.board.label}</small><h4>{news.board.title}</h4>{news.board.mood && <MoodBar mood={news.board.mood} />}<p>{news.board.text}</p></div>}
    </>
  );
}

const readFolded = (key: string) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };

/** A piece of news about a game. It stays folded on this device, under `foldKey`, if you fold it. */
function NewsCard({ title, foldKey, lead, children }: { title: string; foldKey: string; lead?: string; children: ReactNode }) {
  const [folded, setFolded] = useState(() => readFolded(foldKey));
  const toggle = () => {
    setFolded(!folded);
    try { localStorage.setItem(foldKey, folded ? '0' : '1'); } catch { /* storage full: it folds for now */ }
  };
  return (
    <section className={`card nw-card ${folded ? 'folded' : ''}`} aria-label={title}>
      <button type="button" className="nw-fold" onClick={toggle} aria-expanded={!folded}>
        <span className="sectiontitle">{title}</span>
        <small>{folded ? t('Desplegar') : t('Plegar')}</small><ChevronDown size={18} aria-hidden />
      </button>
      {!folded && <>{lead && <p className="nw-lead">{lead}</p>}{children}</>}
    </section>
  );
}

/** The preview of a game as news: an opening and how each team comes into it, yours first. */
export default function GameStoryCard({ story, special, news }: { story: GameStory; special?: SpecialGame; news?: SeasonNews }) {
  return (
    <NewsCard title={t('La previa')} foldKey="hfg-story-folded" lead={story.lead}>
      <SpecialPart special={special} />
      <SeasonParts news={news} />
      <div className="nw-teams"><Side story={story.me} /><Side story={story.rival} /></div>
      {story.missing && <p className="small-print muted">{t('Con fotos de la clasificación y de los resultados de la liga, la previa cuenta mejor cómo va el rival en tu partida.')}</p>}
    </NewsCard>
  );
}

/** The report of a game you played: what happened, how the goals came, what it leaves and what comes next. */
export function GameReportCard({ franchise, report, special, news }: { franchise: Franchise; report: GameReport; special?: SpecialGame; news?: SeasonNews }) {
  return (
    <NewsCard title={t('La crónica')} foldKey="hfg-report-folded" lead={report.lead}>
      <SpecialPart special={special} />
      <SeasonParts news={news} />
      <div className="nw-teams">
        {report.parts.map((p, i, all) => (
          <div key={p.title} className={`nw-team ${i === all.length - 1 && i % 2 === 0 ? 'nw-wide' : ''}`}>
            <div className="nw-head"><h4>{p.title}</h4></div>
            {p.last ? <Last list={p.last} /> : null}
            {p.next && <div className="nw-next" aria-label={t('Próximos rivales')}><RivalStrip franchise={franchise} games={p.next} /></div>}
            <p>{p.text}</p>
          </div>
        ))}
      </div>
    </NewsCard>
  );
}

/** What a game leaves for your season, when there are no stats to tell the game itself. */
export function SeasonNewsCard({ news }: { news: SeasonNews }) {
  return <NewsCard title={t('Lo que deja el partido')} foldKey="hfg-report-folded"><SeasonParts news={news} /></NewsCard>;
}

/** The news of a playoff game: how the series stands and who may come next. */
export function SeriesNewsCard({ franchise, news, report }: { franchise: Franchise; news: SeriesNews; /** The game is played */ report: boolean }) {
  return (
    <NewsCard title={report ? t('La crónica') : t('La previa')} foldKey={report ? 'hfg-report-folded' : 'hfg-story-folded'} lead={news.lead}>
      <div className="nw-teams">
        {news.parts.map((p, i, all) => (
          <div key={p.title} className={`nw-team ${i === all.length - 1 && i % 2 === 0 ? 'nw-wide' : ''}`}>
            <div className="nw-head">{p.teams?.slice(0, 2).map((abbr) => <TeamBadge key={abbr} team={teamByAbbr(franchise, abbr)} size="sm" />)}<h4>{p.title}</h4></div>
            {p.series && <Last list={p.series} label={t('Los partidos')} />}
            {p.text && <p>{p.text}</p>}
          </div>
        ))}
      </div>
    </NewsCard>
  );
}
