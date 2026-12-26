import { TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BracketReading, Wins } from '../bracketOcr';
import { myTeam, nickname, teamsOf } from '../league';
import { LEAGUE_KEYS, SEEDS, WINS, allSeries, buildBracket, leagueName, playoffsOf, saveBracket, saveSeeds, seedLabel, withPhoto, type Series } from '../playoffs';
import type { Franchise, LeagueKey, Rec } from '../types';
import { t } from '../i18n';
import { Crest, nameOf, titleOf } from './Playoffs';

type Score = [string, string];

/** A series of the review, with what there is to say about it. */
interface BracketRow {
  s: Series;
  score: Score;
  /** Score your bracket has now. */
  before: [number, number] | null;
  changed: boolean;
  /** Something of it was not read, or does not agree with the rest of the photo. */
  check: string | null;
}

/** Seeds of each first-round series, by its place in the bracket: see buildBracket(). */
const PAIRS = [[1, 8], [2, 3], [4, 7], [5, 6]];
const text = (w: Wins | undefined) => (w === null || w === undefined ? '' : String(w));

/**
 * The bracket read from a photo, to check before saving it, as in the basketball app. The next rounds follow
 * from the scores: one corrected here changes who plays after.
 */
export function useBracketReview(franchise: Franchise, rows: Record<string, Rec> | undefined) {
  const me = myTeam(franchise)?.abbr;
  const teams = teamsOf(franchise);
  const saved = playoffsOf(franchise);
  const now = useMemo(() => {
    const seeds = saveSeeds(saved, rows, teams);
    return { seeds, series: Object.fromEntries(allSeries(saveBracket(saved, seeds)).map((s) => [s.key, s])) };
  }, [saved, rows, franchise.teams]);
  const [read, setRead] = useState<BracketReading | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<Record<string, Score>>({});

  /** Of several photos, what the last one shows; the rest, from the ones before. */
  const add = (r: BracketReading) => setRead((prev) => {
    if (!prev) return r;
    const seeds = (k: LeagueKey) => r.seeds[k].map((id, i) => id || (r.seeds[k].includes(prev.seeds[k][i]) ? '' : prev.seeds[k][i]));
    return { found: Math.max(prev.found, r.found), seeds: { E: seeds('E'), W: seeds('W') }, rounds: { ...prev.rounds, ...r.rounds }, doubtful: r.doubtful, gaps: [] };
  });

  /** First-round teams: picked by hand, read, or the ones your bracket has there. */
  const seeds = useMemo(() => {
    const of = (k: LeagueKey) => {
      const known = Array.from({ length: SEEDS }, (_, i) => picked[`${k}${i}`] ?? read?.seeds[k][i] ?? '');
      return known.map((id, i) => id || (known.includes(now.seeds[k][i]) ? '' : now.seeds[k][i] ?? ''));
    };
    return { E: of('E'), W: of('W') };
  }, [read, picked, now]);

  const winsOf = (id: string | undefined, round: number): Wins | undefined => (id ? read?.rounds[id]?.[round - 1] : undefined);
  /** The photo has this team in a later round: it won this one. */
  const wentOn = (id: string | undefined, round: number) => !!id && (read?.rounds[id]?.length ?? 0) > round;
  const scoreOf = (key: string, round: number, a?: string, b?: string): Score => {
    if (typed[key]) return typed[key];
    const [x, y] = [winsOf(a, round), winsOf(b, round)];
    // Whoever is in the next round won four, even if the number was not read.
    if (typeof x === 'number' || typeof y === 'number' || wentOn(a, round) !== wentOn(b, round)) {
      const out: Score = [text(x), text(y)];
      if (wentOn(a, round) && !wentOn(b, round) && !out[0]) out[0] = String(WINS);
      if (wentOn(b, round) && !wentOn(a, round) && !out[1]) out[1] = String(WINS);
      return out;
    }
    // The photo shows no score there: the one you had, if they are the same two teams.
    const old = now.series[key];
    return old && old.a === a && old.b === b && old.x + old.y > 0 ? [String(old.x), String(old.y)] : ['', ''];
  };
  const roundOf = (key: string) => (key === 'F' ? 4 : Number(key[1]));
  const all = allSeries(buildBracket(seeds, (key, a, b) => { const [x, y] = scoreOf(key, roundOf(key), a, b); return [Number(x), Number(y)]; }));

  const list: BracketRow[] = !read ? [] : all.filter((s) => s.round === 1 || (s.a && s.b)).map((s) => {
    const score = scoreOf(s.key, s.round, s.a, s.b);
    const old = now.series[s.key];
    const same = !!old && old.a === s.a && old.b === s.b;
    const before: [number, number] | null = same && old.x + old.y > 0 ? [old.x, old.y] : null;
    // A name read with a letter wrong only matters when it is not the team you had there.
    const unsure = s.round === 1 && ([s.a, s.b] as const).some((id, i) => {
      const slot = PAIRS[Number(s.key.slice(2))][i] - 1;
      if (picked[`${s.league}${slot}`]) return false;
      return !id || ((!read.seeds[s.league!][slot] || read.doubtful.includes(id)) && now.seeds[s.league!][slot] !== id);
    });
    const half = (score[0] === '') !== (score[1] === '');
    const both = Number(score[0]) >= WINS && Number(score[1]) >= WINS;
    const next = wentOn(s.a, s.round) && wentOn(s.b, s.round) ? undefined : wentOn(s.a, s.round) ? s.a : wentOn(s.b, s.round) ? s.b : undefined;
    const check = unsure ? t('Revisa los equipos')
      : half || both ? t('Revisa el marcador')
        : next && next !== s.winner ? t('La foto tiene a {team} en la ronda siguiente', { team: nameOf(franchise, next) }) : null;
    const changed = !same || String(before?.[0] ?? 0) !== (score[0] || '0') || String(before?.[1] ?? 0) !== (score[1] || '0');
    return { s, score, before, changed, check };
  });

  /** Teams that take another seed than in your bracket. */
  const moved = !read || !LEAGUE_KEYS.some((k) => now.seeds[k].some(Boolean)) ? []
    : LEAGUE_KEYS.flatMap((k) => seeds[k].flatMap((id, i) => (id && now.seeds[k][i] !== id ? [`${nameOf(franchise, id)} (${seedLabel(i + 1)})`] : [])));

  const setScore = (s: Series, i: 0 | 1, value: string) => setTyped((prev) => {
    const next: Score = [...scoreOf(s.key, s.round, s.a, s.b)];
    next[i] = value;
    if (value !== '' && next[1 - i] === '') next[1 - i] = '0';
    if (value === '') next[1 - i] = '';
    return { ...prev, [s.key]: next };
  });
  /** Puts a team in a first-round place; the one it takes it from gets the team that was there. */
  const pickTeam = (k: LeagueKey, seed: number, id: string) => setPicked((prev) => {
    const at = seeds[k].indexOf(id);
    return { ...prev, ...(at >= 0 ? { [`${k}${at}`]: seeds[k][seed - 1] } : {}), [`${k}${seed - 1}`]: id };
  });
  const apply = (f: Franchise): Franchise => {
    const scores = Object.fromEntries(all.filter((s) => s.a && s.b).map((s) => [s.key, { a: s.a!, b: s.b!, x: s.x, y: s.y }]));
    return { ...f, playoffs: withPhoto(saved, rows, teams, seeds, scores, me) };
  };
  // A series cannot be won by both teams: that one has to be corrected first.
  const valid = list.every((r) => !(r.s.x >= WINS && r.s.y >= WINS));
  return { has: read !== null, found: read?.found ?? 0, list, doubtful: list.filter((r) => r.check), moved, valid, add, setScore, pickTeam, apply };
}
export type BracketReview = ReturnType<typeof useBracketReview>;

