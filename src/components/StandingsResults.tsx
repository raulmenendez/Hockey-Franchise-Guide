import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Franchise, Rec, Score } from '../types';
import { savedResult, scoreText } from '../gameday';
import { myTeam, nickname, teamByAbbr } from '../league';
import { fixturesOn, gameDays, gamesOn, type Fixture, type RealGame } from '../realLeague';
import { gameKey, longDate, monthShort, realResult, weekday, type Game, type Schedule } from '../schedule';
import { t } from '../i18n';
import { Ic } from './Icon';
import ScoreSheet from './ScoreSheet';
import TeamBadge from './TeamBadge';

/** Liga → Resultados: one day at a time, the games played and, further on, those still to play. */

type Rows = Record<string, Rec>;

/**
 * Moves between days with games: five days around the one shown and an arrow at each side. Days
 * still to play are dashed.
 */
function DayStrip({ days, day, onPick, isPlayed }: {
  days: string[]; day: string; onPick: (day: string) => void; isPlayed: (day: string) => boolean;
}) {
  const at = days.indexOf(day);
  const start = Math.max(0, Math.min(at - 2, days.length - 5));
  return (
    <div className="st-days">
      <button className="arrow" disabled={at <= 0} onClick={() => onPick(days[at - 1])} aria-label={t('Día anterior')}><ChevronLeft size={16} aria-hidden /></button>
      {days.slice(start, start + 5).map((d) => (
        <button key={d} className={`${d === day ? 'on' : ''} ${isPlayed(d) ? '' : 'todo'}`} aria-pressed={d === day} aria-label={longDate(d)} onClick={() => onPick(d)}>
          <small>{weekday(d)}</small><b>{Number(d.slice(8))}</b><small>{monthShort(d)}</small>
        </button>
      ))}
      <button className="arrow" disabled={at < 0 || at >= days.length - 1} onClick={() => onPick(days[at + 1])} aria-label={t('Día siguiente')}><ChevronRight size={16} aria-hidden /></button>
    </div>
  );
}

/** The day shown, what it has and the way back to where you came in. */
function DayHeading({ day, note, back }: { day: string; note: string; back?: { label: string; go: () => void } }) {
  return (
    <div className="st-dayhead">
      <div><b>{longDate(day)}</b><small>{note}</small></div>
      {back && <button className="st-link" onClick={back.go}>{back.label}</button>}
    </div>
  );
}

const nameOf = (f: Franchise, abbr: string) => { const tm = teamByAbbr(f, abbr); return tm ? nickname(tm) : abbr; };

function Side({ franchise, abbr, home, won, children }: { franchise: Franchise; abbr: string; home: boolean; won?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`rc-side ${won ? 'won' : ''}`}>
      <TeamBadge team={teamByAbbr(franchise, abbr)} size="sm" />
      <span>{home && <i>@</i>}{nameOf(franchise, abbr)}</span>
      {children}
    </div>
  );
}

/**
 * A game with both teams side by side and their record. Your save's own game adds the score around the
 * «@» (away and home) and a line below.
 */
function FixtureCard({ franchise, g, mine, records, score, children }: { franchise: Franchise; g: Fixture; mine?: boolean; records?: Rows; score?: [away: number, home: number];  children?: React.ReactNode }) {
  const side = (abbr: string, i: 0 | 1) => (
    <span className={`fx-side ${i ? 'right' : ''} ${score ? (score[i] > score[1 - i] ? 'won' : 'lost') : ''}`}>
      <TeamBadge team={teamByAbbr(franchise, abbr)} size="sm" />
      <span><b>{nameOf(franchise, abbr)}</b><small>{records?.[abbr] ? records[abbr].join('-') : ''}</small></span>
    </span>
  );
  const goals = (i: 0 | 1) => score && <b className={score[i] > score[1 - i] ? 'won' : ''}>{score[i]}</b>;
  return (
    <div className={`rc ${mine ? 'mine' : ''}`}>
      <div className="fx">{side(g.away, 0)}<span className="fx-at">{goals(0)}@{goals(1)}</span>{side(g.home, 1)}</div>
      {children}
    </div>
  );
}

/** Real games of a day: the results up to the day of your save and, from then on, the games still to play. */
export function RealResults({ franchise, schedule, today, lastDay, records }: {
  franchise: Franchise; schedule: Schedule; /** Day your save is on */ today: string; /** Last day with results before it */ lastDay: string | null; records: Rows;
}) {
  const me = myTeam(franchise)?.abbr;
  const days = useMemo(() => gameDays(schedule), [schedule]);
  const home = lastDay ?? days[0];
  const [day, setDay] = useState(home);
  useEffect(() => setDay(home), [home]);
  if (!day) return <p className="muted">{t('No hay partidos.')}</p>;
  const isMine = (g: Fixture) => g.away === me || g.home === me;
  const mineFirst = <T extends Fixture>(list: T[]) => list.sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const past = day < today;
  const results = past ? mineFirst(gamesOn(schedule, day)) : [];
  const pending = mineFirst(fixturesOn(schedule, day).filter((g) => !past || !g.played));
  const n = results.length + pending.length;
  return (
    <>
      <DayStrip days={days} day={day} onPick={setDay} isPlayed={(d) => d < today} />
      <DayHeading day={day} note={`${n === 1 ? t('1 partido') : t('{n} partidos', { n })}${past ? '' : ` · ${t('por jugar')}`}`}
        back={day !== home ? { label: lastDay ? t('Últimos resultados') : t('Volver a tu día'), go: () => setDay(home) } : undefined} />
      <div className="st-results">
        {results.map((g) => <ResultCard key={g.home} franchise={franchise} g={g} mine={isMine(g)} />)}
        {pending.map((g) => <FixtureCard key={g.home} franchise={franchise} g={g} mine={isMine(g)} records={records} />)}
      </div>
    </>
  );
}

