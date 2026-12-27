import { Ic, Puck } from './Icon';
import { ArrowLeftRight, BarChart3, CalendarDays, Camera, ChevronDown, Images, ListOrdered, Loader2, Sparkles, Swords, Network, TriangleAlert, Trophy, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FREE_AGENT, type Franchise, type GamePreview, type GameStats, type LeaderLine, type LeaderStat, type Rec, type Score, type Player, type Position } from '../types';
import { myTeam, nickname, rivalTeams, teamByAbbr, teamsOf } from '../league';
import { putGames } from '../mySchedule';
import { gameKey, shortDate, weekday, type Game, type Schedule } from '../schedule';
import { CELLS, cellOk, mergeDrafts, previewOf, swapSides, type CellId, type PreviewDraft } from '../preview';
import { STATS, cleanStat, cleanStats } from '../gameStats';
import { readSyncPhoto, type FinalStats, type GameRow, type PhotoRead, type ResultRow, type StandRow } from '../photoSync';
import { olderStandings, placed, saveRows, withRows } from '../saveStandings';
import { lastLikelyDay, leagueKey, leagueRow, opponentIn, scoreOf, type LeagueRow } from '../leagueResults';
import { LEADER_STATS, cleanLeader, leaderStat } from '../leaders';
import type { LeaderRow } from '../leadersOcr';
import { matchPlayer } from '../players';
import { scoreText } from '../gameday';
import { newId } from '../storage';
import { noteXFactors, type XFactorRow } from '../xfactors';
import { BracketRows, useBracketReview } from './BracketPhoto';
import TeamSelect from './TeamSelect';
import MatchupPick from './MatchupPick';
import { t } from '../i18n';

/** Phone or tablet: the photo buttons open the camera straight away. */
export const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/**
 * «Sincroniza con fotos», as in the basketball app: one button for every screen of your save.
 * On a phone or tablet the camera opens straight away (with «Galería» beside it); on a PC, the files.
 * Several photos at once; the app tells which screen each one is and shows one review.
 */
export default function SyncPhotos({ franchise, schedule, onChange, compact = false, ask }: {
  franchise: Franchise; schedule: Schedule; onChange: (f: Franchise) => void; compact?: boolean; /** What the button says when it asks for one screen */ ask?: { title: string; text: string };
}) {
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[] | null>(null);
  const touch = isTouch();
  const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (list.length) setFiles(list);
  };
  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={onFiles} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
      {compact ? (
        <button className="tool" onClick={() => (touch ? camera : input).current?.click()}><Ic as={Camera} />{t('Leer foto')}</button>
      ) : (
        <div className="syncbtn">
          <button className="sb-main" onClick={() => (touch ? camera : input).current?.click()}>
            <span className="sb-icon" aria-hidden><Camera size={22} strokeWidth={2} /></span>
            <span className="sb-text">
              <b>{ask?.title ?? t('Sincroniza con fotos')}</b>
              <small>{ask?.text ?? (touch ? t('Haz una foto a la tele: clasificación, calendario, resultados, playoffs o plantillas') : t('Clasificación, calendario, resultados, playoffs y plantillas de tu partida, todo a la vez'))}</small>
            </span>
          </button>
          {touch && <button className="sb-gallery" onClick={() => input.current?.click()}><Images size={20} strokeWidth={2} aria-hidden /><small>{t('Galería')}</small></button>}
        </div>
      )}
      {files && <SyncSheet franchise={franchise} schedule={schedule} onChange={onChange} files={files} onClose={() => setFiles(null)} />}
    </>
  );
}

interface Photo { url: string; status: 'waiting' | 'reading' | 'done' | 'error'; progress: number; read?: PhotoRead; found: number }
type Kind = NonNullable<PhotoRead['kind']>;

/**
 * One review for every photo, as in the basketball app: photos are read one after another
 * (you can add more while it reads), each one says which screen it is, and every kind of data
 * gets its own section that you can switch off before applying it all at once.
 */
