import type { RawSchedule } from './schedule';

/**
 * Real results newer than this version of the app, as in the basketball app. The repository's schedule is
 * rebuilt every three hours (.github/workflows/real-data.yml); the app ships the copy of its last build and
 * this file brings the newer results without waiting for an update. The last one read is kept on this
 * device for offline use.
 */
export const LIVE_RESULTS_URL = 'https://raw.githubusercontent.com/raulmenendez/Hockey-Franchise-Guide/main/src/data/schedule-2026.json';
const STORAGE_KEY = 'hfg-real-results-v1';
/** Do not ask again within this time. */
const MIN_INTERVAL_MS = 30 * 60 * 1000;
/** Fired on window when newer results have been read. */
export const LIVE_RESULTS_EVENT = 'hfg-real-results';

interface Live { /** ISO time this device last read it */ checkedAt: string; file: RawSchedule }

const isSchedule = (x: unknown): x is RawSchedule => {
  const s = x as RawSchedule | null;
  return !!s?.arenas && Array.isArray(s.games) && s.games.length > 0 && s.games.every((g) => Array.isArray(g) && g.length >= 8);
};

function read(): Live | null {
  try {
    const live = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Live | null;
    return live && isSchedule(live.file) ? live : null;
  } catch {
    return null;
  }
}

/** The last file read, kept in memory too in case the storage is full. */
let last: Live | null | undefined;
const current = () => (last === undefined ? (last = read()) : last);

const playedGames = (s: RawSchedule) => s.games.filter((g) => g[3] != null && g[4] != null).length;

/** The file with more results: the one shipped with the app or the last one read. */
export function newestSchedule(bundled: RawSchedule): RawSchedule {
  const live = current()?.file;
  return live && live.season === bundled.season && playedGames(live) > playedGames(bundled) ? live : bundled;
}

let pending: Promise<void> | null = null;

/** Reads the latest results, unless read a moment ago. Offline or on error, what there was stays. */
export function refreshLiveResults(): Promise<void> {
  const prev = current();
  if (prev && Date.now() - Date.parse(prev.checkedAt) < MIN_INTERVAL_MS) return Promise.resolve();
  if (navigator.onLine === false) return Promise.resolve();
  pending ??= (async () => {
    try {
      const res = await fetch(LIVE_RESULTS_URL, { cache: 'no-cache' });
      const file: unknown = res.ok ? await res.json() : null;
      if (!isSchedule(file)) return;
      last = { checkedAt: new Date().toISOString(), file };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(last)); } catch { /* storage full: still use it */ }
      window.dispatchEvent(new Event(LIVE_RESULTS_EVENT));
    } catch { /* offline: try again next time */ } finally {
      pending = null;
    }
  })();
  return pending;
}
