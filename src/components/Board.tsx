import { Check, ChevronLeft, Target } from 'lucide-react';
import { useState } from 'react';
import { GOALS, boardAt, expectedGoal, goalLimit, goalTag, goalText, moodName, moodTone, requestText, rosterRank, type Mood, type Verdict } from '../board';
import { t } from '../i18n';
import { myTeam, nickname } from '../league';
import { played, seasonName } from '../schedule';
import { recordAt, type SeasonView } from '../seasonView';
import type { Franchise, GoalId } from '../types';
import { useTableTeam } from '../tableTeam';
import { RosterHero, RosterNums, RosterSection, actStyle, longestWord } from './RosterArt';
import type { TableTeam } from './TableArt';

/** The five steps of the board's mood, from «at the limit» to «thrilled». */
export function MoodBar({ mood }: { mood: Mood }) {
  return (
    <div className={`bd-mood ${moodTone(mood)}`} role="img" aria-label={t('{mood}: {n} de 5', { mood: moodName(mood), n: mood })}>
      <div>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= mood ? 'on' : ''} />)}</div>
      <p><small>{moodName(1)}</small><small>{moodName(5)}</small></p>
    </div>
  );
}

type Nums = [value: string, label: string][];

/** What the board thinks of your season, or the way to set its goal. `nums`: your record, under the band. */
export function BoardCard({ view, nums, onGoal }: { view: SeasonView; nums: Nums; onGoal: () => void }) {
  const { goal } = view.f;
  const team = useTableTeam(view.f)(view.me.abbr);
  const numbers = nums.length > 0 && <RosterNums items={nums} />;
  if (!goal) return (
    <RosterHero team={team} kicker={t('La directiva')} name={t('Ponte un objetivo para la temporada')}>
      {numbers}
      <p className="rt-text">{t('La directiva te medirá con él, y las noticias contarán si estás cerca o lejos. Solo da su opinión: no cambia nada de tu partida.')}</p>
      <div className="rt-sign gap" style={actStyle(team.color)}><button onClick={onGoal}><Target size={17} aria-hidden />{t('Elegir objetivo')}</button></div>
    </RosterHero>
  );
  const b = boardAt(view, goal, view.done);
  const request = b.request && requestText(b.request);
  const open = played(recordAt(view, view.done)) < goalLimit(goal);
  const mood = moodName(b.mood);
  return (
    <RosterHero team={team} kicker={t('La directiva')} name={mood} longest={Math.max(9, longestWord(mood))} line={t('Objetivo: {goal}', { goal: goalText(goal.id).short })}>
      {numbers}
      <MoodBar mood={b.mood} />
      <p className="rt-text">{b.lead}</p>
      {b.reasons.length > 0 && <Signs list={b.reasons} />}
      {request && <div className="bd-ask"><small>{t('Lo que te piden')}</small><h3 className="rt-title">{request.title}</h3><p className="rt-text">{request.text}</p></div>}
      {open && <div className="rt-sign gap"><button className="second" onClick={onGoal}>{t('Cambiar el objetivo')}</button></div>}
    </RosterHero>
  );
}

/** The games are over but not the season: the board waits to see how it ends. */
export function BoardWaits({ view, goal, nums }: { view: SeasonView; goal: GoalId; nums: Nums }) {
  return (
    <RosterHero team={useTableTeam(view.f)(view.me.abbr)} kicker={t('La directiva')} name={t('El veredicto, cuando acabe tu temporada')} line={t('Objetivo: {goal}', { goal: goalText(goal).short })}>
      {nums.length > 0 && <RosterNums items={nums} />}
      <p className="rt-text">{t('Saldrá aquí en cuanto el cuadro de playoffs diga hasta dónde has llegado.')}</p>
    </RosterHero>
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
      <button type="button" className="gd-back" onClick={onBack}><ChevronLeft size={16} aria-hidden />{t('Tu equipo')}</button>
      <small>{t('Temporada')} {seasonName(f.season)}{team && ` · ${nickname(team)}`}</small>
      <h1 className="ui-title">{t('¿Qué objetivo te pones este año?')}</h1>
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
export function VerdictCard({ season, team, verdict, nums = [], next }: { season: number; team: TableTeam; verdict: Verdict; nums?: Nums; next?: GoalId }) {
  return (
    <RosterHero team={team} kicker={`${t('El veredicto de la directiva')} · ${seasonName(season)}`} name={verdict.title}>
      {nums.length > 0 && <RosterNums items={nums} />}
      <p className="rt-text">{verdict.text}</p>
      {verdict.exams.length > 0 && (
        <>
          <div className="rt-full"><RosterSection>{t('Los exámenes')}</RosterSection></div>
          <ol className="bd-exams">{verdict.exams.map((x) => <li key={x.game} className={moodTone(x.mood)}><b>{moodName(x.mood)}</b><small>{t('Partido {n}', { n: x.game })}</small></li>)}</ol>
        </>
      )}
      {next && <p className="rt-text bd-next"><Check size={16} aria-hidden />{t('Para la próxima temporada, la directiva espera {goal}. Al cerrar esta podrás elegir tu objetivo.', { goal: goalText(next).short })}</p>}
    </RosterHero>
  );
}