function SyncSheet({ franchise, schedule, onChange, files, onClose }: {
  franchise: Franchise; schedule: Schedule; onChange: (f: Franchise) => void; files: File[]; onClose: () => void;
}) {
  const me = myTeam(franchise);
  const games = useMemo(() => (me ? schedule[me.abbr] ?? [] : []), [schedule, me]);
  const saved = saveRows(franchise, games) ?? {};
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [stand, setStand] = useState<StandRow[]>([]);
  /** Teams of each photo of the standings, from top to bottom: level teams are saved in that order. */
  const [tables, setTables] = useState<string[][]>([]);
  const [results, setResults] = useState<ResultRow[]>([]);
  /** Latest day of the save that a photo says. */
  const [day, setDay] = useState('');
  const [useDay, setUseDay] = useState(true);
  /** Games for your calendar, from the second season on */
  const [calendar, setCalendar] = useState<GameRow[]>([]);
  const [useCalendar, setUseCalendar] = useState(true);
  const [allGames, setAllGames] = useState(false);
  const [rosters, setRosters] = useState<{ team: string; rows: PhotoRead['roster'] }[]>([]);
  const [use, setUse] = useState<Record<Kind, boolean>>({ standings: true, results: true, calendar: true, scores: true, hub: true, playoffs: true, roster: true, xfactors: true, final: true, matchup: true, leaders: true });
  const [open, setOpen] = useState<Record<Kind, boolean>>({ standings: false, results: true, calendar: true, scores: false, hub: true, playoffs: false, roster: false, xfactors: true, final: true, matchup: true, leaders: false });
  /** Players with X-Factors that the photos show */
  const [stars, setStars] = useState<(XFactorRow & { include: boolean })[]>([]);
  /** Stats of your games, by the key of the game */
  const [finals, setFinals] = useState<Record<string, FinalStats>>({});
  /** What the game says before your games, by the key of the game */
  const [previews, setPreviews] = useState<Record<string, PreviewDraft>>({});
  /** League leaders, a list for each photo. `stat`: '' until you say which one, when its title was not read */
  const [leaders, setLeaders] = useState<{ stat: LeaderStat | ''; rows: LeaderRow[] }[]>([]);
  /** Results of the other teams */
  const [league, setLeague] = useState<LeagueRow[]>([]);
  const [done, setDone] = useState('');
  /** The standings these photos leave: the bracket is checked against them. */
  const rowsNow = useMemo(() => {
    const read = use.standings ? stand.filter((r) => r.include) : [];
    if (!read.length) return saved;
    const rows = Object.fromEntries(read.map((r) => [r.abbr, [r.w, r.l, r.otl] as Rec]));
    return placed({ ...saved, ...rows }, teamsOf(franchise), tables.map((l) => l.filter((x) => rows[x])), saved);
  }, [franchise, games, stand, tables, use.standings]); // eslint-disable-line react-hooks/exhaustive-deps
  const bracket = useBracketReview(franchise, rowsNow);
  const touch = isTouch();

  const queue = useRef<{ file: File; index: number }[]>([]);
  const count = useRef(0);
  const busy = useRef(false);
  const alive = useRef(true);
  const urls = useRef<string[]>([]);
  const more = useRef<HTMLInputElement>(null);
  const moreCamera = useRef<HTMLInputElement>(null);
  // The reading loop outlives renders: it reads the latest franchise from here.
  const latest = useRef({ franchise, games });
  latest.current = { franchise, games };

  const patch = (i: number, p: Partial<Photo>) => setPhotos((prev) => prev.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const take = (read: PhotoRead) => {
    if (read.kind === 'standings' || read.kind === 'calendar' || read.kind === 'scores' || read.kind === 'hub' || read.kind === 'leaders') {
      setStand((prev) => {
        // Between two photos with the same team, the one that was read well, and then the one with more games.
        const count = (r: StandRow) => r.w + r.l + r.otl;
        const better = read.standings.filter((r) => {
          const was = prev.find((x) => x.abbr === r.abbr);
          return !was || (was.status === 'check') !== (r.status === 'check') ? !was || r.status !== 'check' : count(r) >= count(was);
        });
        return [...prev.filter((x) => !better.some((r) => r.abbr === x.abbr)), ...better];
      });
      const table = read.table ?? (read.kind === 'standings' ? read.standings.map((r) => r.abbr) : []);
      if (table.length) setTables((prev) => [...prev, table]);
    }
    if (read.date) setDay((prev) => (read.date! > prev ? read.date! : prev));
    if (read.results.length && (read.kind === 'results' || read.kind === 'calendar' || read.kind === 'scores' || read.kind === 'final' || read.kind === 'hub' || read.kind === 'matchup')) setResults((prev) => [
      // The end of a game does not say if it went past regulation: another photo of the same result does.
      ...prev.map((x) => { const same = read.results.find((r) => r.key === x.key && r.mine === x.mine && r.theirs === x.theirs); return same && x.askOt && !same.askOt ? { ...x, askOt: undefined, ot: same.ot } : x; }),
      ...read.results.filter((r) => !prev.some((x) => x.key === r.key)),
    ]);
    if (read.schedule) setCalendar((prev) => {
      // A month also shows the last days of the one before and the first of the next: the reading that says more stays.
      const worth = (r: GameRow) => Number(!!r.rival) * 2 + Number(!r.check);
      const next = new Map(prev.map((r) => [r.date, r]));
      for (const r of read.schedule!) { const was = next.get(r.date); if (!was || worth(r) > worth(was)) next.set(r.date, { ...r, result: r.result ?? was?.result }); }
      return [...next.values()].sort((a, b) => a.date.localeCompare(b.date));
    });
    if (read.league) setLeague((prev) => {
      const rows = read.league!.map((g) => leagueRow(g, schedule, lastLikelyDay(latest.current.franchise, read.date)));
      // Two photos of the same game: the one that was read well.
      return [...prev.map((x) => { const again = rows.find((r) => leagueKey(r) === leagueKey(x)); return again && x.check && !again.check ? again : x; }), ...rows.filter((r) => !prev.some((x) => leagueKey(x) === leagueKey(r)))];
    });
    const { final } = read;
    if (final?.game) setFinals((prev) => ({ ...prev, [gameKey(final.game!)]: final }));
    const { preview } = read;
    if (preview?.game) setPreviews((prev) => { const key = gameKey(preview.game!); return { ...prev, [key]: mergeDrafts(prev[key], preview) }; });
    if (read.xfactors) setStars((prev) => {
      const got = read.xfactors!.players;
      return [...prev.map((x) => ({ ...x, abilities: got.find((r) => r.id === x.id)?.abilities ?? x.abilities })), ...got.filter((r) => !prev.some((x) => x.id === r.id)).map((r) => ({ ...r, include: true }))];
    });
    if (read.leaders) setLeaders((prev) => {
      // Two photos of the same stat: the last one.
      const { stat = '', rows } = read.leaders!;
      return [...prev.filter((x) => !stat || x.stat !== stat), { stat, rows }];
    });
    if (read.bracket) bracket.add(read.bracket);
    if (read.kind === 'roster') {
      const { franchise: f, games: gs } = latest.current;
      const next = gs.find((g) => g.date >= (f.currentDate ?? ''));
      const team = read.rosterTeam ?? (gs.length && next ? teamByAbbr(f, next.rival)?.name : undefined) ?? '';
      setRosters((prev) => [...prev, { team, rows: read.roster }]);
    }
  };

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    while (queue.current.length && alive.current) {
      const { file, index } = queue.current.shift()!;
      patch(index, { status: 'reading' });
      try {
        const { franchise: f, games: gs } = latest.current;
        const read = await readSyncPhoto(file, f, gs, (pr) => alive.current && patch(index, { progress: pr }), opponentIn(schedule));
        if (!alive.current) break;
        const found = read.kind === 'standings' || read.kind === 'scores' || read.kind === 'hub' ? read.standings.length : read.kind === 'results' || read.kind === 'calendar' ? read.results.length + (read.schedule?.length ?? 0) + (read.known ?? 0) : read.kind === 'roster' ? read.roster.length : read.kind === 'xfactors' ? read.xfactors?.players.length ?? 0 : read.kind === 'leaders' ? read.leaders?.rows.length ?? 0 : read.kind === 'final' || read.kind === 'matchup' ? 1 : read.bracket?.found ?? 0;
        patch(index, { status: 'done', progress: 1, read, found });
        take(read);
      } catch {
        if (alive.current) patch(index, { status: 'error' });
      }
    }
    busy.current = false;
  };

  const enqueue = (list: File[]) => {
    const added = list.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { file, index: count.current++, url };
    });
    setPhotos((prev) => [...prev, ...added.map(({ url }) => ({ url, status: 'waiting' as const, progress: 0, found: 0 }))]);
    queue.current.push(...added.map(({ file, index }) => ({ file, index })));
    void run();
  };

  useEffect(() => {
    alive.current = true;
    enqueue(files);
    return () => {
      alive.current = false;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onMore = (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (list.length) enqueue(list);
  };

  // Standings: folded, only what needs a look (doubtful readings first, then the teams that change).
  const setRow = (abbr: string, p: Partial<StandRow>) => setStand((prev) => prev.map((r) => (r.abbr === abbr ? { ...r, ...p } : r)));
  const doubtful = stand.filter((r) => r.status === 'check');
  const changed = stand.filter((r) => { const b = saved[r.abbr]; return !b || b[0] !== r.w || b[1] !== r.l || b[2] !== r.otl; });
  const standShown = open.standings ? stand : [...doubtful, ...changed.filter((r) => !doubtful.includes(r))].slice(0, Math.max(3, doubtful.length));
  const resultsToSave = results.filter((r) => r.include && r.game);
  const rosterRows = rosters.reduce((n, r) => n + r.rows.filter((x) => x.include).length, 0);

  const starsToSave = stars.filter((x) => x.include);

  const finalList = Object.entries(finals);
  const statsToSave = finalList.flatMap(([key, x]) => { const stats = cleanStats(x.stats); return stats ? [[key, stats] as [string, GameStats]] : []; });
  /** Numbers not read, not clear or badly written. */
  const badStat = (x: FinalStats, s: (typeof STATS)[number], side: 0 | 1) => x.doubts.includes(`${s.key}-${side}`) || !cleanStat(s.format, x.stats[s.key]?.[side] ?? '');
  const statDoubts = finalList.reduce((n, [, x]) => n + STATS.reduce((m, s) => m + Number(badStat(x, s, 0)) + Number(badStat(x, s, 1)), 0), 0);
  const setStat = (key: string, s: (typeof STATS)[number], side: 0 | 1, value: string) => setFinals((prev) => {
    const x = prev[key], pair: [string, string] = [...(x.stats[s.key] ?? ['', ''])];
    pair[side] = value;
    return { ...prev, [key]: { ...x, stats: { ...x.stats, [s.key]: pair }, doubts: x.doubts.filter((d) => d !== `${s.key}-${side}`) } };
  });

  const previewList = Object.entries(previews);
  const previewsToSave = previewList.flatMap(([key, x]) => { const p = previewOf(x); return p ? [[key, p] as [string, GamePreview]] : []; });
  const badCell = (x: PreviewDraft, id: CellId, side: 0 | 1) => x.doubts.includes(`${id}-${side}`) || !cellOk(id, x.cells[id]?.[side] ?? '');
  const previewDoubts = previewList.reduce((n, [, x]) => n + Number(!!x.guess) + Number(x.doubts.includes('star')) + x.doubts.filter((d) => d.startsWith('leader')).length
    + CELLS.reduce((m, c) => m + (x.cells[c.id] ? Number(badCell(x, c.id, 0)) + Number(badCell(x, c.id, 1)) : 0), 0), 0);
  const setPreview = (key: string, change: (x: PreviewDraft) => PreviewDraft) => setPreviews((prev) => ({ ...prev, [key]: change(prev[key]) }));
  /** The games a preview can be about: from the day of your save, or the one read if it is earlier. */
  const comingGames = (own: Game) => games.filter((g) => g.date >= [own.date, franchise.currentDate ?? own.date].sort()[0]).slice(0, 25);
  const movePreview = (from: string, to: string) => setPreviews(({ [from]: x, ...rest }) => {
    const game = games.find((g) => gameKey(g) === to);
    return game ? { ...rest, [to]: mergeDrafts(rest[to], { ...x, game, rival: game.rival }) } : { [from]: x, ...rest };
  });
  const putAt = (pair: [string, string] | undefined, side: 0 | 1, value: string): [string, string] => (side ? [pair?.[0] ?? '', value] : [value, pair?.[1] ?? '']);

  const goodLeader = (stat: LeaderStat | '', r: LeaderRow) => !!r.name.trim() && !!r.team && /^\d{1,2}$/.test(r.gp) && !!stat && cleanLeader(stat, r.value) !== null;
  const leadersToSave = leaders.flatMap(({ stat, rows }) => (stat && rows.every((r) => goodLeader(stat, r))
    ? [[stat, rows.map((r): LeaderLine => ({ name: r.name.trim(), team: r.team, gp: Number(r.gp), value: cleanLeader(stat, r.value)! }))] as const] : []));
  const leaderDoubts = leaders.reduce((n, x) => n + Number(!x.stat) + x.rows.filter((r) => r.check || (x.stat && !goodLeader(x.stat, r))).length, 0);
  const setLeader = (i: number, j: number, p: Partial<LeaderRow>) => setLeaders((prev) => prev.map((x, k) => (k === i ? { ...x, rows: x.rows.map((r, m) => (m === j ? { ...r, check: false, ...p } : r)) } : x)));

  const calendarToSave = calendar.filter((r) => r.include && r.rival);
  const calendarDoubts = calendar.filter((r) => r.check);
  const calendarShown = allGames ? calendar : [...calendarDoubts, ...calendar.filter((r) => !r.check)].slice(0, Math.max(4, calendarDoubts.length)).sort((a, b) => a.date.localeCompare(b.date));
  const setRival = (date: string, p: Partial<GameRow>) => setCalendar((prev) => prev.map((r) => (r.date === date ? { ...r, ...p } : r)));

  const leagueToSave = league.flatMap((r) => { const s = r.include && scoreOf(r); return s ? [[leagueKey(r), s] as [string, Score]] : []; });
  const leagueDoubts = league.filter((r) => r.check);
  const leagueShown = open.scores ? league : [...leagueDoubts, ...league.filter((r) => !r.check)].slice(0, Math.max(3, leagueDoubts.length));
  const setGame = (key: string, p: Partial<LeagueRow>) => setLeague((prev) => prev.map((r) => (leagueKey(r) === key ? { ...r, ...p } : r)));

  const reading = photos.some((p) => p.status === 'waiting' || p.status === 'reading');
  const standToSave = stand.filter((r) => r.include);
  const newDay = day && day !== franchise.currentDate ? day : '';
  const willApply = (useDay && !!newDay) || (useCalendar && calendarToSave.length > 0) || (use.standings && standToSave.length > 0) || (use.results && resultsToSave.length > 0) || (use.playoffs && bracket.has) || (use.roster && rosterRows > 0) || (use.xfactors && starsToSave.length > 0) || (use.final && statsToSave.length > 0) || (use.matchup && previewsToSave.length > 0) || (use.scores && leagueToSave.length > 0) || (use.leaders && leadersToSave.length > 0);
  const bracketOk = !use.playoffs || !bracket.has || bracket.valid;

  const apply = () => {
    let f = { ...franchise };
    let n = 0;
    if (useDay && newDay) { f.currentDate = newDay; n++; }
    if (useCalendar && calendarToSave.length) {
      f = putGames(f, Object.fromEntries(calendarToSave.map((r) => [r.date, { rival: r.rival, away: r.away }])));
      const played = calendarToSave.flatMap((r) => (r.result ? [[`${r.date}-${r.rival}`, r.result] as [string, Score]] : []));
      if (played.length) f.results = { ...f.results, ...Object.fromEntries(played) };
      n += calendarToSave.length;
    }
    if (use.standings && standToSave.length) {
      const rows = Object.fromEntries(standToSave.map((r) => [r.abbr, [r.w, r.l, r.otl] as Rec]));
      const lists = tables.map((l) => l.filter((x) => rows[x]));
      // A photo with your team says how many of your games it holds; without it, the results noted so far count as held.
      f = me && rows[me.abbr]
        ? { ...f, saveStandings: { date: f.currentDate ?? '', rows: placed({ ...franchise.saveStandings?.rows, ...rows }, teamsOf(franchise), lists, saved), sorted: true, before: olderStandings(f, f.currentDate ?? '') } }
        : withRows(f, { ...saved, ...rows }, lists, saved);
      n += standToSave.length;
    }
    if (use.results && resultsToSave.length) {
      f.results = { ...(f.results ?? {}), ...Object.fromEntries(resultsToSave.map((r) => [r.key, (r.ot ? [r.mine, r.theirs, 1] : [r.mine, r.theirs]) as Score])) };
      n += resultsToSave.length;
    }
    if (use.playoffs && bracket.has) {
      f = bracket.apply(f);
      n += bracket.list.filter((r) => r.changed).length;
    }
    if (use.roster) for (const r of rosters) {
      const mine = r.team === '' || r.team === me?.name;
      const team = mine ? undefined : r.team;
      let read = 0;
      let players = [...f.players];
      for (const x of r.rows.filter((x) => x.include)) {
        read++;
        const own = players.filter((p) => p.team === team);
        const old = matchPlayer(x.name, own, players);
        if (old) {
          // Keep what you already had (position, ratings) and what the photo does not show.
          const upd: Player = { ...old, seen: f.season, potential: x.potential ?? old.potential, contract: contractOf(x, old, team), overall: x.ovr ?? old.overall, estimated: x.ovr ? undefined : old.estimated, age: x.age ?? old.age, shoots: x.shoots ?? old.shoots, team };
          players = players.map((p) => (p.id === old.id ? upd : p));
        } else {
          const p: Player = {
            id: newId(), name: x.name, primaryPosition: (x.pos || 'C') as Position, secondaryPositions: [], age: x.age ?? 27, overall: x.ovr ?? 72,
            potential: x.potential, shoots: x.shoots ?? 'L', level: 'NHL', ratings: {},
            contract: contractOf(x, undefined, team), team, seen: f.season,
          };
          players = [...players, p];
        }
      }
      f = { ...f, players };
      n += read;
    }
    if (use.xfactors && starsToSave.length) { f = noteXFactors(f, starsToSave); n += starsToSave.length; }
    if (use.scores && leagueToSave.length) { f.leagueResults = { ...f.leagueResults, ...Object.fromEntries(leagueToSave) }; n += leagueToSave.length; }
    if (use.leaders && leadersToSave.length) {
      f.leaders = { ...f.leaders, ...Object.fromEntries(leadersToSave.map(([stat, rows]) => [stat, { date: f.currentDate ?? '', rows }])) };
      n += leadersToSave.reduce((sum, [, rows]) => sum + rows.length, 0);
    }
    if (use.final && statsToSave.length) { f.gameStats = { ...f.gameStats, ...Object.fromEntries(statsToSave) }; n += statsToSave.length; }
    if (use.matchup && previewsToSave.length) {
      f.previews = { ...f.previews, ...Object.fromEntries(previewsToSave.map(([key, p]) => [key, { ...f.previews?.[key], ...p }])) };
      n += previewsToSave.length;
    }
    onChange(f);
    setDone(t('Listo: {n} datos actualizados.', { n }));
  };

  const foundLabel = (p: Photo) =>
    p.read?.league?.length ? t('{n} partidos leídos', { n: p.read.league.length + p.read.results.length })
      : p.read?.kind === 'standings' || p.read?.kind === 'scores' || p.read?.kind === 'hub' || p.read?.kind === 'playoffs' ? t('{n} equipos leídos', { n: p.found })
      : p.read?.schedule && p.read.kind === 'calendar' ? t('{n} partidos leídos', { n: p.found })
      : p.read?.kind === 'results' || p.read?.kind === 'calendar' ? t('{n} resultados leídos', { n: p.found })
        : p.read?.kind === 'roster' || p.read?.kind === 'xfactors' || p.read?.kind === 'leaders' ? t('{n} jugadores leídos', { n: p.found })
          : p.read?.kind === 'final' ? p.read.results[0]?.raw ?? t('Estadísticas')
            : p.read?.kind === 'matchup' ? (p.read.preview?.game ? `vs ${p.read.preview.rival}` : t('Sin partido que encaje'))
            : p.read?.trade ? t('Traspaso') : t('No reconocida');

  return createPortal(
    <div className="modal top hw" onClick={onClose}>
      <div className="sheet syncsheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t('Revisa la sincronización')}>
        <div className="sy-top">
          <div className="calhead">
            <h2>{t('Revisa la sincronización')}</h2>
            <button className="ghost-dark close" onClick={onClose} aria-label={t('Cerrar')}><X size={20} aria-hidden /></button>
          </div>
          <p className="calsub">{t('Una sola revisión para todas las fotos. Corrige lo que haga falta y aplícalo todo de una vez.')}</p>
        </div>

        <div className="sy-body">
          <div className="sy-strip">
            {photos.map((p, i) => (
              <figure key={i} className="sy-photo">
                <div className="sy-thumb">
                  <img src={p.url} alt="" />
                  {p.status !== 'done' ? (
                    <div className="sy-over">
                      {p.status === 'error'
                        ? <><TriangleAlert size={16} aria-hidden />{t('No se pudo leer')}</>
                        : <><Loader2 size={16} className="spin" aria-hidden />{p.status === 'waiting' ? t('En cola') : `${Math.round(p.progress * 100)}%`}</>}
                    </div>
                  ) : (
                    <span className={`sy-kind ${p.read?.kind ? '' : 'warn'}`}>{p.read?.kind ? KIND_LABEL[p.read.kind]() : '?'}</span>
                  )}
                </div>
                <figcaption className={p.status === 'done' && !p.read?.kind ? 'warn' : ''}>
                  {p.status === 'done' ? foundLabel(p) : p.status === 'error' ? t('Prueba otra vez') : t('Leyendo…')}
                </figcaption>
              </figure>
            ))}
            <input ref={more} type="file" accept="image/*" multiple hidden onChange={onMore} />
            <input ref={moreCamera} type="file" accept="image/*" capture="environment" hidden onChange={onMore} />
            <button className="sy-add" onClick={() => (touch ? moreCamera : more).current?.click()}>
              <Camera size={16} aria-hidden />{touch ? t('Hacer otra') : t('Otra foto')}
            </button>
            {touch && <button className="sy-add narrow" onClick={() => more.current?.click()}><Images size={16} aria-hidden />{t('Galería')}</button>}
          </div>

          {photos.some((p) => p.read?.trade) && (
            <p className="sy-hint">{t('Una foto es de un traspaso: léela en Traspasos → Asesor → «Evaluar un traspaso tuyo».')}</p>
          )}
          {photos.some((p) => p.status === 'done' && !p.read?.kind && !p.read?.trade) && (
            <p className="sy-hint">{t('Una foto no se ha reconocido. Hazla más recta y cerca de la tele: la clasificación, el calendario con tus resultados, el final del partido, el cuadro de playoffs o una plantilla.')}</p>
          )}

          {newDay && (
            <Section icon={<CalendarDays size={16} aria-hidden />} title={t('Fecha de tu partida')} badge={{ text: shortDate(newDay), tone: 'ok' }}
              summary={franchise.currentDate ? t('Ahora está en el {d}.', { d: shortDate(franchise.currentDate) }) : undefined} on={useDay} onToggle={setUseDay} />
          )}

          {photos.some((p) => p.read?.known && !p.read.schedule?.length && !p.read.results.length) && (
            <p className="sy-hint">{t('Los partidos de una foto ya están en tu calendario.')}</p>
          )}

          {calendar.length > 0 && (
            <Section icon={<CalendarDays size={16} aria-hidden />} title={t('Calendario')}
              badge={calendarDoubts.length ? { text: t('{n} por revisar', { n: calendarDoubts.length }), tone: 'warn' } : { text: calendarToSave.length === 1 ? t('1 partido') : t('{n} partidos', { n: calendarToSave.length }), tone: 'ok' }}
              summary={calendar.some((r) => !r.rival) ? t('De los partidos ya jugados el juego solo enseña el logo: elige tú el rival.') : undefined}
              on={useCalendar} onToggle={setUseCalendar}>
              <ul className="sy-rows sy-games">
                {calendarShown.map((r) => (
                  <li key={r.date} className={`${r.include || !r.rival ? '' : 'off'} ${r.check ? 'check' : ''}`}>
                    <input type="checkbox" checked={r.include && !!r.rival} disabled={!r.rival} onChange={(e) => setRival(r.date, { include: e.target.checked })} aria-label={shortDate(r.date)} />
                    <small>{weekday(r.date)} {shortDate(r.date)}</small>
                    <MatchupPick franchise={franchise} rival={r.rival} away={r.away} onChange={(x) => setRival(r.date, { ...x, check: !x.rival, include: !!x.rival })} />
                    {r.result ? <b className={r.result[0] > r.result[1] ? 'w' : 'l'}>{scoreText(r.result)}</b>
                      : r.was && <small className="sy-was">{t('antes')} {r.was.away ? '@' : 'vs'} {r.was.rival}</small>}
                  </li>
                ))}
              </ul>
              {(calendar.length > calendarShown.length || allGames) && (
                <MoreButton open={allGames} onClick={() => setAllGames(!allGames)}>
                  {allGames ? t('Ver menos') : t('Ver los {n} partidos', { n: calendar.length })}
                </MoreButton>
              )}
            </Section>
          )}

          {stand.length > 0 && (
            <Section icon={<ListOrdered size={16} aria-hidden />} title={t('Clasificación')}
              badge={doubtful.length ? { text: t('{n} por revisar', { n: doubtful.length }), tone: 'warn' } : { text: t('{n} equipos', { n: stand.length }), tone: 'ok' }}
              summary={t('{n} de 32 equipos · cambian {c}', { n: stand.length, c: changed.length })}
              on={use.standings} onToggle={(v) => setUse((u) => ({ ...u, standings: v }))}>
              <ul className="sy-rows">
                {standShown.map((r) => {
                  const tm = teamByAbbr(franchise, r.abbr);
                  const b = saved[r.abbr];
                  return (
                    <li key={r.abbr} className={`${r.include ? '' : 'off'} ${r.status === 'check' ? 'check' : ''}`}>
                      <input type="checkbox" checked={r.include} onChange={(e) => setRow(r.abbr, { include: e.target.checked })} aria-label={tm?.name ?? r.abbr} />
                      <span className="sy-team">{tm ? nickname(tm) : r.abbr}{b && <small>{t('antes')} {b[0]}-{b[1]}-{b[2]}</small>}</span>
                      <input type="number" inputMode="numeric" value={r.w} onChange={(e) => setRow(r.abbr, { w: Number(e.target.value), status: 'unchecked', include: true, suggestion: undefined })} aria-label={t('Ganados')} />
                      <span className="sy-dash">-</span>
                      <input type="number" inputMode="numeric" value={r.l} onChange={(e) => setRow(r.abbr, { l: Number(e.target.value), status: 'unchecked', include: true, suggestion: undefined })} aria-label={t('Perdidos')} />
                      <span className="sy-dash">-</span>
                      <input type="number" inputMode="numeric" value={r.otl} onChange={(e) => setRow(r.abbr, { otl: Number(e.target.value), status: 'unchecked', include: true, suggestion: undefined })} aria-label={t('Derrotas en la prórroga')} />
                      {r.status === 'check' && (
                        r.suggestion
                          ? <button className="sy-fix" onClick={() => setRow(r.abbr, { ...r.suggestion!, status: 'ok', include: true, suggestion: undefined })}>{`¿${r.suggestion.w}-${r.suggestion.l}-${r.suggestion.otl}?`}</button>
                          : <span className="sy-warn" title={t('No cuadra con los puntos o los partidos: revísalo')}><TriangleAlert size={15} aria-hidden /></span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {(stand.length > standShown.length || open.standings) && (
                <MoreButton open={open.standings} onClick={() => setOpen((o) => ({ ...o, standings: !o.standings }))}>
                  {open.standings ? t('Ver menos') : t('Ver los {n} equipos', { n: stand.length })}
                </MoreButton>
              )}
            </Section>
          )}

          {results.length > 0 && (
            <Section icon={<Ic as={Puck} />} title={t('Resultados')}
              badge={{ text: resultsToSave.length === 1 ? t('1 nuevo') : t('{n} nuevos', { n: resultsToSave.length }), tone: 'ok' }}
              summary={!me ? t('Elige tu equipo para apuntar tus resultados.') : undefined}
              on={use.results} onToggle={(v) => setUse((u) => ({ ...u, results: v }))}>
              <ul className="syncresults">
                {results.map((r, i) => (
                  <li key={r.key} className={r.include ? '' : 'off'}>
                    <input type="checkbox" disabled={!r.game} checked={r.include} onChange={(e) => setResults(results.map((x, k) => (k === i ? { ...x, include: e.target.checked } : x)))} />
                    <span>{r.game ? `${shortDate(r.date)} · ${r.game.away ? '@' : 'vs'} ${r.rival}` : <span className="muted">{t('Sin partido que encaje')} · “{r.raw.trim()}”</span>}</span>
                        <b className={r.mine > r.theirs ? 'w' : 'l'}>{scoreText(r.ot ? [r.mine, r.theirs, 1] : [r.mine, r.theirs])}</b>
                    {r.game && r.askOt && <label className="sy-ot"><input type="checkbox" checked={!!r.ot} onChange={(e) => setResults(results.map((x, k) => (k === i ? { ...x, ot: e.target.checked || undefined } : x)))} />{t('En la prórroga o penaltis')}</label>}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {league.length > 0 && (
            <Section icon={<Ic as={Puck} />} title={t('Resultados de la liga')}
              badge={leagueDoubts.length ? { text: t('{n} por revisar', { n: leagueDoubts.length }), tone: 'warn' } : { text: league.length === 1 ? t('1 partido') : t('{n} partidos', { n: league.length }), tone: 'ok' }}
              on={use.scores} onToggle={(v) => setUse((u) => ({ ...u, scores: v }))}>
              <ul className="sy-rows sy-league">
                {leagueShown.map((r) => {
                  const key = leagueKey(r);
                  const goals = (i: 0 | 1) => (
                    <input type="text" inputMode="numeric" value={r.goals[i]} aria-label={t('Goles de {team}', { team: i ? r.home : r.away })}
                      onChange={(e) => setGame(key, { goals: i ? [r.goals[0], e.target.value] : [e.target.value, r.goals[1]], check: false, include: true })} />
                  );
                  return (
                    <li key={key} className={`${r.include ? '' : 'off'} ${r.check ? 'check' : ''}`}>
                      <input type="checkbox" checked={r.include} onChange={(e) => setGame(key, { include: e.target.checked })} aria-label={`${r.away} - ${r.home}`} />
                      <small>{shortDate(r.date)}</small>
                      <b className="sy-team">{r.away}</b>{goals(0)}<span className="sy-dash">-</span>{goals(1)}<b className="sy-team">{r.home}</b>
                      <label><input type="checkbox" checked={r.ot} onChange={(e) => setGame(key, { ot: e.target.checked })} />{t('Prór.')}</label>
                    </li>
                  );
                })}
              </ul>
              {(league.length > leagueShown.length || open.scores) && (
                <MoreButton open={open.scores} onClick={() => setOpen((o) => ({ ...o, scores: !o.scores }))}>
                  {open.scores ? t('Ver menos') : t('Ver los {n} partidos', { n: league.length })}
                </MoreButton>
              )}
            </Section>
          )}

          {leaders.length > 0 && (
            <Section icon={<Trophy size={16} aria-hidden />} title={t('Líderes de la liga')}
              badge={leaderDoubts ? { text: t('{n} por revisar', { n: leaderDoubts }), tone: 'warn' } : { text: '✓', tone: 'ok' }}
              on={use.leaders} onToggle={(v) => setUse((u) => ({ ...u, leaders: v }))}>
              {leaders.map((x, i) => {
                const shown = x.rows.map((r, j) => ({ r, j })).filter(({ r, j }) => open.leaders || r.check || j < 3 || (x.stat && !goodLeader(x.stat, r)));
                return (
                  <div key={i} className="sy-leaders">
                    <select value={x.stat} className={x.stat ? '' : 'check'} aria-label={t('Estadística')} onChange={(e) => setLeaders((prev) => prev.filter((o, k) => k === i || o.stat !== e.target.value).map((o) => (o === x ? { ...o, stat: e.target.value as LeaderStat } : o)))}>
                      {!x.stat && <option value="">{t('¿Qué estadística es?')}</option>}
                      {LEADER_STATS.map((s) => <option key={s.key} value={s.key}>{t(s.label)}</option>)}
                    </select>
                    <ul className="sy-rows">
                      <li className="sy-lhead" aria-hidden><span /><span /><span /><small>{t('PJ')}</small><small>{x.stat && t(leaderStat(x.stat).short)}</small></li>
                      {shown.map(({ r, j }) => (
                        <li key={j} className={r.check || (x.stat && !goodLeader(x.stat, r)) ? 'check' : ''}>
                          <small>{j + 1}</small>
                          <input type="text" value={r.name} aria-label={t('Jugador')} onChange={(e) => setLeader(i, j, { name: e.target.value })} />
                          <select value={r.team} aria-label={t('Equipo')} onChange={(e) => setLeader(i, j, { team: e.target.value })}>
                            {!r.team && <option value="">?</option>}
                            {teamsOf(franchise).map((tm) => <option key={tm.abbr} value={tm.abbr}>{tm.abbr}</option>)}
                          </select>
                          <input type="text" inputMode="numeric" value={r.gp} aria-label={t('Partidos jugados')} onChange={(e) => setLeader(i, j, { gp: e.target.value.trim() })} />
                          <input type="text" value={r.value} aria-label={x.stat ? t(leaderStat(x.stat).label) : t('Estadística')} onChange={(e) => setLeader(i, j, { value: e.target.value.trim() })} />
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <MoreButton open={open.leaders} onClick={() => setOpen((o) => ({ ...o, leaders: !o.leaders }))}>
                {open.leaders ? t('Ver menos') : t('Ver los {n} jugadores', { n: leaders.reduce((n, x) => n + x.rows.length, 0) })}
              </MoreButton>
              {leadersToSave.length < leaders.length && <p className="sy-hint">{t('Una lista solo se guarda completa: corrige lo marcado.')}</p>}
            </Section>
          )}

          {finalList.length > 0 && (
            <Section icon={<BarChart3 size={16} aria-hidden />} title={t('Estadísticas del partido')}
              badge={statDoubts ? { text: t('{n} por revisar', { n: statDoubts }), tone: 'warn' } : { text: '✓', tone: 'ok' }}
              on={use.final} onToggle={(v) => setUse((u) => ({ ...u, final: v }))}>
              {finalList.map(([key, x]) => (
                <div key={key} className="sy-stats">
                  <p><b>{me?.abbr}</b><small>{shortDate(x.game!.date)}</small><b>{x.rival}</b></p>
                  {STATS.map((s) => (
                    <div key={s.key}>
                      {([0, 1] as const).map((side) => (
                        <input key={side} type="text" className={badStat(x, s, side) ? 'check' : ''} value={x.stats[s.key]?.[side] ?? ''} aria-label={`${t(s.label)}: ${side ? x.rival : me?.abbr}`}
                          onChange={(e) => setStat(key, s, side, e.target.value)} />
                      ))}
                      <span>{t(s.label)}</span>
                    </div>
                  ))}
                </div>
              ))}
            </Section>
          )}

          {previewList.length > 0 && (
            <Section icon={<Swords size={16} aria-hidden />} title={t('Previa del partido')}
              badge={previewDoubts ? { text: t('{n} por revisar', { n: previewDoubts }), tone: 'warn' } : { text: '✓', tone: 'ok' }}
              on={use.matchup} onToggle={(v) => setUse((u) => ({ ...u, matchup: v }))}>
              {previewList.map(([key, x]) => (
                <div key={key} className="sy-stats">
                  <p><b>{me?.abbr}</b>
                    <select value={key} aria-label={t('Partido')} onChange={(e) => movePreview(key, e.target.value)}>
                      {comingGames(x.game!).map((g) => <option key={gameKey(g)} value={gameKey(g)}>{shortDate(g.date)} · {g.away ? '@' : 'vs'} {g.rival}</option>)}
                    </select>
                    <b>{x.rival}</b></p>
                  {CELLS.filter((c) => x.cells[c.id]).map((c) => (
                    <div key={c.id}>
                      {([0, 1] as const).map((side) => (
                        <input key={side} type="text" className={badCell(x, c.id, side) ? 'check' : ''} value={x.cells[c.id]![side]} aria-label={`${t(c.label)}: ${side ? x.rival : me?.abbr}`}
                          onChange={(e) => setPreview(key, (d) => ({ ...d, cells: { ...d.cells, [c.id]: putAt(d.cells[c.id], side, e.target.value) }, doubts: d.doubts.filter((y) => y !== `${c.id}-${side}`) }))} />
                      ))}
                      <span>{t(c.label)}</span>
                    </div>
                  ))}
                  {x.leaders && ([0, 1] as const).map((side) => (
                    <label key={side} className="sy-name"><span>{t('Líder de {team}', { team: (side ? x.rival : me?.abbr) ?? '' })}</span>
                      <input type="text" className={x.doubts.includes(`leader-${side}`) ? 'check' : ''} value={x.leaders![side]}
                        onChange={(e) => setPreview(key, (d) => ({ ...d, leaders: putAt(d.leaders, side, e.target.value), doubts: d.doubts.filter((y) => y !== `leader-${side}`) }))} />
                    </label>
                  ))}
                  {x.star && (
                    <label className="sy-name"><span>{t('Primera estrella')}</span>
                      <input type="text" className={x.doubts.includes('star') ? 'check' : ''} value={x.star.name}
                        onChange={(e) => setPreview(key, (d) => ({ ...d, star: { ...d.star!, name: e.target.value }, doubts: d.doubts.filter((y) => y !== 'star') }))} />
                      <small>{x.star.stats.map((s) => `${s.label} ${s.value}`).join(' · ')}</small>
                    </label>
                  )}
                  <button type="button" className="sy-more" onClick={() => setPreview(key, swapSides)}><ArrowLeftRight size={15} aria-hidden />{t('Cambiar los lados')}</button>
                  {x.guess && <p className="sy-hint">{t('La foto no dice qué lado es el tuyo: compruébalo.')}</p>}
                </div>
              ))}
            </Section>
          )}

          {bracket.has && (
            <Section icon={<Network size={16} style={{ transform: 'rotate(-90deg)' }} aria-hidden />} title={t('Playoffs')}
              badge={bracket.doubtful.length ? { text: t('{n} por revisar', { n: bracket.doubtful.length }), tone: 'warn' } : { text: t('{n} equipos', { n: bracket.found }), tone: 'ok' }}
              summary={t('{n} de 16 equipos leídos', { n: bracket.found })}
              on={use.playoffs} onToggle={(v) => setUse((u) => ({ ...u, playoffs: v }))}>
              <BracketRows franchise={franchise} review={bracket} all={open.playoffs} />
              <MoreButton open={open.playoffs} onClick={() => setOpen((o) => ({ ...o, playoffs: !o.playoffs }))}>
                {open.playoffs ? t('Ver menos') : t('Ver las {n} series', { n: bracket.list.length })}
              </MoreButton>
            </Section>
          )}

          {stars.length > 0 && (
            <Section icon={<Sparkles size={16} aria-hidden />} title="X-Factors" badge={{ text: t('{n} jugadores', { n: starsToSave.length }), tone: 'ok' }}
              on={use.xfactors} onToggle={(v) => setUse((u) => ({ ...u, xfactors: v }))}>
              <ul className="syncresults">
                {stars.map((x) => {
                  const p = franchise.players.find((y) => y.id === x.id);
                  return p && (
                    <li key={x.id} className={x.include ? '' : 'off'}>
                      <input type="checkbox" checked={x.include} aria-label={p.name} onChange={(e) => setStars(stars.map((y) => (y.id === x.id ? { ...y, include: e.target.checked } : y)))} />
                      <span>{p.name} <small className="muted">{p.team ?? me?.name}{x.abilities ? ` · ${x.abilities.map((a) => [a.name, a.tier && `(${a.tier})`].filter(Boolean).join(' ')).join(', ')}` : ''}</small></span>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}

          {rosters.length > 0 && (
            <Section icon={<Users size={16} aria-hidden />} title={t('Plantillas')}
              badge={{ text: t('{n} jugadores', { n: rosterRows }), tone: 'ok' }}
              summary={rosters.map((r) => (r.team === FREE_AGENT ? t('Agentes libres') : r.team && r.team !== me?.name ? r.team : t('Mi equipo'))).join(' · ')}
              on={use.roster} onToggle={(v) => setUse((u) => ({ ...u, roster: v }))}>
              {rosters.map((r, i) => (
                <div key={i} className="sy-roster">
                  <label className="row" style={{ margin: '0.2rem 0 0.2rem' }}>{t('Equipo')}{' '}
                    <TeamSelect teams={rivalTeams(franchise)} value={r.team === me?.name ? '' : r.team} placeholder={t('Mi equipo')} extra={[{ value: FREE_AGENT, label: t('Agentes libres') }]}
                      onChange={(v) => setRosters(rosters.map((x, k) => (k === i ? { ...x, team: v } : x)))} />
                  </label>
                  {open.roster && (
                    <ul className="chiplist">
                      {r.rows.map((x, j) => (
                        <li key={j}>
                          <input type="checkbox" checked={x.include} onChange={(e) => setRosters(rosters.map((y, k) => (k === i ? { ...y, rows: y.rows.map((z, m) => (m === j ? { ...z, include: e.target.checked } : z)) } : y)))} />
                          <span className="ovr">{x.ovr ?? '?'}</span> {x.name} <span className="muted">{[x.pos, x.age ? `${x.age}${t('a')}` : '', x.potential ? `pot ${x.potential}` : '', x.salary !== undefined ? `${x.salary} M$` : '', x.years !== undefined ? t('{n} años', { n: x.years }) : ''].filter(Boolean).join(' · ')}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              <MoreButton open={open.roster} onClick={() => setOpen((o) => ({ ...o, roster: !o.roster }))}>
                {open.roster ? t('Ver menos') : t('Revisar jugador a jugador')}
              </MoreButton>
            </Section>
          )}

          {!reading && photos.length > 0 && !calendar.length && !photos.some((p) => p.read?.known) && !newDay && !stand.length && !results.length && !rosters.length && !stars.length && !finalList.length && !previewList.length && !league.length && !leaders.length && !bracket.has && (
            <p className="error">{t('No he reconocido ninguna pantalla. Prueba con una foto más recta y cercana, sin reflejos.')}</p>
          )}
          <p className="small-print muted sy-note">{t('Las fotos se leen en tu dispositivo, gratis, y no se guardan ni se envían. La primera vez se descarga el lector (unos 7 MB).')}</p>
        </div>

        <div className="sy-foot">
          {done ? (
            <>
              <p className="toast-inline">✓ {done}</p>
              <button className="iamon" onClick={onClose}>{t('Cerrar')}</button>
            </>
          ) : (
            <>
              <button className="sy-discard" onClick={onClose}>{t('Descartar')}</button>
              <button className="iamon" disabled={reading || !willApply || !bracketOk} onClick={apply}>{reading ? t('Leyendo…') : t('Aplicar todo')}</button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The contract the photo shows on top of the one you had; signing or leaving free agency changes its status. */
function contractOf(x: PhotoRead['roster'][number], old: Player | undefined, team: string | undefined): Player['contract'] {
  const was = old?.contract ?? { salary: 0, yearsLeft: 0, status: 'Firmado' as const };
  const free = team === FREE_AGENT;
  const status = free ? 'Agente libre' : was.status === 'Agente libre' ? 'Firmado' : was.status;
  return { salary: x.salary ?? was.salary, yearsLeft: free ? 0 : x.years ?? was.yearsLeft, status };
}

function Section({ icon, title, badge, summary, on, onToggle, children }: {
  icon: ReactNode; title: string; badge: { text: string; tone: 'ok' | 'warn' }; summary?: string; on: boolean; onToggle: (on: boolean) => void; children?: ReactNode;
}) {
  return (
    <section className="sy-sec">
      <div className="sy-sechead">
        <span className="sy-icon">{icon}</span>
        <b>{title}</b>
        <span className={`sy-badge ${badge.tone}`}>{badge.text}</span>
        <label className="sy-apply"><input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} />{t('Aplicar')}</label>
      </div>
      {summary && <p className="sy-sum">{summary}</p>}
      <div className={on ? '' : 'sy-offsec'}>{children}</div>
    </section>
  );
}

function MoreButton({ open, onClick, children }: { open: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className="sy-more" onClick={onClick}>
      {children}<ChevronDown size={16} className={open ? 'flip' : ''} aria-hidden />
    </button>
  );
}

const KIND_LABEL: Record<Kind, () => string> = {
  standings: () => t('Clasificación'),
  results: () => t('Resultados'),
  calendar: () => t('Calendario'),
  scores: () => t('Box Scores'),
  hub: () => t('Próximo partido'),
  playoffs: () => t('Playoffs'),
  roster: () => t('Plantilla'),
  xfactors: () => 'X-Factors',
  final: () => t('Final del partido'),
  matchup: () => t('Previa'),
  leaders: () => t('Líderes'),
};
