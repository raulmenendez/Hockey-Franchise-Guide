import type { Franchise } from './types';
import { movedPlayers, type Move } from './moves';
import { norm } from './players';

/**
 * Market rumors of the real season, as in the basketball app: headlines gathered every hour by
 * scripts/build-rumors.mjs (GitHub Actions) and published on the repository's `data-rumors` branch.
 * Only the headline, its link, date and source are shown; the article opens on the source's site.
 * The last list read is kept on this device so it also shows offline.
 */
export const RUMORS_URL = 'https://raw.githubusercontent.com/raulmenendez/hockey-franchise-guide/data-rumors/rumors.json';
const STORAGE_KEY = 'hfg-rumors-v1';
/** Do not ask again within this time (the list is rebuilt once an hour). */
const MIN_INTERVAL_MS = 10 * 60 * 1000;

export type RumorKind = 'trade' | 'signing' | 'other';

export interface Rumor {
  id: string;
  title: string;
  link: string;
  /** ISO time */
  date: string;
  source: string;
  kind: RumorKind;
  /** Team abbreviations */
  teams: string[];
  players: string[];
}

export interface RumorList {
  /** When the list was built */
  updatedAt: string;
  /** When this device last read it */
  checkedAt?: string;
  sources: string[];
  items: Rumor[];
}

/** The season the rumors talk about: the real one being played, or its winter. Move it on when a new one starts. */
export const RUMORS_SEASON = 2026;

/** Whether this save shows rumors: only on the season happening now. */
export const hasLiveRumors = (f: Franchise) => f.season === RUMORS_SEASON;

export function readRumors(): RumorList | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RumorList) : null;
  } catch {
    return null;
  }
}

/** Reads the latest list (unless read a moment ago). Returns null when offline or on error. */
export async function refreshRumors(force = false): Promise<RumorList | null> {
  const prev = readRumors();
  if (!force && prev?.checkedAt && Date.now() - Date.parse(prev.checkedAt) < MIN_INTERVAL_MS) return prev;
  if (navigator.onLine === false) return null;
  try {
    const res = await fetch(RUMORS_URL, { cache: 'no-cache' });
    if (!res.ok) return null;
    const json = (await res.json()) as RumorList;
    if (!Array.isArray(json.items)) return null;
    const list: RumorList = { ...json, checkedAt: new Date().toISOString() };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* storage full: still show it */ }
    window.dispatchEvent(new Event(RUMORS_CHANGED_EVENT));
    return list;
  } catch {
    return null;
  }
}

/**
 * The real trade that made a rumor come true: one on the day of the headline or within the
 * following six weeks that moves a player it names. Returns that player.
 */
export function tradeForRumor(rumor: Rumor, moves: Move[]): string | null {
  if (!rumor.players.length) return null;
  const wanted = new Set(rumor.players.map(norm));
  // Headlines carry UTC time: an evening trade in America is already the next day there.
  const from = new Date(Date.parse(rumor.date) - 12 * 3600e3).toISOString().slice(0, 10);
  const until = new Date(Date.parse(rumor.date) + 42 * 86400e3).toISOString().slice(0, 10);
  for (const m of moves) {
    if (m.k !== 't' || m.d < from || m.d > until) continue;
    const hit = movedPlayers(m).find(([name]) => wanted.has(norm(name)));
    if (hit) return hit[0];
  }
  return null;
}

// New since your last look: the ids already seen in the Rumors tab are kept on this device.
const SEEN_KEY = 'hfg-rumors-seen-v1';
/** Fired on window when the seen set or the stored list changes, so counters update. */
export const RUMORS_CHANGED_EVENT = 'hfg-rumors-changed';
/** The first time (nothing seen yet), only the last day's headlines count as new. */
const FIRST_LOOK_WINDOW_MS = 24 * 3600e3;

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

/** Headlines not seen yet in the Rumors tab. */
export function unseenRumorIds(list: RumorList | null = readRumors()): Set<string> {
  const seen = readSeen();
  const since = Date.now() - FIRST_LOOK_WINDOW_MS;
  return new Set((list?.items ?? []).filter((r) => (seen ? !seen.has(r.id) : Date.parse(r.date) >= since)).map((r) => r.id));
}

/** Marks every headline in the list as seen (called when the Rumors tab shows it). */
export function markRumorsSeen(list: RumorList | null = readRumors()) {
  const ids = (list?.items ?? []).map((r) => r.id);
  if (!ids.length) return;
  // The list only keeps two weeks, so the current ids are all that is worth remembering.
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(ids)); } catch { /* storage full: they will show as new again */ }
  window.dispatchEvent(new Event(RUMORS_CHANGED_EVENT));
}
