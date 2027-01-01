import { ChevronDown, ChevronRight, Trophy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { myTeam } from '../league';
import { WINS, allSeries, leagueName, seedLabel, type Bracket, type Series } from '../playoffs';
import { keepScore, type PlayoffRun, type SeriesView } from '../myPlayoffs';
import { gameKey, type Game } from '../schedule';
import type { Franchise } from '../types';
import { t } from '../i18n';
import { useTableTeam } from '../tableTeam';
import { Ic } from './Icon';
import { BracketPanel, lineOf, nameOf, titleOf } from './Playoffs';
import { ResultTile, ResultsGrid } from './ResultsArt';

/** Pieces of the Agenda during the playoffs: your way through the rounds, your series and the others. */

/** Your rounds, for the line over the week: which ones you have reached and the score of the current one. */
export function playoffSteps(franchise: Franchise, run: PlayoffRun) {
  const at = run.series!.round - 1;
  return [t('1.ª ronda'), t('2.ª ronda'), t(run.conf === 'E' ? 'Final Este' : 'Final Oeste'), t('Stanley Cup')].map((label, i) => ({
    label, current: i === at, reached: i <= at, lost: i === at && run.stage === 'out',
    // Without a rival yet there is no series to count.
    score: run.view ? run.view.score.join('-') : '?', rival: run.view && nameOf(franchise, run.view.rival),
  }));
}

/**
 * A series of yours game by game: what is played, the next one and the ones to come. The whole strip opens
 * the series (`onOpen`), or each game with a day opens its preview (`onPick`).
 */
export function SeriesStrip({ view, dayLabel, onOpen, onPick, selected }: {
  view: SeriesView;
  dayLabel?: (g: Game) => string;
  onOpen?: () => void;
  onPick?: (key: string) => void;
  /** Key of the game shown, with `onPick`. */
  selected?: string;
}) {
  const { series: s, score, played, next, upcoming, rival } = view;
  const total = score[0] + score[1];
  // Only the score of the series was typed: how many games there were, not how each one went.
  const byHand = total > played.length;
  const keyOf = (date: string) => gameKey({ date, rival } as Game);
  const cells = view.home.slice(0, s.winner ? total : undefined).map((home, i) => {
    const g = byHand ? undefined : played[i];
    const now = next?.n === i + 1;
    const to = upcoming.find((x) => x.n === i + 1)?.game;
    const sure = i < WINS + Math.min(s.x, s.y);
    return {
      key: now ? gameKey(next!.game) : g && keyOf(g.date),
      tone: g ? (g.goals > g.rivalGoals ? 'w' : 'l') : now ? 'now' : i < total ? 'past' : sure ? '' : 'maybe',
      text: g ? `${g.goals}-${g.rivalGoals}` : i < total ? '✓' : to && dayLabel ? dayLabel(to) : '–',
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

/** «2.º» of its division, or «WC1» */
const place = (seed: number) => { const x = seedLabel(seed); return x.startsWith('WC') ? x : t('{n}.º', { n: x }); };

/** A series in the colours of both teams, with their seeds; the whole tile opens it. */
function SeriesTile({ franchise, s, seeds, onOpen }: { franchise: Franchise; s: Series; seeds: Record<string, number>; onOpen: (s: Series) => void }) {
  const team = useTableTeam(franchise);
  const side = (id: string, score: number) => ({ team: team(id), score, record: [seeds[id] && place(seeds[id]), s.winner === id && t('Pasa')].filter(Boolean).join(' · ') || undefined });
  return (
    <div className={`os-tile ${s.winner ? 'over' : ''}`}>
      <ResultTile away={side(s.a!, s.x)} home={side(s.b!, s.y)} />
      <button type="button" onClick={() => onOpen(s)} aria-label={`${titleOf(s)}: ${lineOf(franchise, s)}`} />
    </div>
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
  const groups: { label: string; note?: string; list: Series[] }[] = [
    { label: t('Tu próximo rival'), note: waiting ? t('Apunta quién pasa') : t('Sale de aquí'), list: next },
    ...(['E', 'W'] as const).map((k) => ({ label: t(leagueName(k)), note: round === 3 ? t('Final de conferencia') : t('Segunda ronda'), list: rest(k) })),
    { label: t('Final de la Stanley Cup'), list: round === 4 && !inIt && run.series?.round !== 4 ? [bracket.final] : [] },
  ].filter((g) => g.list.length);
  return (
    <section aria-label={t('Las otras series')}>
      {groups.map((g) => (
        <div key={g.label} className={`ld os ${g.list.length > 1 ? 'os-two' : 'os-one'}`}>
          <div className="ld-head"><h2>{g.label}</h2>{g.note && <small>{g.note}</small>}</div>
          <ResultsGrid compact={g.list.length > 1}>{g.list.map((s) => <SeriesTile key={s.key} franchise={franchise} s={s} seeds={bracket.seedOf} onOpen={onOpen} />)}</ResultsGrid>
        </div>
      ))}
      <div className="card os-whole">
        <button type="button" className="os-more" onClick={() => setWhole(!whole)} aria-expanded={whole}>{t('Cuadro completo')}<ChevronDown size={20} className={whole ? 'flip' : ''} aria-hidden /></button>
        {whole && <BracketPanel bare franchise={franchise} bracket={bracket} onOpen={onOpen} />}
      </div>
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