function ResultCard({ franchise, g, mine }: { franchise: Franchise; g: RealGame; mine: boolean }) {
  const me = myTeam(franchise);
  // Your result of the same game, when you noted it.
  let noted: Score | null = null;
  let realWon = false;
  if (mine && me) {
    const key = gameKey({ date: g.date, rival: g.away === me.abbr ? g.home : g.away, away: g.away === me.abbr, goals: null, rivalGoals: null });
    noted = franchise.results?.[key] ?? null;
    realWon = g.away === me.abbr ? g.awayGoals > g.homeGoals : g.homeGoals > g.awayGoals;
  }
  const q = encodeURIComponent(`${nameOf(franchise, g.away)} vs ${nameOf(franchise, g.home)} highlights ${g.date}`);
  return (
    <div className={`rc ${mine ? 'mine' : ''}`}>
      <Side franchise={franchise} abbr={g.away} home={false} won={g.awayGoals > g.homeGoals}><b>{g.awayGoals}</b></Side>
      <Side franchise={franchise} abbr={g.home} home won={g.homeGoals > g.awayGoals}><b>{g.homeGoals}</b></Side>
      <a className="rc-hl" href={`https://www.youtube.com/results?search_query=${q}`} target="_blank" rel="noopener noreferrer">▶ {t('Resumen')}</a>
      {g.ot && <small className="rc-ot">{g.ot === 'SO' ? t('Decidido en la tanda de penaltis') : t('Decidido en la prórroga')}</small>}
      {noted && (
        <p className={`rc-mine ${(noted[0] > noted[1]) === realWon ? 'same' : ''}`}>
          {t('En tu partida: {r}', { r: scoreText(noted) })}
          {' · '}{(noted[0] > noted[1]) === realWon ? t('igual que en la realidad') : t('distinto a la realidad')}
        </p>
      )}
    </div>
  );
}

/** The games of your save by day, played or to play, with the other games of that day. */
export function MyResults({ franchise, schedule, today, records, onChange }: {
  franchise: Franchise; schedule: Schedule; today: string; /** Record of each team in your save */ records?: Rows; onChange: (f: Franchise) => void;
}) {
  const me = myTeam(franchise)?.abbr;
  const games = useMemo(() => (me ? schedule[me] ?? [] : []), [schedule, me]);
  const days = useMemo(() => [...new Set(games.map((g) => g.date))], [games]);
  // Where your save is: your last game up to its day.
  const home = useMemo(() => days.filter((d) => d <= today).pop() ?? days[0], [days, today]);
  const [day, setDay] = useState(home);
  useEffect(() => setDay(home), [home]);
  const [scoring, setScoring] = useState<Game | null>(null);
  if (!me) return <p className="muted">{t('Elige tu equipo para ver aquí sus partidos.')}</p>;
  if (!day) return <p className="muted">{t('No hay partidos.')}</p>;
  const own = games.filter((g) => g.date === day);
  const others = fixturesOn(schedule, day).filter((g) => g.away !== me && g.home !== me);
  const played = (d: string) => games.some((g) => g.date === d && savedResult(franchise, g));
  return (
    <>
      <DayStrip days={days} day={day} onPick={setDay} isPlayed={played} />
      <DayHeading day={day} note={others.length > 0 ? t('{n} partidos', { n: own.length + others.length }) : `${own.length === 1 ? t('Tu partido') : t('Tus {n} partidos', { n: own.length })}${played(day) ? '' : ` · ${t('por jugar')}`}`}
        back={day !== home ? { label: t('Volver a tu día'), go: () => setDay(home) } : undefined} />
      <div className="st-results">
        {own.map((g) => <MyGame key={gameKey(g)} franchise={franchise} g={g} me={me} past={day < today} records={records} onScore={() => setScoring(g)} />)}
        {others.map((g) => <FixtureCard key={g.home} franchise={franchise} g={g} records={records} />)}
      </div>
      {others.length > 0 && <p className="st-note">{t('De los demás equipos solo se guarda el balance, así que sus partidos no llevan marcador.')}</p>}
      {scoring && <ScoreSheet franchise={franchise} games={games} game={scoring} onChange={onChange} onClose={() => setScoring(null)} />}
    </>
  );
}

function MyGame({ franchise, g, me, past, records, onScore }: { franchise: Franchise; g: Game; me: string; past: boolean; records?: Rows; onScore: () => void }) {
  const saved = savedResult(franchise, g);
  // The real score shows once the game is behind you, or you have noted yours.
  const real = past || saved ? realResult(g) : null;
  return (
    <FixtureCard franchise={franchise} g={{ away: g.away ? me : g.rival, home: g.away ? g.rival : me, date: g.date }} mine records={records}
      score={saved ? (g.away ? [saved[0], saved[1]] : [saved[1], saved[0]]) : undefined}>
      <div className="rc-foot">
        <span>{real && <>{t('En la realidad')}: {scoreText(real)}</>}</span>
        <button onClick={onScore}><Ic as={Pencil} />{saved ? t('Editar') : t('Apuntar resultado')}</button>
      </div>
    </FixtureCard>
  );
}
