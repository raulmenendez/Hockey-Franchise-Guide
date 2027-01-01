import { ArrowLeftRight, ChevronRight, History, Pencil, Trophy, UserMinus } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { verdictOf } from '../board';
import { asPast, realOutcome, seasonRows, type SeasonRow } from '../history';
import { ownCalendar, scheduleOf } from '../mySchedule';
import { saveRows } from '../saveStandings';
import { seasonView } from '../seasonView';
import { myTeam, nickname, teamByAbbr } from '../league';
import { headliner, indexMoves, loadMoves, type Move, type MoveIndex, type MovesFile } from '../moves';
import { realLines } from '../realLeague';
import { OPENING_DAY, SEASON, loadSchedule, seasonName, shortDate, type Schedule } from '../schedule';
import type { Franchise, SeasonMoves, SeasonOutcome, SeasonResult } from '../types';
import { t } from '../i18n';
import { CloseSeasonSheet } from './CloseSeason';
import Overlay, { CloseButton } from './Overlay';
import FranchiseTotals from './FranchiseTotals';
import PageHead from './PageHead';
import { VerdictCard } from './Board';
import { useTableTeam } from '../tableTeam';
import { RosterBox, RosterDuel, RosterHead, RosterHero, RosterPlayer, actStyle, type DuelSide } from './RosterArt';

/** Words for how a season ended. */
export function outcomeText(f: Franchise) {
  const name = (abbr?: string) => { const tm = abbr ? teamByAbbr(f, abbr) : undefined; return tm ? nickname(tm) : abbr ?? ''; };
  const result = (r: SeasonResult) => ({
    champion: t('Campeones'), final: t('Final de la Stanley Cup'), conference: t('Final de conferencia'),
    second: t('Segunda ronda'), first: t('Primera ronda'), out: t('Sin playoffs'),
  }[r]);
  const place = (n: number, abbr: string) => { const tm = teamByAbbr(f, abbr); return `${t('{n}.º', { n })}${tm ? ` · ${t(tm.division)}` : ''}`; };
  /** «Perdiste 4-2 con los Devils. Campeón: Avalanche» */
  const detail = (o: SeasonOutcome, team: string, real?: boolean) => {
    const out: string[] = [];
    if (o.rival && o.score) {
      const [a, b] = o.score, rival = name(o.rival);
      out.push(a > b ? t('{score} a los {team}', { score: `${a}-${b}`, team: rival }) : real ? t('Perdió {score} con los {team}', { score: `${b}-${a}`, team: rival }) : t('Perdiste {score} con los {team}', { score: `${b}-${a}`, team: rival }));
    }
    if (o.champion && o.champion !== team) out.push(t('Campeón: {team}', { team: name(o.champion) }));
    return out.join('. ');
  };
  return { name, result, place, detail };
}

/** What you did that differs from real life, in short lines. */
function moveLines(m: SeasonMoves): string[] {
  return [
    ...(m.kept.length > 3 ? [t('Siguen {n} jugadores que se retiraron de verdad', { n: m.kept.length })] : m.kept.map((name) => t('{name} no se retiró', { name }))),
    ...(m.trades.length ? [m.trades.length === 1 ? t('Hiciste 1 traspaso propio') : t('Hiciste {n} traspasos propios', { n: m.trades.length })] : []),
    ...(m.signings ? [m.signings === 1 ? t('Hiciste 1 fichaje propio') : t('Hiciste {n} fichajes propios', { n: m.signings })] : []),
    ...(m.skipped ? [m.skipped === 1 ? t('Saltaste 1 traspaso real') : t('Saltaste {n} traspasos reales', { n: m.skipped })] : []),
  ];
}

const Dots = ({ lines }: { lines: string[] }) => <ul className="se-dots">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>;

/** A season already played has its real one whole. */
const ALL = '9999-12-31';

