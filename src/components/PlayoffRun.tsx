import { ChevronDown, ChevronRight, Trophy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { myTeam } from '../league';
import { WINS, allSeries, leagueName, type Bracket, type Series } from '../playoffs';
import { keepScore, type PlayoffRun, type SeriesView } from '../myPlayoffs';
import { gameKey, type Game } from '../schedule';
import type { Franchise } from '../types';
import { t } from '../i18n';
import { Ic } from './Icon';
import { BracketPanel, Crest, lineOf, nameOf, titleOf } from './Playoffs';

/** Pieces of the Agenda during the playoffs: your way through the rounds, your series and the others. */

/** Your rounds on a line, on the dark card with the day: the score of each series and its rival. */
export function PlayoffPath({ franchise, run }: { franchise: Franchise; run: PlayoffRun }) {
  const me = myTeam(franchise)?.abbr;
  const at = run.series!.round - 1;
  const labels = [t('1.ª ronda'), t('2.ª ronda'), t(run.conf === 'E' ? 'Final Este' : 'Final Oeste'), t('Stanley Cup')];
  return (
    <div className="pp">
      <i className="pp-track" aria-hidden />
      <i className="pp-track pp-fill" style={{ width: `${at * 25}%` }} aria-hidden />
      <ol>
        {labels.map((label, i) => {
          const s = run.path[i];
          const mine = s && (s.a === me ? [s.x, s.y] : [s.y, s.x]);
          const rival = s && s.a && s.b ? (s.a === me ? s.b : s.a) : undefined;
          const out = i === at && run.stage === 'out';
          return (
            <li key={label} className={`${out ? 'out' : i <= at ? 'reached' : ''} ${i === at && !out ? 'now' : ''}`} aria-current={i === at && !out ? 'step' : undefined}>
              <b>{rival ? `${mine![0]}-${mine![1]}` : run.stage === 'out' ? '–' : '?'}</b>
              <span>{label}</span>
              <small>{rival ? nameOf(franchise, rival) : i === at ? t('Por decidir') : '\u00a0'}</small>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * A series of yours game by game: what is played, the next one and the ones to come. The whole strip opens
 * the series (`onOpen`), or each game with a day opens its preview (`onPick`).
 */
export function SeriesStrip({ view, nextLabel, onOpen, onPick, selected }: {
  view: SeriesView;
  nextLabel?: string;
  onOpen?: () => void;
  onPick?: (key: string) => void;
  /** Key of the game shown, with `onPick`. */
  selected?: string;
}) {
  const { series: s, score, played, next, rival } = view;
  const total = score[0] + score[1];
  // Only the score of the series was typed: how many games there were, not how each one went.
  const byHand = total > played.length;
  const keyOf = (date: string) => gameKey({ date, rival } as Game);
  const cells = view.home.slice(0, s.winner ? total : undefined).map((home, i) => {
    const g = byHand ? undefined : played[i];
    const now = next?.n === i + 1;
    const sure = i < WINS + Math.min(s.x, s.y);
    return {
      key: now ? gameKey(next!.game) : g && keyOf(g.date),
      tone: g ? (g.goals > g.rivalGoals ? 'w' : 'l') : now ? 'now' : i < total ? 'past' : sure ? '' : 'maybe',
      text: g ? `${g.goals}-${g.rivalGoals}` : now ? nextLabel : i < total ? '✓' : '–',
      where: (byHand && i < total) || home === undefined ? '\u00a0' : home ? t('casa') : t('fuera'),
    };
  });
  const body = (c: (typeof cells)[number], i: number) => <><small>{t('P{n}', { n: i + 1 })}</small><b>{c.text}</b><small>{c.where}</small></>;
  const style = { gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` };
  return (
    <div className="ss">
      <div className="ss-head"><h4>{titleOf(s)}</h4><span>{t('Al mejor de {n}', { n: WINS * 2 - 1 })}</span></div>
      {onPick ? (
        <div className="ss-grid" role="group" aria-label={t('La serie, partido a partido')} style={style}>
          {cells.map((c, i) => (c.key
            ? <button key={i} type="button" className={`ss-cell ${c.tone} ${c.key === selected ? 'on' : ''}`} aria-pressed={c.key === selected} onClick={() => onPick(c.key!)}>{body(c, i)}</button>
            : <span key={i} className={`ss-cell ${c.tone}`}>{body(c, i)}</span>))}
        </div>
      ) : (
        <button type="button" className="ss-grid" aria-label={t('La serie, partido a partido')} onClick={onOpen} style={style}>
          {cells.map((c, i) => <span key={i} className={`ss-cell ${c.tone}`}>{body(c, i)}</span>)}
        </button>
      )}
    </div>
  );
}

function SeriesRow({ franchise, s, onOpen }: { franchise: Franchise; s: Series; onOpen: (s: Series) => void }) {
  const side = (id: string) => {
    const out = !!s.winner && s.winner !== id;
    return <span className={out ? 'out' : ''}><Crest franchise={franchise} id={id} size={26} dim={out} /><i>{nameOf(franchise, id)}</i></span>;
  };
  return (
    <li><button type="button" onClick={() => onOpen(s)} aria-label={`${titleOf(s)}: ${lineOf(franchise, s)}`}>{side(s.a!)}<b>{s.x}-{s.y}</b>{side(s.b!)}</button></li>
  );
}

/** The other series: where your next rival comes from, the rest of the round and, folded, the whole bracket. */
export function OtherSeries({ franchise, run, bracket, onOpen }: { franchise: Franchise; run: PlayoffRun; bracket: Bracket; onOpen: (s: Series) => void }) {
  const [whole, setWhole] = useState(false);
  const waiting = run.stage === 'waiting';
  const inIt = run.stage === 'playing' || waiting;
  const next = inIt ? run.feeders : [];
  // The round being played: yours, or after going out, the first one with a series left.
  const round = inIt ? run.series!.round : allSeries(bracket).filter((s) => !s.winner && s.a && s.b).sort((a, b) => a.round - b.round)[0]?.round;
  // In the first round there would be six more: they are in the bracket.
  const rest = (k: 'E' | 'W') => (round && round > 1 && round < 4
    ? bracket.rounds[k][round - 1].filter((s) => s.a && s.b && s.key !== run.series?.key && !next.some((n) => n.key === s.key)) : []);
  const groups: { label: string; list: Series[] }[] = [
    { label: waiting ? t('De aquí sale tu próximo rival: apunta quién pasa') : t('De aquí sale tu próximo rival'), list: next },
    ...(['E', 'W'] as const).map((k) => ({ label: t(leagueName(k)), list: rest(k) })),
    { label: t('Final de la Stanley Cup'), list: round === 4 && !inIt && run.series?.round !== 4 ? [bracket.final] : [] },
  ].filter((g) => g.list.length);
  return (
    <section className="card os" aria-label={t('Las otras series')}>
      {groups.map((g) => (
        <div key={g.label} className="os-group">
          <h4>{g.label}</h4>
          <ul>{g.list.map((s) => <SeriesRow key={s.key} franchise={franchise} s={s} onOpen={onOpen} />)}</ul>
        </div>
      ))}
      <button type="button" className="os-more" onClick={() => setWhole(!whole)} aria-expanded={whole}>{t('Cuadro completo')}<ChevronDown size={20} className={whole ? 'flip' : ''} aria-hidden /></button>
      {whole && <BracketPanel bare franchise={franchise} bracket={bracket} onOpen={onOpen} />}
    </section>
  );
}

/** Your playoffs when there is no game of yours to preview: waiting, out, champion or no bracket yet. */
export function RunCard({ franchise, run, bracket, onOpenSeries, onOpenBracket }: {
  franchise: Franchise; run: PlayoffRun; bracket: Bracket; onOpenSeries: (s: Series) => void; onOpenBracket: () => void;
}) {
  const me = nameOf(franchise, myTeam(franchise)?.abbr);
  const { stage, series, view } = run;
  const head: Record<PlayoffRun['stage'], ReactNode> = {
    unknown: t('Tu rival sale de tu clasificación'),
    missed: t('Los {me} se quedan fuera de los playoffs', { me }),
    playing: '',
    waiting: t('Los {me} pasan de ronda y esperan rival', { me }),
    champion: <>🏆 {t('¡Los {me}, campeones de la Stanley Cup!', { me })}</>,
    out: keepScore(t('Los {me} caen {l}-{w} ante los {them}', { me, them: nameOf(franchise, view?.rival), w: view?.score[0] ?? 0, l: view?.score[1] ?? 0 })),
  };
  const ended = stage === 'out' || stage === 'champion' || stage === 'missed';
  return (
    <section className="gdcard runcard" aria-label={t('Playoffs')}>
      <div className="rc-top"><span><Ic as={Trophy} />{series && stage !== 'unknown' ? titleOf(series) : t('Playoffs')}</span><button type="button" onClick={onOpenBracket}>{t('Cuadro')}<ChevronRight size={16} aria-hidden /></button></div>
      <h3>{head[stage]}</h3>
      {view && <SeriesStrip view={view} onOpen={() => onOpenSeries(series!)} />}
      {stage === 'unknown' && <div className="rc-body"><p>{t('Completa tu clasificación con los balances finales (basta una foto) y aquí sale tu serie de primera ronda.')}</p><button type="button" className="po-cta" onClick={onOpenBracket}>{t('Completar la clasificación')}</button></div>}
      {stage === 'waiting' && <div className="rc-body"><p>{t('Cuando apuntes quién pasa, aquí sale tu próximo partido.')}</p></div>}
      {ended && !bracket.final.winner && <div className="rc-body"><button type="button" className="po-cta" onClick={onOpenBracket}>{t('Completar el cuadro hasta el campeón')}</button></div>}
    </section>
  );
}
