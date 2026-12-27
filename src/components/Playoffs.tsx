import { ChevronRight, ListOrdered, Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { myTeam, nickname, teamByAbbr, teamsOf } from '../league';
import { useBigLogo, useLogos } from '../logos';
import {
  HOME_PATTERN, LEAGUE_KEYS, SEEDS, WINS, allSeries, buildBracket, countedGames, gamesBetween, homeIce, leagueKey, leagueName, nextGameDay, playedScore, playoffsEnd,
  playoffsOf, playoffsStart, saveBracket, saveSeeds, seedLabel, seedOrder, seedsBehind, seriesOfTeam, standingsSeeds, strayScores, type Bracket, type Series,
} from '../playoffs';
import type { RealLine } from '../realLeague';
import { shortDate } from '../schedule';
import type { Franchise, LeagueKey, PlayoffGame, Rec, SavePlayoffs } from '../types';
import { getLang, t } from '../i18n';
import BracketArt, { type ArtSeries, type ArtTeam } from './BracketArt';
import { Ic } from './Icon';

type Rows = Record<string, Rec>;

/* Pieces --------------------------------------------------------------------- */

/** Team badge at any size; a dashed box while the team is not known. */
export function Crest({ franchise, id, size, dim }: { franchise: Franchise; id?: string; size: number; dim?: boolean }) {
  const logos = useLogos();
  const team = id ? teamByAbbr(franchise, id) : undefined;
  const box: CSSProperties = { width: size, height: size, fontSize: Math.round(size * 0.34) };
  if (!team) return <span className="po-crest none" style={box}>?</span>;
  const logo = logos[team.abbr];
  return (
    <span className={`po-crest ${logo ? 'logo' : ''} ${dim ? 'dim' : ''}`} title={team.name}
      style={logo ? box : { ...box, background: team.color, boxShadow: `inset 0 -3px 0 ${team.color2}` }}>
      {logo ? <img src={logo} alt={team.abbr} draggable={false} /> : team.abbr}
    </span>
  );
}

export const nameOf = (f: Franchise, id?: string) => {
  const team = id ? teamByAbbr(f, id) : undefined;
  return team ? nickname(team) : id ?? t('Por decidir');
};

export function titleOf(s: Series) {
  if (s.round === 4) return t('Final de la Stanley Cup');
  const side = s.league === 'E' ? t('Este') : t('Oeste');
  if (s.round === 3) return t('Final de conferencia · {side}', { side });
  return t(s.round === 1 ? 'Primera ronda · {side}' : 'Segunda ronda · {side}', { side });
}

/** "Bruins 2-1 Sabres", with the team given (or the one ahead) first. */
export function lineOf(f: Franchise, s: Series, first?: string) {
  const flip = first ? first === s.b : s.y > s.x;
  return flip ? `${nameOf(f, s.b)} ${s.y}-${s.x} ${nameOf(f, s.a)}` : `${nameOf(f, s.a)} ${s.x}-${s.y} ${nameOf(f, s.b)}`;
}

/** «2.º de su división» / «Wild card 1» */
const seedText = (n: number) => { const x = seedLabel(n); return x.startsWith('WC') ? `Wild card ${x.slice(2)}` : t('{n}.º de su división', { n: x }); };

const isIn = (s: Series, team?: string) => !!team && (s.a === team || s.b === team);
const lost = (s: Series, id?: string) => !!s.winner && s.winner !== id;

/* The bracket, drawn --------------------------------------------------------- */

interface PanelProps { franchise: Franchise; bracket: Bracket; onOpen: (s: Series) => void; /** Without its own frame, inside another card. */ bare?: boolean }

/** The bracket of the season, with the East first (BracketArt.tsx draws it). */
export function BracketPanel({ franchise, bracket, onOpen, bare }: PanelProps) {
  const logos = useLogos();
  const { final } = bracket;
  const big = [useBigLogo(final.a ?? ''), useBigLogo(final.b ?? '')];
  const team = (id: string | undefined, logo?: string): ArtTeam | undefined => {
    const x = id ? teamByAbbr(franchise, id) : undefined;
    return id && x ? { id, abbr: x.abbr, name: nickname(x), logo: logo ?? logos[x.abbr], color: x.color, color2: x.color2, seed: bracket.seedOf[id] ? seedLabel(bracket.seedOf[id]) : undefined } : undefined;
  };
  const art = (s: Series): ArtSeries => ({
    key: s.key, x: s.x, y: s.y, winner: s.winner,
    a: team(s.a, s.round === 4 ? big[0] : undefined), b: team(s.b, s.round === 4 ? big[1] : undefined),
    label: s.a && s.b ? `${titleOf(s)}: ${lineOf(franchise, s)}` : titleOf(s),
  });
  const names = { E: t('Este'), W: t('Oeste') };
  const side = (k: LeagueKey) => ({ name: names[k], rounds: bracket.rounds[k].map((list) => list.map(art)) });
  return (
    <section className={bare ? 'po-bare' : 'st-card po-panel'}>
      <BracketArt sides={[side('E'), side('W')]} final={art(final)} finalName={t('Stanley Cup')} me={myTeam(franchise)?.abbr}
        heads={[t('1.ª ronda'), t('2.ª ronda'), t('Final Este'), t('Final Oeste'), t('2.ª ronda'), t('1.ª ronda')]}
        onOpen={(key) => { const s = allSeries(bracket).find((x) => x.key === key); if (s) onOpen(s); }} />
    </section>
  );
}

/* The views ------------------------------------------------------------------ */

const formatText = () => t('Entran los 3 primeros de cada división y 2 wild cards por conferencia. Las cuatro rondas son al mejor de 7.');

/** The bracket the real standings would give on the day of your save. */
export function RealPlayoffs({ franchise, lines }: { franchise: Franchise; lines: RealLine[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const bracket = useMemo(() => {
    const teams = teamsOf(franchise);
    const seeds = { E: seedOrder(lines, teams, 'E'), W: seedOrder(lines, teams, 'W') };
    return seeds.E.length && seeds.W.length ? buildBracket(seeds, () => undefined) : null;
  }, [franchise.teams, lines]);
  if (!bracket) return <p className="st-note">{t('El cuadro sale cuando todos los equipos han jugado algún partido real antes de tu día.')}</p>;
  const shown = open ? allSeries(bracket).find((s) => s.key === open && s.a && s.b) : undefined;
  return (
    <>
      <BracketPanel franchise={franchise} bracket={bracket} onOpen={(s) => setOpen(s.key)} />
      <p className="st-note">{t('Así quedaría si la liga real acabara en tu día.')} {formatText()} {t('Fuente: Wikipedia')}</p>
      {shown && <Sheet title={titleOf(shown)} onClose={() => setOpen(null)}><Scoreboard franchise={franchise} s={shown} bracket={bracket} /></Sheet>}
    </>
  );
}

/** Your save's bracket: seeds from its standings, your series game by game, the others by score. */
export function MyPlayoffs({ franchise, rows, onChange }: { franchise: Franchise; rows?: Rows; onChange: (f: Franchise) => void }) {
  const me = myTeam(franchise)?.abbr;
  const saved = playoffsOf(franchise);
  const seeds = useMemo(() => saveSeeds(saved, rows, teamsOf(franchise)), [saved, rows, franchise.teams]);
  const bracket = useMemo(() => saveBracket(saved, seeds), [saved, seeds]);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const save = (patch: Partial<SavePlayoffs>) => onChange({ ...franchise, playoffs: { ...saved, ...patch } });
  const teams = teamsOf(franchise);
  const now = standingsSeeds(saved, rows, teams);
  const follow = { seeds: now, auto: true, seen: undefined };
  // The standings changed after the seeds were set.
  const behind = seedsBehind(saved, rows, teams);
  const stray = strayScores(bracket, saved);
  const lose = behind.length ? strayScores(saveBracket(saved, now), saved).length - stray.length : 0;
  const moved = behind.flatMap((k) => now[k].flatMap((id, i) => (id && seeds[k][i] !== id ? [`${nameOf(franchise, id)} ${seedLabel(i + 1)}${i < 6 && getLang() === 'es' ? '.º' : ''}`] : [])));

  const seedsSheet = editing && (
    <SeedsSheet franchise={franchise} seeds={seeds} onSave={(s) => save({ seeds: s, auto: false, seen: now })}
      onReset={franchise.playoffs ? () => onChange({ ...franchise, playoffs: undefined }) : undefined} onClose={() => setEditing(false)} />
  );
  if (!LEAGUE_KEYS.some((k) => seeds[k].some(Boolean))) {
    return (
      <>
        <section className="st-card st-empty">
          <h2>{t('El cuadro sale de tu clasificación')}</h2>
          <p>{t('Lee una foto del cuadro o de la clasificación completa de cada conferencia, o pon tú los ocho puestos.')}</p>
          <button className="tool" onClick={() => setEditing(true)}><Ic as={ListOrdered} />{t('Poner los puestos')}</button>
        </section>
        {seedsSheet}
      </>
    );
  }

  const mine = seriesOfTeam(bracket, me);
  const incomplete = LEAGUE_KEYS.some((k) => Array.from({ length: SEEDS }, (_, i) => seeds[k][i]).some((id) => !id));
  const shown = open ? allSeries(bracket).find((s) => s.key === open && s.a && s.b) : undefined;

  return (
    <>
      {behind.length > 0 && (
        <section className="po-behind" role="status">
          <b>{t('Tu clasificación ha cambiado y el cuadro no')}</b>
          <p>{t('En tu clasificación, ahora: {teams}.', { teams: moved.join(', ') })}</p>
          {lose > 0 && <p>{lose === 1 ? t('1 marcador que pusiste es de un cruce que cambia y dejará de contar.') : t('{n} marcadores que pusiste son de cruces que cambian y dejarán de contar.', { n: lose })}</p>}
          <div>
            <button type="button" className="po-cta" onClick={() => save(follow)}>{t('Actualizar el cuadro')}</button>
            <button type="button" onClick={() => save({ seen: now })}>{t('Dejarlo así')}</button>
          </div>
        </section>
      )}
      <BracketPanel franchise={franchise} bracket={bracket} onOpen={(s) => setOpen(s.key)} />
      {mine && <MySeries franchise={franchise} s={mine} onOpen={() => setOpen(mine.key)} />}
      <p className="st-note">
        {(!saved.seeds || saved.auto) && `${t('El cuadro sigue tu clasificación, también si la corriges después.')} `}
        {stray.length > 0 && `${t('No cuentan, porque esos equipos ya no se cruzan: {list}.', { list: stray.map((v) => `${nameOf(franchise, v.a)} ${v.x}-${v.y} ${nameOf(franchise, v.b)}`).join(', ') })} `}
        {incomplete && `${t('Faltan equipos: completa tu clasificación o corrige los puestos.')} `}
        {formatText()} {t('Toca una serie para apuntarla, o lee una foto del cuadro entero.')}
      </p>
      <p className="st-note"><button className="st-link" onClick={() => setEditing(true)}>{t('Corregir los puestos')}</button></p>
      {shown && <SeriesEditor key={shown.key} franchise={franchise} s={shown} bracket={bracket} seeds={seeds} rows={rows} onChange={onChange} onClose={() => setOpen(null)} />}
      {seedsSheet}
    </>
  );
}

/** The sheet of a series, saving what you note in it. */
function SeriesEditor({ franchise, s, bracket, seeds, rows, noting, onChange, onClose }: {
  franchise: Franchise; s: Series; bracket: Bracket; seeds: Record<LeagueKey, string[]>; rows?: Rows; noting?: boolean; onChange: (f: Franchise) => void; onClose: () => void;
}) {
  const saved = playoffsOf(franchise);
  // Noting a result keeps the seeds, but the bracket goes on following the standings unless you corrected them.
  const save = (patch: Partial<SavePlayoffs>) => onChange({ ...franchise, playoffs: { ...saved, seeds, auto: saved.seeds ? saved.auto : true, ...patch } });
  return (
    <SeriesSheet franchise={franchise} s={s} bracket={bracket} rows={rows} noting={noting} onClose={onClose}
      onScore={(x, y) => {
        const series = { ...saved.series };
        if (x + y === 0) delete series[s.key];
        else series[s.key] = { a: s.a!, b: s.b!, x, y };
        save({ series });
      }}
      onGames={(games) => {
        // Noted game by game: the typed score no longer counts.
        const { [s.key]: _, ...series } = saved.series ?? {};
        save({ series, games });
      }} />
  );
}

/** A series of your bracket by its key, to note it from the Agenda and Game Day. */
export function MySeriesSheet({ franchise, seriesKey, rows, noting, onChange, onClose }: { franchise: Franchise; seriesKey: string; rows?: Rows; /** Straight to the result of your next game */ noting?: boolean; onChange: (f: Franchise) => void; onClose: () => void }) {
  const saved = playoffsOf(franchise);
  const seeds = saveSeeds(saved, rows, teamsOf(franchise));
  const bracket = saveBracket(saved, seeds);
  const s = allSeries(bracket).find((x) => x.key === seriesKey && x.a && x.b);
  return s ? <SeriesEditor franchise={franchise} s={s} bracket={bracket} seeds={seeds} rows={rows} noting={noting} onChange={onChange} onClose={onClose} /> : null;
}

/** Where your team is: its series and what to do next. */
function MySeries({ franchise, s, onOpen }: { franchise: Franchise; s: Series; onOpen: () => void }) {
  const me = myTeam(franchise)!.abbr;
  const ready = !!s.a && !!s.b;
  return (
    <section className="st-card po-mine">
      <Crest franchise={franchise} id={me} size={34} />
      <div>
        <b>{ready ? lineOf(franchise, s, me) : nameOf(franchise, me)}</b>
        <small>
          {titleOf(s)}
          {s.winner && ` · ${s.winner !== me ? t('Eliminado') : s.round === 4 ? `🏆 ${t('Campeones')}` : t('Pasa de ronda')}`}
          {!ready && ` · ${t('Esperando rival')}`}
        </small>
      </div>
      {ready && <button className={s.winner ? '' : 'po-cta'} onClick={onOpen}>{s.winner ? t('Ver') : t('Apuntar resultado')}</button>}
    </section>
  );
}

/* Sheets --------------------------------------------------------------------- */

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="modal top hw" onClick={onClose}>
      <div className="sheet po-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="calhead"><h2>{title}</h2><button type="button" className="ghost-dark close" onClick={onClose} aria-label={t('Cerrar')}><X size={20} aria-hidden /></button></div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Both teams with the score between them. */
function Scoreboard({ franchise, s, bracket, first }: { franchise: Franchise; s: Series; bracket: Bracket; first?: string }) {
  const flip = first === s.b;
  const [l, r] = flip ? [s.b!, s.a!] : [s.a!, s.b!];
  const [x, y] = flip ? [s.y, s.x] : [s.x, s.y];
  const side = (id: string) => (
    <div><Crest franchise={franchise} id={id} size={46} dim={lost(s, id)} /><b>{nameOf(franchise, id)}</b><small>{seedText(bracket.seedOf[id])}</small></div>
  );
  return (
    <>
      <div className="po-score">{side(l)}<strong>{x}–{y}</strong>{side(r)}</div>
      <p className="po-state">{s.winner ? t('Serie para {team}', { team: nameOf(franchise, s.winner) }) : t('Al mejor de {n}', { n: WINS * 2 - 1 })}</p>
    </>
  );
}

function SeriesSheet({ franchise, s, bracket, rows, noting, onScore, onGames, onClose }: {
  franchise: Franchise; s: Series; bracket: Bracket; rows?: Rows; noting?: boolean; onScore: (x: number, y: number) => void; onGames: (g: PlayoffGame[]) => void; onClose: () => void;
}) {
  const me = myTeam(franchise)?.abbr;
  const mine = isIn(s, me);
  const rival = s.a === me ? s.b! : s.a!;
  const noted = mine ? playedScore(gamesBetween(playoffsOf(franchise), me!, rival)) : [0, 0];
  /** The score was typed, not worked out from your games. */
  const byHand = mine && s.x + s.y > noted[0] + noted[1];
  const [scoreOnly, setScoreOnly] = useState(!mine || byHand);
  const first = mine ? me : undefined;
  return (
    <Sheet title={titleOf(s)} onClose={onClose}>
      <Scoreboard franchise={franchise} s={s} bracket={bracket} first={first} />
      {scoreOnly ? (
        <>
          <ScoreEditor franchise={franchise} s={s} first={first} onSave={(x, y) => { onScore(x, y); onClose(); }} />
          {mine && (
            <button type="button" className="st-link po-switch" onClick={() => { if (byHand) onScore(0, 0); setScoreOnly(false); }}>
              {byHand ? t('Olvidar este marcador y apuntar partido a partido') : t('Apuntar partido a partido')}
            </button>
          )}
        </>
      ) : (
        <>
          <GameList franchise={franchise} s={s} bracket={bracket} me={me!} rival={rival} rows={rows} noting={noting} onGames={onGames} />
          <button type="button" className="st-link po-switch" onClick={() => setScoreOnly(true)}>{t('Poner solo el marcador de la serie')}</button>
        </>
      )}
    </Sheet>
  );
}

/** Score of a series without its games: one win at a time, or straight to how it ended. */
function ScoreEditor({ franchise, s, first, onSave }: { franchise: Franchise; s: Series; first?: string; onSave: (x: number, y: number) => void }) {
  const [x, setX] = useState(s.x);
  const [y, setY] = useState(s.y);
  const need = WINS;
  const teams = [{ id: s.a!, value: x, set: setX, other: y, setOther: setY }, { id: s.b!, value: y, set: setY, other: x, setOther: setX }];
  if (first === s.b) teams.reverse();
  const winner = x >= need ? s.a : y >= need ? s.b : undefined;
  return (
    <div className="po-editor">
      {teams.map((m) => {
        const name = nameOf(franchise, m.id);
        return (
          <div key={m.id} className="po-team">
            <div>
              <Crest franchise={franchise} id={m.id} size={28} /><b>{name}</b>
              <button type="button" disabled={m.value === 0} aria-label={t('Una victoria menos para {team}', { team: name })} onClick={() => m.set(m.value - 1)}><Minus size={16} aria-hidden /></button>
              <strong>{m.value}</strong>
              <button type="button" disabled={m.value >= need || (m.value === need - 1 && m.other >= need)} aria-label={t('Una victoria más para {team}', { team: name })} onClick={() => m.set(m.value + 1)}><Plus size={16} aria-hidden /></button>
            </div>
            <div>
              <small>{t('Ganan')}</small>
              {Array.from({ length: need }, (_, i) => {
                const on = m.value === need && m.other === i;
                return <button key={i} type="button" className={on ? 'on' : ''} aria-pressed={on} aria-label={`${name} ${need}-${i}`} onClick={() => { m.set(need); m.setOther(i); }}>{need}-{i}</button>;
              })}
            </div>
          </div>
        );
      })}
      <button type="button" className="iamon" onClick={() => onSave(x, y)}>{winner ? t('Guardar: serie para {team}', { team: nameOf(franchise, winner) }) : t('Guardar')}</button>
    </div>
  );
}

/** Your series: each game with where it is played and its score. */
function GameList({ franchise, s, bracket, me, rival, rows, noting, onGames }: {
  franchise: Franchise; s: Series; bracket: Bracket; me: string; rival: string; rows?: Rows; noting?: boolean; onGames: (g: PlayoffGame[]) => void;
}) {
  const saved = playoffsOf(franchise);
  // Games against a team you no longer meet do not take a day: one noted that same day replaces them.
  const counted = countedGames(bracket, saved);
  const all = saved.games ?? [];
  const played = gamesBetween(saved, me, rival);
  const others = all.filter((g) => !((g.team === me && g.rival === rival) || (g.team === rival && g.rival === me)));
  const taken = new Set(counted.filter((g) => g.team === me || g.rival === me).map((g) => g.date));
  const host = homeIce(s, bracket, rows);
  const [editing, setEditing] = useState<number | null>(noting && !s.winner ? played.length : null);
  return (
    <ol className="po-games">
      {HOME_PATTERN.map((hostsHome, i) => {
        const g = played[i] as PlayoffGame | undefined;
        if (!g && s.winner) return null;
        const next = i === played.length;
        const home = g ? !g.away : host === undefined ? undefined : hostsHome === (host === me);
        const sure = i < WINS + Math.min(s.x, s.y);
        return (
          <li key={i}>
            <div className="po-game">
              <b>{t('Partido {n}', { n: i + 1 })}</b>
              <small>{home === undefined ? '' : home ? t('En casa') : t('Fuera')}{g && ` · ${shortDate(g.date)}`}</small>
              {g ? (
                <button type="button" className={`po-result ${g.goals > g.rivalGoals ? 'w' : 'l'}`} onClick={() => setEditing(editing === i ? null : i)}>{g.goals > g.rivalGoals ? t('G') : t('P')} {g.goals}-{g.rivalGoals}{g.ot ? ` ${t('(prór.)')}` : ''}</button>
              ) : next ? (
                editing !== i && <button type="button" className="po-cta" onClick={() => setEditing(i)}>{t('Apuntar resultado')}<ChevronRight size={16} aria-hidden /></button>
              ) : <small>{sure ? t('Por jugar') : t('Si hace falta')}</small>}
            </div>
            {editing === i && (g || next) && (
              <GameForm key={g?.date ?? 'new'} franchise={franchise} rival={rival} game={g} home={home ?? true}
                day={g?.date ?? nextGameDay({ ...saved, games: counted }, franchise.season, me, rival, s.round, franchise.currentDate)}
                taken={(d) => d !== g?.date && taken.has(d)}
                onDelete={g && (() => { onGames([...others, ...played.filter((x) => x !== g)]); setEditing(null); })}
                onSave={(v) => { onGames([...others.filter((x) => counted.includes(x) || x.date !== v.date), ...played.filter((x) => x !== g), { ...v, team: me, rival }]); setEditing(null); }} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function GameForm({ franchise, rival, game, day: firstDay, home: firstHome, taken, onSave, onDelete }: {
  franchise: Franchise; rival: string; game?: PlayoffGame; day: string; home: boolean; /** There is another game that day. */ taken: (day: string) => boolean;
  onSave: (g: Pick<PlayoffGame, 'date' | 'away' | 'goals' | 'rivalGoals' | 'ot'>) => void; onDelete?: () => void;
}) {
  const [day, setDay] = useState(firstDay);
  const [home, setHome] = useState(firstHome);
  const [us, setUs] = useState(game ? String(game.goals) : '');
  const [them, setThem] = useState(game ? String(game.rivalGoals) : '');
  const [ot, setOt] = useState(!!game?.ot);
  const close = us !== '' && them !== '' && Math.abs(Number(us) - Number(them)) === 1;
  const from = playoffsStart(franchise.season);
  const to = playoffsEnd(franchise.season);
  const busy = taken(day);
  const dayOk = day >= from && day <= to && !busy;
  const typed = us !== '' && them !== '';
  const valid = typed && us !== them && dayOk;
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 2);
  return (
    <form className="po-form" onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ date: day, away: !home, goals: Number(us), rivalGoals: Number(them), ...(close && ot ? { ot: 1 as const } : {}) }); }}>
      <label>{t('Tus goles')}<input autoFocus inputMode="numeric" autoComplete="off" value={us} onChange={(e) => setUs(digits(e.target.value))} /></label>
      <label>{nameOf(franchise, rival)}<input inputMode="numeric" autoComplete="off" value={them} onChange={(e) => setThem(digits(e.target.value))} /></label>
      <label>{t('Día')}<input type="date" min={from} max={to} value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <label>{t('Dónde')}<select value={home ? 'h' : 'a'} onChange={(e) => setHome(e.target.value === 'h')}><option value="h">{t('En casa')}</option><option value="a">{t('Fuera')}</option></select></label>
      {typed && us === them && <p className="error">{t('En playoffs se juega hasta que marca alguien: revisa el marcador.')}</p>}
      <label className={`ot-check ${close ? '' : 'off'}`}><input type="checkbox" checked={close && ot} disabled={!close} onChange={(e) => setOt(e.target.checked)} />{t('En la prórroga')}</label>
      {!dayOk && <p className="error">{busy ? t('Ese día ya tienes otro partido.') : t('Ese día no es de playoffs.')}</p>}
      <div>
        {onDelete && <button type="button" className="danger" onClick={onDelete}>{t('Borrar')}</button>}
        <button type="submit" className="po-cta" disabled={!valid}>{t('Guardar')}</button>
      </div>
    </form>
  );
}

/** The seeds of both conferences, to correct a tie the standings cannot break or to type them. */
function SeedsSheet({ franchise, seeds, onSave, onReset, onClose }: {
  franchise: Franchise; seeds: Record<LeagueKey, string[]>; onSave: (s: Record<LeagueKey, string[]>) => void;
  /** Forgets seeds, scores and games: the bracket follows the standings again. */ onReset?: () => void; onClose: () => void;
}) {
  const [league, setLeague] = useState<LeagueKey>(leagueKey(myTeam(franchise)?.league));
  const [asking, setAsking] = useState(false);
  const full = (k: LeagueKey) => Array.from({ length: SEEDS }, (_, i) => seeds[k][i] ?? '');
  const [value, setValue] = useState<Record<LeagueKey, string[]>>({ E: full('E'), W: full('W') });
  const list = teamsOf(franchise).filter((x) => x.league === leagueName(league)).sort((a, b) => nickname(a).localeCompare(nickname(b)));
  // Choosing a team that already has a seed swaps the two.
  const pick = (i: number, id: string) => setValue((v) => {
    const next = [...v[league]];
    const at = id ? next.indexOf(id) : -1;
    if (at >= 0) next[at] = next[i];
    next[i] = id;
    return { ...v, [league]: next };
  });
  return (
    <Sheet title={t('Puestos de playoffs')} onClose={onClose}>
      <p className="calsub">{t('Primero la división del mejor líder (1.º, 2.º y 3.º), después la otra y al final las dos wild cards. Si dos equipos están empatados, ponlos en el orden que sale en tu partida.')}</p>
      <div className="st-modes" role="tablist">
        {LEAGUE_KEYS.map((k) => <button key={k} type="button" role="tab" aria-selected={league === k} className={league === k ? 'on' : ''} onClick={() => setLeague(k)}>{t(leagueName(k))}</button>)}
      </div>
      {value[league].map((id, i) => (
        <label key={i} className="po-pick">
          <span>{seedLabel(i + 1)}</span><Crest franchise={franchise} id={id || undefined} size={28} />
          <select value={id} onChange={(e) => pick(i, e.target.value)} aria-label={seedText(i + 1)}>
            <option value="">–</option>
            {list.map((x) => <option key={x.abbr} value={x.abbr}>{nickname(x)}</option>)}
          </select>
        </label>
      ))}
      {asking ? (
        <>
          <p className="muted">{t('Se borrarán los puestos, los marcadores y los partidos de playoffs que has apuntado.')}</p>
          <div className="po-foot"><button type="button" onClick={() => setAsking(false)}>{t('Cancelar')}</button><button type="button" className="danger" onClick={() => { onReset?.(); onClose(); }}>{t('Reiniciar el cuadro')}</button></div>
        </>
      ) : (
        <div className="po-foot">
          {onReset && <button type="button" className="danger" onClick={() => setAsking(true)}>{t('Empezar de nuevo')}</button>}
          <button type="button" className="po-cta" onClick={() => { onSave(value); onClose(); }}>{t('Guardar')}</button>
        </div>
      )}
    </Sheet>
  );
}
