import { useSyncExternalStore } from 'react';

/** The league of this app. The rest of this file is the same in the three apps. */
export const LEAGUE = { name: 'NHL', color: '#111418', slab: '#a9afb5' };
const DB_NAME = 'hfg-league-logo';

/**
 * The logo of the league, which the player imports from a picture or a zip of their own. Like the ones of the teams, it
 * stays on this device (IndexedDB) and is never part of the app or the repository.
 */
const STORE = 'logo';
const KEY = 'league';
const MAX_PX = 512;

/** File names of each league's logo: one zip with the three serves every app, which takes its own. */
const LEAGUE_NAMES: Record<string, string> = {
  nhl: 'NHL', 'national-hockey-league': 'NHL',
  nba: 'NBA', 'national-basketball-association': 'NBA',
  mlb: 'MLB', 'major-league-baseball': 'MLB',
};

let logo: string | null = null;
let loaded = false;
const listeners = new Set<() => void>();
const set = (next: string | null) => { logo = next; listeners.forEach((l) => l()); };

/** Runs one operation on the store, and waits until it is written. */
async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = op(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function subscribe(l: () => void) {
  if (!loaded) {
    loaded = true;
    // One imported while this was being read is newer.
    run('readonly', (s) => s.get(KEY)).then((x) => { if (x && !logo) set(x as string); }, () => { /* no storage: no logo */ });
  }
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** The imported logo of the league, or null. */
export const useLeagueLogo = () => useSyncExternalStore(subscribe, () => logo, () => null);

export async function clearLeagueLogo(): Promise<void> {
  await run('readwrite', (s) => s.delete(KEY)).catch(() => { /* nothing stored */ });
  set(null);
}

/** Which league a picture is the logo of, by its file name ("nhl.png", "NHL-logo.svg"), or null. */
export function leagueFromFilename(path: string): string | null {
  const base = path.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return LEAGUE_NAMES[base.replace(/^logo-/, '').replace(/-(logo|shield|primary-logo)$/, '')] ?? null;
}

const isPicture = (name: string) => /\.(png|jpe?g|gif|svg|webp)$/i.test(name);

/** The picture without the empty margins around it, no bigger than the app shows it. */
async function draw(blob: Blob): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = () => reject(new Error('image')); img.src = url; });
    // An SVG with no size of its own has none here.
    const iw = img.width || MAX_PX, ih = img.height || MAX_PX;
    // A vector one is drawn as big as it is kept; the others are never enlarged.
    const fit = MAX_PX / Math.max(iw, ih);
    const scale = blob.type === 'image/svg+xml' ? fit : Math.min(1, fit);
    const w = Math.max(1, Math.round(iw * scale)), h = Math.max(1, Math.round(ih * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) throw new Error('image');
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1;
    out.height = y1 - y0 + 1;
    out.getContext('2d')!.drawImage(canvas, -x0, -y0);
    return out.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Keeps this picture as the logo of the league. */
export async function saveLeagueLogo(blob: Blob): Promise<void> {
  const next = await draw(blob);
  await run('readwrite', (s) => s.put(next, KEY));
  loaded = true;
  set(next);
}

/** Reads the logo from a picture, whatever its name, or from the one of this league in a zip. False when the zip has none. */
export async function importLeagueLogo(file: File): Promise<boolean> {
  if (!/\.zip$/i.test(file.name) && !/zip/.test(file.type)) {
    await saveLeagueLogo(file);
    return true;
  }
  const { BlobReader, BlobWriter, ZipReader } = await import('@zip.js/zip.js');
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  try {
    for (const entry of await reader.getEntries()) {
      if (entry.directory || !entry.getData || entry.filename.startsWith('__MACOSX') || !isPicture(entry.filename)) continue;
      if (leagueFromFilename(entry.filename) !== LEAGUE.name) continue;
      await saveLeagueLogo(await entry.getData(new BlobWriter(/\.svg$/i.test(entry.filename) ? 'image/svg+xml' : undefined)));
      return true;
    }
    return false;
  } finally {
    await reader.close();
  }
}