/** The series read, by conference and round, to correct with a tap. `all`: also those that do not change. */
export function BracketRows({ franchise, review, all }: { franchise: Franchise; review: BracketReview; all: boolean }) {
  const shown = review.list.filter((r) => all || r.check || r.changed);
  const groups = new Map<string, BracketRow[]>();
  for (const r of shown) groups.set(titleOf(r.s), [...(groups.get(titleOf(r.s)) ?? []), r]);
  return (
    <>
      <p className="bp-note">{t('Toca un equipo o un número para corregirlo.')}{review.moved.length > 0 && ` ${t('Nuevos en tu cuadro, con su puesto: {teams}.', { teams: review.moved.join(', ') })}`}</p>
      {shown.length === 0 && <p className="bp-note">{t('No cambia nada: tu cuadro ya está como en la foto.')}</p>}
      {[...groups].map(([title, rows]) => (
        <div key={title} className="bp-group">
          <h4>{title}</h4>
          <ul>{rows.map((r) => <Row key={r.s.key} franchise={franchise} row={r} review={review} />)}</ul>
        </div>
      ))}
    </>
  );
}

function Row({ franchise, row: { s, score, before, changed, check }, review }: { franchise: Franchise; row: BracketRow; review: BracketReview }) {
  const me = myTeam(franchise)?.abbr;
  const side = (i: 0 | 1) => {
    const id = i ? s.b : s.a;
    const inside = <><Crest franchise={franchise} id={id} size={26} dim={!!s.winner && s.winner !== id} /><span className={id && id === me ? 'me' : ''}>{id ? nameOf(franchise, id) : t('Elige')}</span></>;
    if (s.round !== 1) return <span className="bp-side">{inside}</span>;
    const seed = PAIRS[Number(s.key.slice(2))][i];
    return (
      <label className="bp-side">
        {inside}
        <select value={id ?? ''} onChange={(e) => review.pickTeam(s.league!, seed, e.target.value)} aria-label={t('Puesto {slot}', { slot: seedLabel(seed) })}>
          {!id && <option value="">–</option>}
          {teamsOf(franchise).filter((x) => x.league === leagueName(s.league!)).sort((a, b) => nickname(a).localeCompare(nickname(b))).map((x) => <option key={x.abbr} value={x.abbr}>{nickname(x)}</option>)}
        </select>
      </label>
    );
  };
  const wins = (i: 0 | 1) => (
    <select className="bp-wins" value={score[i]} disabled={!s.a || !s.b} onChange={(e) => review.setScore(s, i, e.target.value)} aria-label={t('Victorias de {team}', { team: nameOf(franchise, i ? s.b : s.a) })}>
      <option value="">–</option>
      {Array.from({ length: WINS + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
    </select>
  );
  return (
    <li className={check ? 'check' : ''}>
      <div>{side(0)}{wins(0)}{wins(1)}{side(1)}</div>
      {check ? <p className="bp-check"><TriangleAlert size={14} aria-hidden />{check}</p>
        : changed && before && <p>{t('Tenías {x}-{y}', { x: before[0], y: before[1] })}</p>}
    </li>
  );
}
