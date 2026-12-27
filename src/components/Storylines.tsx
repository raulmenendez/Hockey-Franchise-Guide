import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { t } from '../i18n';
import { addDays, shortDate } from '../schedule';
import { standingIn, type SeasonView } from '../seasonView';
import type { Storyline } from '../storylines';
import { Signs } from './Board';

/** Closed stories shown before unfolding the rest. */
const CLOSED = 2;

const span = (from: string, to?: string) => (to && to !== from ? `${shortDate(from)} – ${shortDate(to)}` : shortDate(from));
const chapters = (n: number) => (n === 1 ? t('1 capítulo') : t('{n} capítulos', { n }));

/** The stories of your season that last for weeks: the open ones and the ones that are over. */
export function StorylineCards({ list, over, onOpen }: { list: Storyline[]; /** The season is over */ over?: boolean; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const open = list.filter((s) => s.open), closed = list.filter((s) => !s.open);
  if (!list.length) return null;
  return (
    <>
      {open.length > 0 && <section className="st-card"><h2 className="sectiontitle">{t('Tramas abiertas')}</h2>{open.map((s) => <Row key={s.id} story={s} onOpen={onOpen} />)}</section>}
      {closed.length > 0 && (
        <section className="st-card">
          <h2 className="sectiontitle">{over ? t('Las tramas del año') : t('Tramas cerradas')}</h2>
          {(all ? closed : closed.slice(0, CLOSED)).map((s) => <Row key={s.id} story={s} onOpen={onOpen} />)}
          {closed.length > CLOSED && (
            <button className={`st-fold ${all ? 'open' : ''}`} aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? t('Ver solo las últimas') : t('Ver otras {n}', { n: closed.length - CLOSED })}<ChevronDown size={16} aria-hidden />
            </button>
          )}
        </section>
      )}
    </>
  );
}

function Row({ story, onOpen }: { story: Storyline; onOpen: (id: string) => void }) {
  return (
    <button type="button" className="sl-row" onClick={() => onOpen(story.id)}>
      <span className="sl-head"><b>{story.title}</b><small>{story.open ? chapters(story.chapters.length) : span(story.from, story.to)}<ChevronRight size={14} aria-hidden /></small></span>
      <span className="sl-text">{story.text}</span>
      {story.next && <span className="sl-next">{story.next}</span>}
    </button>
  );
}

/** One story in full, in place of the league. */
export function StorylinePage({ view, story, onBack }: { view: SeasonView; story: Storyline; onBack: () => void }) {
  return (
    <div className="hw standings-page bd-page">
      <button type="button" className="gd-back" onClick={onBack}><ChevronLeft size={16} aria-hidden />{t('Historias')}</button>
      <small>{story.open ? t('Trama abierta') : t('Trama cerrada')} · {chapters(story.chapters.length)}</small>
      <h1>{story.title}</h1>
      <p>{story.text}</p>
      {story.kind === 'slump' && <PlaceChart view={view} story={story} />}
      <section className="st-card">
        <h2 className="sectiontitle">{t('Capítulos')}</h2>
        <ol className="sl-chapters">
          {story.chapters.map((c, i) => <li key={i} className={c.tone}><small>{span(c.date, c.to)}</small><h3>{c.title}</h3><p>{c.text}</p></li>)}
          {story.next && <li className="next"><h3>{t('Continuará')}</h3><p>{story.next}.</p></li>}
        </ol>
      </section>
      {story.ends.length > 0 && <section className="st-card"><h2 className="sectiontitle">{t('Cómo puede acabar')}</h2><Signs list={story.ends} /></section>}
    </div>
  );
}

/** Days before the story the chart starts at, to see where it came from. */
const LEAD_IN = 45;
const W = 360, H = 150, LEFT = 34, RIGHT = 38, TOP = 14, BOTTOM = 28;

/** Your place in the conference in every standings you read around the story. */
function PlaceChart({ view, story }: { view: SeasonView; story: Storyline }) {
  const list = view.tables.filter((x) => x.date >= addDays(story.from, -LEAD_IN) && (!story.to || x.date <= addDays(story.to, 3))).flatMap((x) => { const s = standingIn(view, x); return s ? [s] : []; });
  // The last standings of each day.
  const points = list.filter((s, i) => s.date !== list[i + 1]?.date);
  if (points.length < 3) return null;
  const at = (d: string) => new Date(`${d}T12:00:00`).getTime();
  const [first, last] = [points[0], points[points.length - 1]];
  const worst = Math.max(10, ...points.map((p) => p.rank));
  const x = (d: string) => LEFT + ((at(d) - at(first.date)) / (at(last.date) - at(first.date))) * (W - LEFT - RIGHT);
  const y = (rank: number) => TOP + ((rank - 1) / (worst - 1)) * (H - TOP - BOTTOM);
  const place = (n: number) => t('{n}.º', { n });
  const best = Math.min(...points.map((p) => p.rank));
  return (
    <section className="st-card">
      <h2 className="sectiontitle">{t('Tu puesto en la conferencia')}</h2>
      <svg className="sl-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={points.map((p) => `${shortDate(p.date)}: ${place(p.rank)}`).join(', ')}>
        <text x={0} y={y(best) + 4}>{place(best)}</text>
        <line x1={LEFT} x2={W - RIGHT} y1={y(8.5)} y2={y(8.5)} />
        <text x={0} y={y(8) + 4}>{place(8)}</text>
        <polyline points={points.map((p) => `${x(p.date)},${y(p.rank)}`).join(' ')} />
        {points.map((p) => <circle key={p.date} cx={x(p.date)} cy={y(p.rank)} r={p === last ? 5 : 3} className={p.inside ? 'in' : 'out'}><title>{`${shortDate(p.date)}: ${place(p.rank)}`}</title></circle>)}
        <text className="now" x={x(last.date) + 9} y={y(last.rank) + 4}>{place(last.rank)}</text>
        <text x={LEFT} y={H - 4}>{shortDate(first.date)}</text>
        <text x={W - RIGHT} y={H - 4} textAnchor="end">{shortDate(last.date)}</text>
      </svg>
      <p className="st-note">{t('Un punto por cada clasificación que has leído. En rojo, fuera de los playoffs.')}</p>
    </section>
  );
}