/** Your seasons next to the real one: up to the day of your save in the first, and whole once it is behind you. */
export function useSeasonRows(f: Franchise, moves: Move[], index: MoveIndex): SeasonRow[] | null {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  useEffect(() => { let on = true; loadSchedule().then((s) => on && setSchedule(s)); return () => { on = false; }; }, []);
  const day = f.season === SEASON ? f.currentDate ?? OPENING_DAY : ALL;
  return useMemo(() => {
    if (!schedule) return null;
    const lines = realLines(schedule, day);
    return seasonRows(f, schedule, moves, index, (season, team) => (season === SEASON ? realOutcome(f, team, lines) : null));
  }, [f, schedule, moves, index, day]);
}

/** Agenda → Historia: what your team has added up and your seasons, latest first, with what happened in real life in the first one. */
export default function Seasons({ franchise: f, onChange, moves, index, onOpenTrades }: { franchise: Franchise; onChange: (f: Franchise) => void; moves: Move[]; index: MoveIndex; onOpenTrades: () => void }) {
  const rows = useSeasonRows(f, moves, index);
  const [open, setOpen] = useState<number | null>(null);
  const [closing, setClosing] = useState<number | null>(null);
  const shown = rows?.find((r) => r.season === open);
  const active = rows?.find((r) => r.active);
  const past = (rows ?? []).filter((r) => !r.active).reverse();
  return (
    <div className="ag-full">
      <PageHead icon={History} eyebrow={myTeam(f)?.name ?? f.team} title={t('Historia de tu partida')} text={t('Lo que pasó en tu liga y lo que pasó de verdad, temporada a temporada.')} />
      {!rows ? <p className="muted">{t('Cargando calendario…')}</p> : (
        <div className="rt-stack tight">
          {active && <SeasonCard f={f} row={active} onOpen={() => setOpen(active.season)} onClose={() => setClosing(active.season)} />}
          {past.length > 0 && (
            <>
              <RosterHead title={t('Temporada a temporada')} />
              <RosterBox><ul>{past.map((r) => <PastRow key={r.season} f={f} row={r} onOpen={() => setOpen(r.season)} onClose={() => setClosing(r.season)} />)}</ul></RosterBox>
            </>
          )}
          <FranchiseTotals franchise={f} rows={rows} />
        </div>
      )}
      {shown && <SeasonFile f={f} row={shown} onClose={() => setOpen(null)} onTrades={onOpenTrades} onEdit={() => { setOpen(null); setClosing(shown.season); }} />}
      {closing !== null && <CloseSeasonSheet franchise={f} season={closing} onChange={onChange} onClose={() => setClosing(null)} />}
    </div>
  );
}

/** Half of the real league, so it does not look like your save. */
const REAL = '#3f4654';
const recordOf = (o?: SeasonOutcome | null) => (o?.w === undefined ? undefined : `${o.w}-${o.l}-${o.otl ?? 0}`);

/** The season you are playing, in large: yours on one side and the real one on the other. */
function SeasonCard({ f, row, onOpen, onClose }: { f: Franchise; row: SeasonRow; onOpen: () => void; onClose: () => void }) {
  const { season, team: abbr, mine, moves, real } = row;
  const art = useTableTeam(f), text = outcomeText(f);
  const did = moveLines(moves).slice(0, 3);
  const side = (o: SeasonOutcome | null, isReal: boolean): DuelSide => {
    const over = isReal ? t('Liga real') : t('Tu partida'), color = isReal ? REAL : undefined, team = abbr ? art(abbr) : undefined, record = recordOf(o);
    if (!abbr || !record) return { team, color, over, name: t('En curso') };
    const sub = [o?.place ? text.place(o.place, abbr) : '', o?.result ? text.result(o.result) : o?.place ? '' : t('En curso')];
    return { team, color, over, name: record, big: true, sub: sub.filter(Boolean) };
  };
  const a = side(mine, false), b = side(real, true);
  const details = ([[mine, false], [real, true]] as const).flatMap(([o, isReal]) => {
    const line = o && abbr ? text.detail(o, abbr, isReal) : '';
    return line ? [{ label: isReal ? t('Liga real') : t('Tu partida'), line }] : [];
  });
  const body = (
    <>
      {moves.total > 0 && <p className="rt-cap">{t('{a} de {b} movimientos reales', { a: moves.done, b: moves.total })}</p>}
      {details.map((x) => <p key={x.label} className="rt-tip"><b>{x.label}:</b> {x.line}</p>)}
      {did.length > 0 && <><h3 className="rt-cap">{t('Lo que hiciste')}</h3><Dots lines={did} /></>}
      <div className="rt-sign gap" style={actStyle(abbr ? art(abbr).color : undefined)}>
        {abbr && <button onClick={onClose}>{t('Cerrar temporada')}</button>}
        <button className="second" onClick={onOpen}>{t('Ver ficha')}</button>
      </div>
    </>
  );
  // Past the first one, the seasons are only yours.
  if (season !== SEASON && abbr) return <RosterHero team={art(abbr)} kicker={`${t('Tu partida')} · ${seasonName(season)}`} name={a.name} longest={9} line={a.sub?.join(' · ')}>{body}</RosterHero>;
  return (
    <RosterBox>
      <div className="rt-top"><h2>{seasonName(season)}</h2><span>{f.currentDate && shortDate(f.currentDate)}</span><i className="rt-flag">{t('Ahora')}</i></div>
      <RosterDuel a={a} b={b} />
      <div className="rt-body">{body}</div>
    </RosterBox>
  );
}

