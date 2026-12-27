import { useEffect, useSyncExternalStore } from 'react';
import { defaultTeams, nickname } from './league';
import { LEAGUE, leagueFromFilename, saveLeagueLogo } from './leagueLogo';

/**
 * Team logos the player imports from a zip of their own. They stay on this device
 * (IndexedDB) and are never part of the app or the repository. Keyed by team abbreviation.
 */
const DB_NAME = 'hfg-logos';
/** The same logos at the size of the header, read one at a time. */
const BIG_DB_NAME = 'hfg-logos-big';
const STORE = 'logos';
const MAX_LOGO_PX = 128;
const BIG_LOGO_PX = 480;

let logos: Record<string, string> = {};
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function openDb(name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('indexedDB'));
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readAll(): Promise<Record<string, string>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const out: Record<string, string> = {};
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const cur = req.result;
        if (!cur) return;
        out[String(cur.key)] = cur.value as string;
        cur.continue();
      };
      tx.oncomplete = () => { db.close(); resolve(out); };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return {};
  }
}

async function write(next: Record<string, string>, name = DB_NAME): Promise<boolean> {
  try {
    const db = await openDb(name);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      store.clear();
      for (const [k, v] of Object.entries(next)) store.put(v, k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  void readAll().then((l) => {
    logos = l;
    emit();
  });
}

function subscribe(l: () => void) {
  ensureLoaded();
  listeners.add(l);
  return () => listeners.delete(l);
}

/** All imported logos by team abbreviation (empty until the player imports a zip). */
export const useLogos = () => useSyncExternalStore(subscribe, () => logos, () => logos);

async function readBig(abbr: string): Promise<string | null> {
  try {
    const db = await openDb(BIG_DB_NAME);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(abbr);
      tx.oncomplete = () => { db.close(); resolve((req.result as string | undefined) ?? null); };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return null;
  }
}

// The big logos asked for so far: null when it is not on this device (imported before there were big ones).
let bigs: { of: Record<string, string>; src: Record<string, string | null | undefined> } = { of: {}, src: {} };
function askBig(abbr: string) {
  // Other logos (a new zip, a removed one): what was read before no longer counts.
  if (bigs.of !== logos) bigs = { of: logos, src: {} };
  if (abbr in bigs.src) return;
  const asked = bigs;
  asked.src[abbr] = undefined;
  void readBig(abbr).then((src) => { if (bigs === asked) { asked.src[abbr] = src; emit(); } });
}
const bigOf = (abbr?: string) => (abbr && bigs.of === logos ? bigs.src[abbr] : undefined);

/** A team's logo for the headers: the big one, or the small one while there is no other. */
export function useBigLogo(abbr: string): string | undefined {
  const all = useLogos();
  const small = all[abbr];
  const src = useSyncExternalStore(subscribe, () => bigOf(abbr), () => undefined);
  useEffect(() => { if (small) askBig(abbr); }, [abbr, all, small]);
  return small && (src ?? small);
}

/** True when your team's logo was imported before the app kept the big one: importing the zip again brings it. */
export function useLogoIsSmall(abbr?: string): boolean {
  const all = useLogos();
  const small = all[abbr ?? ''];
  const src = useSyncExternalStore(subscribe, () => bigOf(abbr), () => undefined);
  useEffect(() => { if (abbr && small) askBig(abbr); }, [abbr, all, small]);
  return !!small && src === null;
}

/** Keeps these logos in place of the ones there were: none of the previous zip stays. */
export async function saveLogos(next: Record<string, string>, bigOnes: Record<string, string> = {}): Promise<boolean> {
  if (!(await write(next))) return false;
  // Without room for the big ones the header uses the small one.
  if (!(await write(bigOnes, BIG_DB_NAME))) await write({}, BIG_DB_NAME);
  logos = next;
  emit();
  return true;
}

export async function clearLogos(): Promise<void> {
  await write({});
  await write({}, BIG_DB_NAME);
  logos = {};
  emit();
}

const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Common alternative names and abbreviations found in logo packs.
const ALIASES: Record<string, string> = {
  'montreal': 'MTL', 'canadiens-de-montreal': 'MTL', 'habs': 'MTL', 'mon': 'MTL', 'tb': 'TBL', 'tampa-bay': 'TBL', 'nj': 'NJD', 'la': 'LAK', 'la-kings': 'LAK',
  'sj': 'SJS', 'was': 'WSH', 'wsh': 'WSH', 'nsh': 'NSH', 'nas': 'NSH', 'cbj': 'CBJ', 'clb': 'CBJ', 'vgk': 'VGK', 'veg': 'VGK', 'vegas': 'VGK', 'las-vegas-golden-knights': 'VGK',
  'utah': 'UTA', 'utah-hockey-club': 'UTA', 'utah-mammoth': 'UTA', 'ny-rangers': 'NYR', 'ny-islanders': 'NYI', 'st-louis-blues': 'STL', 'saint-louis-blues': 'STL',
  'cal': 'CGY', 'win': 'WPG', 'chicago-black-hawks': 'CHI', 'anaheim-mighty-ducks': 'ANA', 'mighty-ducks': 'ANA', 'leafs': 'TOR',
};

let nameIndex: Record<string, string> | null = null;
function teamIndex() {
  if (nameIndex) return nameIndex;
  const idx: Record<string, string> = { ...ALIASES };
  for (const t of defaultTeams()) {
    idx[slugify(t.name)] = t.abbr;
    idx[slugify(nickname(t))] = t.abbr;
    idx[slugify(t.abbr)] = t.abbr;
    if (t.city) idx[slugify(`${t.city} ${nickname(t)}`)] = t.abbr;
  }
  return (nameIndex = idx);
}

/** Team abbreviation for a logo file name ("new-york-rangers.png", "rangers.png", "NYR.png", "logos/nhl_nyr_logo.png"). */
export function teamFromFilename(name: string): string | null {
  const idx = teamIndex();
  let base = slugify(name.split('/').pop()!.replace(/\.[^.]+$/, ''));
  base = base.replace(/-(19|20)\d{2}(-(19|20)?\d{2}|-present)?$/, '');
  if (idx[base]) return idx[base];
  const trimmed = base.replace(/^(nhl|logo|team)-+/, '').replace(/-+(logo|primary|primary-logo|cap|icon)$/, '');
  return idx[trimmed] ?? null;
}

/** The logo centred in a square, at each size. A vector one is drawn as big as it is asked for. */
function blobToLogoDataUrls(blob: Blob, sizes: number[], vector: boolean): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const out: string[] = [];
      for (const size of sizes) {
        const fit = size / Math.max(img.width || 1, img.height || 1);
        // Small pictures are not enlarged in their box, except in the big size, where the header sizes the box.
        const scale = vector || size > MAX_LOGO_PX ? fit : Math.min(1, fit);
        const w = Math.max(1, Math.round((img.width || size) * scale));
        const h = Math.max(1, Math.round((img.height || size) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('canvas'));
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        out.push(canvas.toDataURL('image/png'));
      }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

export interface LogoImportResult { imported: number; skipped: string[]; /** The zip had the logo of the league too */ league?: boolean; error?: string }

/** Reads every image of a zip whose file name matches a team. */
export async function importLogosFromZip(file: File): Promise<{ logos: Record<string, string>; big: Record<string, string>; result: LogoImportResult }> {
  const { BlobReader, ZipReader, BlobWriter } = await import('@zip.js/zip.js');
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  const entries = await reader.getEntries();
  const out: Record<string, string> = {};
  const big: Record<string, string> = {};
  const skipped: string[] = [];
  let league = false;
  for (const entry of entries) {
    if (entry.directory || !entry.getData) continue;
    const name = entry.filename;
    const base = name.split('/').pop() ?? '';
    if (name.startsWith('__MACOSX') || base.startsWith('.')) continue;
    if (!/\.(png|jpe?g|gif|svg|webp)$/i.test(name)) { skipped.push(base); continue; }
    const of = leagueFromFilename(name);
    if (of) {
      // The logo of the league is kept apart; the ones of other leagues are not for this app.
      if (of !== LEAGUE.name) continue;
      try {
        await saveLeagueLogo(await entry.getData(new BlobWriter(/\.svg$/i.test(name) ? 'image/svg+xml' : undefined)));
        league = true;
      } catch {
        skipped.push(base);
      }
      continue;
    }
    const abbr = teamFromFilename(name);
    if (!abbr) { skipped.push(base); continue; }
    try {
      const vector = /\.svg$/i.test(name);
      const raw = await entry.getData(new BlobWriter(vector ? 'image/svg+xml' : undefined));
      [out[abbr], big[abbr]] = await blobToLogoDataUrls(raw, [MAX_LOGO_PX, BIG_LOGO_PX], vector);
    } catch {
      skipped.push(base);
    }
  }
  await reader.close();
  return { logos: out, big, result: { imported: Object.keys(out).length, skipped, league } };
}
