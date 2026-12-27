import { Check, ChevronLeft, PenLine, Target } from 'lucide-react';
import { useState } from 'react';
import { GOALS, boardAt, expectedGoal, goalLimit, goalTag, goalText, moodName, moodTone, requestText, rosterRank, type Mood, type Verdict } from '../board';
import { t } from '../i18n';
import { myTeam, nickname } from '../league';
import { played, seasonName } from '../schedule';
import { recordAt, type SeasonView } from '../seasonView';
import type { Franchise, GoalId } from '../types';
import { Ic } from './Icon';

/** The five steps of the board's mood, from «at the limit» to «thrilled». */
export function MoodBar({ mood }: { mood: Mood }) {
  return (
    <div className={`bd-mood ${moodTone(mood)}`} role="img" aria-label={t('{mood}: {n} de 5', { mood: moodName(mood), n: mood })}>
      <div>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= mood ? 'on' : ''} />)}</div>
      <p><small>{moodName(1)}</small><small>{moodName(5)}</small></p>
    </div>
  );
}

/** What the board thinks of your season, or the way to set its goal. */
export function BoardCard({ view, onGoal }: { view: SeasonView; onGoal: () => void }) {
  const { goal } = view.f;
  if (!goal) return (
    <section className="st-card bd-card bd-empty">
      <h2 className="sectiontitle">{t('La directiva')}</h2>
      <h3>{t('Ponte un objetivo para la temporada')}</h3>
      <p>{t('La directiva te medirá con él, y las noticias contarán si estás cerca o lejos. Solo da su opinión: no cambia nada de tu partida.')}</p>
      <button className="se-cta" onClick={onGoal}><Target size={18} aria-hidden />{t('Elegir objetivo')}</button>
    </section>
  );
  const b = boardAt(view, goal, view.done);
  const request = b.request && requestText(b.request);
  const open = played(recordAt(view, view.done)) < goalLimit(goal);
  return (
    <section className="st-card bd-card ls-mine">
      <div className="bd-top"><h2 className="sectiontitle">{t('La directiva')}</h2><small>{t('Objetivo: {goal}', { goal: goalText(goal.id).short })}</small></div>
      <h3 className={`bd-name ${moodTone(b.mood)}`}>{moodName(b.mood)}</h3>
      <MoodBar mood={b.mood} />
      <p>{b.lead}</p>
      {b.reasons.length > 0 && <Signs list={b.reasons} />}
      {request && <div className="bd-ask"><small>{t('Lo que te piden')}</small><h3>{request.title}</h3><p>{request.text}</p></div>}
      {open && <button className="st-link bd-change" onClick={onGoal}><Ic as={PenLine} />{t('Cambiar el objetivo')}</button>}
    </section>
  );
}

/** Sentences for (↑) and against (↓). */
export function Signs({ list }: { list: { up: boolean; text: string }[] }) {
  return <ul className="bd-signs">{list.map((r) => <li key={r.text} className={r.up ? 'up' : 'down'}><b aria-hidden>{r.up ? '↑' : '↓'}</b><span><span className="sr-only">{r.up ? t('A favor') : t('En contra')}: </span>{r.text}</span></li>)}</ul>;
}

/** Chooses the goal of the season, in place of the league. */
export function GoalPage({ view, ovrs, onChange, onBack }: { view: SeasonView; ovrs: Record<string, number>; onChange: (f: Franchise) => void; onBack: () => void }) {
  const { f } = view;
  const rank = rosterRank(f, ovrs);
  const expected = expectedGoal(rank);
  const now = played(recordAt(view, view.done));
  const [id, setId] = useState<GoalId>(f.goal?.id ?? expected ?? 'playoffs');
  const from = f.goal?.from ?? now;
  const team = myTeam(f);
  const save = () => { onChange({ ...f, goal: { id, from, roster: f.goal ? f.goal.roster : rank } }); onBack(); };
  return (
    <div className="hw standings-page bd-page">
      <button type="button" className="gd-back" onClick={onBack}><ChevronLeft size={16} aria-hidden />{t('Historias')}</button>
      <small>{t('Temporada')} {seasonName(f.season)}{team && ` · ${nickname(team)}`}</small>
      <h1>{t('¿Qué objetivo te pones este año?')}</h1>
      <p>{t('Las noticias te medirán con él hasta el final de la temporada.')}{rank && team && ` ${t('Tu plantilla es la n.º {n} de la liga, con una media de {ovr}.', { n: rank, ovr: ovrs[team.abbr].toFixed(1) })}`}</p>
      <div role="radiogroup" aria-label={t('Objetivo de la temporada')}>
        {[...GOALS].reverse().map((g) => {
          const text = goalText(g.id), tag = goalTag(g.id, expected);
          return (
            <button key={g.id} type="button" role="radio" aria-checked={id === g.id} className={`bd-goal ${id === g.id ? 'on' : ''}`} onClick={() => setId(g.id)}>
              <i aria-hidden />
              <span><b>{text.title}</b><small>{text.text}</small>{tag && <em>{tag}</em>}</span>
            </button>
          );
        })}
      </div>
      <p className="bd-hint">{expected && t('Con un objetivo ambicioso, la directiva tarda más en perder la paciencia.')} {t('Puedes cambiarlo hasta tu partido {n}.', { n: goalLimit({ id, from }) })}</p>
      <button className="se-cta" onClick={save}>{f.goal ? t('Guardar') : t('Empezar con este objetivo')}</button>
    </div>
  );
}

/** What the board says of a season that is over. `next`: what it expects from the next one, while it has not started. */
export function VerdictCard({ season, verdict, next }: { season: number; verdict: Verdict; next?: GoalId }) {
  return (
    <section className="st-card bd-card bd-verdict">
      <header><small>{t('El veredicto de la directiva')} · {seasonName(season)}</small><h2>{verdict.title}</h2></header>
      <p>{verdict.text}</p>
      {verdict.exams.length > 0 && (
        <>
          <h3 className="sectiontitle">{t('Los exámenes')}</h3>
          <ol className="bd-exams">{verdict.exams.map((x) => <li key={x.game} className={moodTone(x.mood)}><b>{moodName(x.mood)}</b><small>{t('Partido {n}', { n: x.game })}</small></li>)}</ol>
        </>
      )}
      {next && <p className="bd-next"><Check size={16} aria-hidden />{t('Para la próxima temporada, la directiva espera {goal}. Al cerrar esta podrás elegir tu objetivo.', { goal: goalText(next).short })}</p>}
    </section>
  );
}
