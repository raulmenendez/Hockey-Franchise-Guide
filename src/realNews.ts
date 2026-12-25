import { useEffect, useState } from 'react';
import { teamsOf } from './league';
import { byPts, realLines } from './realLeague';
import { realResult, type Schedule } from './schedule';
import type { Franchise } from './types';

/**
 * News of the real league since your last look at Clasificación, as in the basketball app. The real
 * season advances with the day of your save, so what is new are the results between both days.
 * What you last saw is kept on this device, per save.
 */
export interface RealSeen {
  /** Day your save was on: you had seen the results before it */
  day: string;
  /** Place of each team in its conference then */
  places: Record<string, number>;
}

const key = (id: string) => `hfg-real-seen:${id}`;
const SEEN_EVENT = 'hfg-real-seen';

export function readRealSeen(id: string): RealSeen | null {
  try {
    const raw = localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as RealSeen) : null;
  } catch {
    return null;
  }
}

export function markRealSeen(id: string, seen: RealSeen) {
  try { localStorage.setItem(key(id), JSON.stringify(seen)); } catch { /* storage full: it will count as new again */ }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

export function useRealSeen(id: string): RealSeen | null {
  const [seen, setSeen] = useState(() => readRealSeen(id));
  useEffect(() => {
    const read = () => setSeen(readRealSeen(id));
    read();
    window.addEventListener(SEEN_EVENT, read);
    return () => window.removeEventListener(SEEN_EVENT, read);
  }, [id]);
  return seen;
}

/** Place of each team in its conference with the games before `day`. Empty until every team has played. */
export function leaguePlaces(f: Franchise, s: Schedule, day: string): Record<string, number> {
  const lines = realLines(s, day);
  if (!lines.length || lines.some((l) => l.w + l.l + l.otl === 0)) return {};
  const league = new Map(teamsOf(f).map((x) => [x.abbr, x.league]));
  const out: Record<string, number> = {};
  for (const lg of new Set(league.values()))
    lines.filter((l) => league.get(l.abbr) === lg).sort(byPts).forEach((l, i) => { out[l.abbr] = i + 1; });
  return out;
}

/** Real results you have not seen, each game once. The first time, only the last day with games counts. */
export function newResults(s: Schedule, day: string, seen: RealSeen | null): number {
  const played = Object.values(s).flatMap((games) => games.filter((g) => !g.away && g.date < day && realResult(g)).map((g) => g.date));
  const from = seen?.day ?? played.reduce((a, b) => (b > a ? b : a), '');
  return played.filter((d) => d >= from).length;
}

/** Teams whose place in their conference changed since `seen`: positive = places up. */
export function placeChanges(now: Record<string, number>, seen: RealSeen | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [abbr, place] of Object.entries(now)) {
    const before = seen?.places[abbr];
    if (before && before !== place) out[abbr] = before - place;
  }
  return out;
}