/** A season you already played: how yours ended, with the real one under it. */
function PastRow({ f, row, onOpen, onClose }: { f: Franchise; row: SeasonRow; onOpen: () => void; onClose: () => void }) {
  const { season, closed, team: abbr, mine, real } = row;
  const art = useTableTeam(f), text = outcomeText(f);
  const tell = (o: SeasonOutcome | null) => [recordOf(o), o?.result && text.result(o.result)].filter(Boolean).join(' · ');
  const realLine = tell(real) || (real?.champion ? t('Campeón: {team}', { team: text.name(real.champion) }) : '');
  const other = closed?.champion && real?.champion && closed.champion !== real.champion;
  return (
    <RosterPlayer
      wide team={abbr ? art(abbr) : undefined} num={seasonName(season)} name={tell(mine) || t('Sin cerrar')} onClick={onOpen}
      sub={<>{realLine && `${t('Liga real')}: ${realLine}`}{other && <span className="rt-warn rt-line">{t('Otro campeón')}: {text.name(closed.champion)}</span>}{!closed && tell(mine) && <span className="rt-warn rt-line">{t('Sin cerrar')}</span>}</>}
    >
      {mine?.result === 'champion' && <Trophy size={18} className="rt-cup" aria-hidden />}
      {!closed && abbr && <button className="rt-close" onClick={onClose}>{t('Cerrarla')}</button>}
      <ChevronRight size={17} aria-hidden />
    </RosterPlayer>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => <section className="se-block"><h3>{title}</h3>{children}</section>;

/** What the board said of a season you closed, if you had set a goal. */
function useVerdict(f: Franchise, { season, closed, mine }: SeasonRow) {
  const [real, setReal] = useState<Schedule | null>(null);
  useEffect(() => { let on = true; loadSchedule().then((s) => on && setReal(s)); return () => { on = false; }; }, []);
  return useMemo(() => {
    const past = f.past?.find((p) => p.season === season);
    if (!past?.goal || !closed || !real) return undefined;
    const then = asPast(f, past), team = myTeam(then);
    const schedule = ownCalendar(then) ? scheduleOf(then) : real;
    const view = team && seasonView(then, schedule, saveRows(then, schedule[team.abbr] ?? []));
    const rival = mine.rival ? teamByAbbr(f, mine.rival) : undefined;
    return view && verdictOf(view, past.goal, mine, rival ? nickname(rival) : undefined);
  }, [f, season, closed, mine, real]);
}

/** One season in full. */
function SeasonFile({ f, row, onClose, onTrades, onEdit }: { f: Franchise; row: SeasonRow; onClose: () => void; onTrades: () => void; onEdit: () => void }) {
  const text = outcomeText(f), art = useTableTeam(f);
  const { season, active, closed, team, mine, moves, real } = row;
  const [roster, setRoster] = useState(team ?? '');
  const withReal = season === SEASON;
  const [file, setFile] = useState<MovesFile | null>(null);
  useEffect(() => { let on = true; if (withReal) loadMoves().then((x) => on && setFile(x)); return () => { on = false; }; }, [withReal]);
  // The biggest real moves, up to the day of your save while it is still in that season.
  const big = useMemo(() => {
    const index = indexMoves(f, file?.moves ?? []);
    return (file?.moves ?? []).filter((m) => index.level(m) === 2 && (!active || m.d <= (f.currentDate ?? OPENING_DAY)))
      .map((m) => { const [n, , to] = headliner(m, index); return { m, text: m.k === 'x' ? m.n : `${n} → ${to}` }; });
  }, [f, file, active]);
  const trades = big.filter((x) => x.m.k === 't'), retired = big.filter((x) => x.m.k === 'x');

  const rows: [string, (o: SeasonOutcome) => string | undefined][] = [
    [t('Balance'), (o) => (o.w === undefined ? undefined : `${o.w}-${o.l}-${o.otl ?? 0}`)],
    [t('Puesto'), (o) => (o.place && team ? text.place(o.place, team) : undefined)],
    [t('Playoffs'), (o) => (o.result && team ? text.result(o.result) : undefined)],
    [t('Campeón'), (o) => text.name(o.champion)],
    [t('Hart (jugador más valioso)'), (o) => o.hart?.name],
    [t('Norris (mejor defensa)'), (o) => o.norris?.name],
    [t('Vezina (mejor portero)'), (o) => o.vezina?.name],
    [t('Conn Smythe (mejor de los playoffs)'), (o) => o.smythe?.name],
  ];
  const did = [...moveLines({ ...moves, trades: [] }), ...moves.trades];
  const teams = Object.keys(closed?.rosters ?? {}).sort((a, b) => text.name(a).localeCompare(text.name(b)));
  const title = team ? `${seasonName(season)} · ${text.name(team)}` : seasonName(season);
  const verdict = useVerdict(f, row);
  return createPortal(
    <Overlay className="sheet se-sheet" label={title} onClose={onClose}>
      <div className="mn-head"><h2>{title}</h2><CloseButton onClick={onClose} /></div>
      <table className="se-table">
        <thead><tr><th /><th>{t('Tu partida')}</th>{withReal && <th>{t('Liga real')}</th>}</tr></thead>
        <tbody>
          {rows.map(([label, pick]) => {
            const a = pick(mine) || '—', b = (real && pick(real)) || '—';
            return <tr key={label}><th>{label}</th><td className={withReal && a !== b && a !== '—' ? 'b' : ''}>{a}</td>{withReal && <td>{b}</td>}</tr>;
          })}
        </tbody>
      </table>
      {verdict && <VerdictCard season={season} team={art(team!)} verdict={verdict} />}
      {closed?.note && <Block title={t('Tu nota')}><p className="note">{closed.note}</p></Block>}
      {did.length > 0 && <Block title={t('Lo que hiciste')}><Dots lines={did} /></Block>}
      {!!closed?.starters.length && <Block title={t('Tus titulares al cerrar')}><p>{closed.starters.join(', ')}</p></Block>}
      {closed && teams.length > 0 && (
        <Block title={t('Plantillas al cerrar')}>
          <select value={roster} onChange={(e) => setRoster(e.target.value)} aria-label={t('Equipo')}>{teams.map((id) => <option key={id} value={id}>{text.name(id)}</option>)}</select>
          <p>{closed.rosters[roster]?.join(', ')}</p>
        </Block>
      )}
      {trades.length + retired.length > 0 && (
        <Block title={t('Lo que pasó de verdad')}>
          <ul className="tl-chips">{trades.map((x) => <li key={x.m.id}><ArrowLeftRight size={12} aria-hidden />{x.text}</li>)}</ul>
          <ul className="tl-chips ret">{retired.map((x) => <li key={x.m.id}><UserMinus size={12} aria-hidden />{x.text}</li>)}</ul>
        </Block>
      )}
      {closed && <div className="se-end"><button className="se-cta" onClick={onEdit}><Pencil size={16} aria-hidden />{t('Corregir')}</button></div>}
      {active && <div className="se-end"><button className="se-cta" onClick={() => { onClose(); onTrades(); }}>{t('Ver traspasos')}</button></div>}
    </Overlay>,
    document.body,
  );
}
