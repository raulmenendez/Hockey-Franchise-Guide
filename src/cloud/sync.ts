/**
 * Sync of your saves between devices (Firebase: Google sign-in + Firestore), as in the basketball app.
 *
 * The app keeps saving everything in localStorage exactly as before; App tells this module after each
 * save (noteSaves) and it mirrors every franchise to the cloud:
 *  - a change on this device is uploaded a moment later;
 *  - a change made on another device replaces the copy here, with a notice;
 *  - a save made or deleted on one device appears or disappears on the others.
 * If a save changed on two devices without them having synced in between, nothing is overwritten: you
 * choose which one to keep (`conflicts`).
 * Logos (IndexedDB), display preferences and what you have already seen stay on each device.
 */
import { useSyncExternalStore } from 'react';
import { t } from '../i18n';
import { notify } from '../notices';
import type { Franchise } from '../types';
import { FIREBASE_CONFIG } from './config';
import type { CloudClient, CloudSave, CloudUser } from './firebaseClient';

export type SyncStatus = 'off' | 'signed-out' | 'connecting' | 'syncing' | 'synced' | 'offline' | 'error';

export interface Conflict { id: string; here: Franchise; cloud: Franchise; cloudAt: number; version: number }

export interface SyncState {
  status: SyncStatus;
  user: CloudUser | null;
  /** Time of the last upload or download. */
  lastSync: number | null;
  /** Spanish source text of the last problem (translated by the UI), with its code if it is not a known one. */
  error: { text: string; code?: string } | null;
  conflicts: Conflict[];
  /** The account and this device had different saves: ask once which one to go on with here. */
  choose: boolean;
}

// The basketball app shares this site's localStorage: our keys need their own prefix.
const ON_KEY = 'hfg-cloud-on';
const META_KEY = 'hfg-cloud-meta';
/** Account whose saves you have already chosen from on this device. */
const CHOSEN_KEY = 'hfg-cloud-chosen';
const PUSH_DELAY = 1200;
const RETRY_DELAY = 30_000;

/* What this device knows of the cloud, kept between visits ------------------- */

interface SaveMeta {
  /** Version of the cloud copy this device holds; missing = never synced here. */
  version?: number;
  /** Changed (or deleted) here and not uploaded yet. */
  dirty?: boolean;
  /** Last upload sent without an answer yet: it may have arrived. */
  upload?: string;
}
interface Meta { uid?: string; saves: Record<string, SaveMeta> }

let meta: Meta = { saves: {} };

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage full or blocked */ }
}
const saveMeta = () => write(META_KEY, JSON.stringify(meta));
const metaOf = (id: string): SaveMeta => (meta.saves[id] ??= {});

/* State for the UI ------------------------------------------------------------ */

let state: SyncState = { status: FIREBASE_CONFIG ? 'signed-out' : 'off', user: null, lastSync: null, error: null, conflicts: [], choose: false };
const listeners = new Set<() => void>();
function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCloudSync = () => useSyncExternalStore(subscribe, () => state);

/* The saves on this device ------------------------------------------------------ */

type Change = (list: Franchise[]) => Franchise[];
/** As last written in localStorage; null until App says so for the first time. */
let local: Map<string, Franchise> | null = null;
let changeSaves: (c: Change) => void = () => {};
/** Copies brought from the cloud (or removed because of it) on their way to localStorage, with their version. */
const incoming = new WeakMap<Franchise, number>();
const removing = new Map<string, number>();
/** Copies the app touched up by itself, with the one each comes from. */
const touchedUp = new WeakMap<Franchise, Franchise>();

/**
 * Call when the app changes a save without you doing anything (e.g. estimated overalls that follow the
 * real season, which every device works out by itself). It is not a change of yours to upload: if it were,
 * a device that had been closed would seem to have changed apart as soon as it opens, and instead of taking
 * the newer copy of the account it would ask which one to keep.
 */
export function noteTouchUp(from: Franchise, to: Franchise) {
  if (to !== from) touchedUp.set(to, from);
  return to;
}

export function connectSaves(change: (c: Change) => void) {
  changeSaves = change;
}

/** Call after every successful write of the saves to localStorage. */
export function noteSaves(list: Franchise[]) {
  const before = local;
  local = new Map(list.map((f) => [f.id, f]));
  if (!before || !meta.uid) return;
  let changed = false;
  const mark = (id: string, cloudVersion: number | undefined) => {
    changed = true;
    if (cloudVersion !== undefined) meta.saves[id] = { version: cloudVersion };
    else { metaOf(id).dirty = true; schedulePush(id); }
  };
  for (const f of list) {
    const old = before.get(f.id);
    let source = f;
    for (let from: Franchise | undefined; source !== old && (from = touchedUp.get(source)); ) source = from;
    if (source !== old) mark(f.id, incoming.get(source));
  }
  for (const id of before.keys()) if (!local.has(id)) { mark(id, removing.get(id)); removing.delete(id); }
  if (changed) saveMeta();
}

const same = (a: Franchise, b: Franchise) => JSON.stringify(a) === JSON.stringify(b);

function bring(id: string, franchise: Franchise | null, version: number) {
  if (franchise) {
    incoming.set(franchise, version);
    changeSaves((l) => (l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? franchise : x)) : [...l, franchise]));
  } else {
    removing.set(id, version);
    changeSaves((l) => l.filter((x) => x.id !== id));
  }
}

/* Cloud → device ------------------------------------------------------------------ */

let client: CloudClient | null = null;
let clientPromise: Promise<CloudClient> | null = null;
let stopWatching: (() => void) | null = null;
let latest = new Map<string, CloudSave>();
const timers = new Map<string, number>();
const uploading = new Set<string>();
/** Saves new to this device in the last answer of the cloud */
const bringing = new Set<string>();

const saveChosen = () => { if (state.user) write(CHOSEN_KEY, state.user.uid); };

function onCloudSaves(saves: Map<string, CloudSave>, fromCache: boolean) {
  // A copy from the SDK's cache may be empty or old: wait for the server before deciding anything.
  if (fromCache) return refreshStatus();
  latest = saves;
  const before = new Set(local?.keys());
  bringing.clear();
  let updated = false;
  for (const [id, cloud] of saves) updated = receive(id, cloud) || updated;
  // First time with this account: the saves of both are now in the list, but the one open is still this
  // device's. Without asking, it looks as if the other had never arrived.
  const first = state.user !== null && read(CHOSEN_KEY) !== state.user.uid;
  if (first) {
    if (before.size && before.size + bringing.size > 1) setState({ choose: true });
    else saveChosen();
  } else if (bringing.size) {
    notify({ text: t('Partida nueva de tu otro dispositivo'), detail: t('está en Tus partidas') });
  }
  // Made here before signing in, or gone from the cloud
  for (const [id] of local ?? []) if (!saves.has(id) && !uploading.has(id)) { metaOf(id).dirty = true; schedulePush(id, 0); }
  saveMeta();
  if (updated) notify(t('Actualizado con tu otro dispositivo'));
  setState({ error: null, lastSync: updated || !state.lastSync ? Date.now() : state.lastSync });
  refreshStatus();
}

/** Compares the cloud's copy of a save with the one here. True if it replaced a save of this device. */
function receive(id: string, cloud: CloudSave): boolean {
  if (uploading.has(id)) return false; // looked at again when the upload ends
  const m = metaOf(id);
  if (m.version !== undefined && cloud.version <= m.version) {
    if (m.dirty) schedulePush(id, 0);
    return false;
  }
  const here = local?.get(id);
  const waiting = state.conflicts.find((c) => c.id === id);
  if (waiting?.version === cloud.version) return false;
  const settle = (dirty: boolean) => {
    meta.saves[id] = { version: cloud.version, ...(dirty ? { dirty } : {}) };
    if (dirty) schedulePush(id, 0);
    if (waiting) setState({ conflicts: state.conflicts.filter((c) => c !== waiting) });
    return false;
  };

  let theirs: Franchise | null;
  try {
    theirs = cloud.read();
  } catch {
    setState({ error: { text: 'No se pudo leer una partida de tu cuenta.' } });
    return false;
  }
  if (!theirs) {
    // Deleted on another device. Changes made here since then win over the deletion.
    if (!here) return settle(false);
    if (m.dirty || m.version === undefined) return settle(true);
    bring(id, null, cloud.version);
    return true;
  }
  if (!here) {
    // Deleted here just after an upload whose answer never came: go on with the deletion.
    if (m.dirty && m.upload && m.upload === cloud.upload) return settle(true);
    bringing.add(id);
    bring(id, theirs, cloud.version);
    return false;
  }
  if (same(theirs, here)) return settle(false);
  if (m.upload && m.upload === cloud.upload) return settle(true);
  if (m.version !== undefined && !m.dirty) {
    bring(id, theirs, cloud.version);
    return true;
  }
  const conflict: Conflict = { id, here, cloud: theirs, cloudAt: cloud.updatedAt, version: cloud.version };
  setState({ conflicts: [...state.conflicts.filter((c) => c.id !== id), conflict] });
  return false;
}

/* Device → cloud -------------------------------------------------------------------- */

function schedulePush(id: string, delay = PUSH_DELAY) {
  if (!state.user) return;
  window.clearTimeout(timers.get(id));
  timers.set(id, window.setTimeout(() => { timers.delete(id); void push(id); }, delay));
  refreshStatus();
}

async function push(id: string) {
  const user = state.user;
  const m = metaOf(id);
  if (!client || !user || !m.dirty || uploading.has(id) || state.conflicts.some((c) => c.id === id)) return refreshStatus();
  // Offline changes wait here, not in the SDK: they are compared with the cloud when the network is back.
  if (!navigator.onLine) return refreshStatus();
  const franchise = local?.get(id) ?? null;
  if (franchise && !franchise.players.length) return refreshStatus(); // new save: its rosters are still loading
  if (!franchise && m.version === undefined && !m.upload) {
    delete meta.saves[id]; // made and deleted here without ever being uploaded
    saveMeta();
    return refreshStatus();
  }
  const from = { version: m.version, upload: m.upload };
  const upload = Math.random().toString(36).slice(2) + Date.now().toString(36);
  m.upload = upload;
  saveMeta();
  uploading.add(id);
  refreshStatus();
  try {
    const res = await client.writeSave(user.uid, id, franchise, upload, from);
    uploading.delete(id);
    if (state.user?.uid !== user.uid) return;
    if ('newer' in res) {
      if (from.upload) m.upload = from.upload; else delete m.upload;
      latest.set(id, res.newer);
    } else {
      const changedSince = (local?.get(id) ?? null) !== franchise;
      meta.saves[id] = { version: res.version, ...(changedSince ? { dirty: true } : {}) };
      setState({ lastSync: Date.now(), error: null });
    }
    // Another device may have written while we did
    const cloud = latest.get(id);
    if (cloud && receive(id, cloud)) notify(t('Actualizado con tu otro dispositivo'));
    if (metaOf(id).dirty) schedulePush(id);
    saveMeta();
  } catch (e) {
    uploading.delete(id);
    if (state.user?.uid !== user.uid) return;
    setState({ error: errorOf(e) });
    window.setTimeout(retry, RETRY_DELAY);
  }
  refreshStatus();
}

/** After a failure or a network cut: listen again if needed and upload what is waiting. */
function retry() {
  if (!state.user || !navigator.onLine) return;
  if (!stopWatching) watch(state.user);
  for (const [id, m] of Object.entries(meta.saves)) if (m.dirty) schedulePush(id, 0);
  refreshStatus();
}

/* Account ------------------------------------------------------------------------------ */

function refreshStatus() {
  if (!state.user) return;
  const status: SyncStatus = !navigator.onLine ? 'offline' : state.error ? 'error' : timers.size || uploading.size || !state.lastSync ? 'syncing' : 'synced';
  if (status !== state.status) setState({ status });
}

function errorOf(e: unknown): SyncState['error'] {
  const code = String((e as { code?: string })?.code ?? '');
  if (code.includes('unauthorized-domain')) return { text: 'Este sitio no está en los dominios autorizados de Firebase.' };
  if (code.includes('permission-denied')) return { text: 'Las reglas de Firestore no dejan acceder a tus partidas.' };
  if (code.includes('network') || code.includes('unavailable')) return { text: 'Sin conexión. Se sincronizará al volver a tener red.' };
  if (code.includes('not-found') || code.includes('failed-precondition')) return { text: 'Aún no está creada la base de datos Firestore en Firebase.' };
  return { text: 'No se pudo sincronizar.', code: code || undefined };
}

function loadClient(): Promise<CloudClient> {
  if (!FIREBASE_CONFIG) return Promise.reject(new Error('not configured'));
  const config = FIREBASE_CONFIG;
  clientPromise ??= import('./firebaseClient').then((mod) => {
    client = mod.createClient(config);
    client.onUser(onUser);
    return client;
  }).catch((e) => { clientPromise = null; throw e; }); // offline before it was ever downloaded: try again later
  return clientPromise;
}

function watch(user: CloudUser) {
  stopWatching = client!.watchSaves(user.uid, onCloudSaves, (e) => {
    stopWatching = null;
    setState({ error: errorOf(e) });
    refreshStatus();
  });
}

function stop() {
  stopWatching?.();
  stopWatching = null;
  timers.forEach((id) => window.clearTimeout(id));
  timers.clear();
  latest = new Map();
}

function onUser(user: CloudUser | null) {
  stop();
  if (!user) return setState({ status: 'signed-out', user: null, conflicts: [], choose: false, lastSync: null });
  // What this device knew was about another account: start afresh with this one.
  if (meta.uid !== user.uid) { meta = { uid: user.uid, saves: {} }; saveMeta(); }
  setState({ user, error: null, conflicts: [], lastSync: null });
  refreshStatus();
  watch(user);
}

/** Call once before the app renders. */
export function initCloudSync() {
  if (!FIREBASE_CONFIG) return;
  try {
    const m = JSON.parse(read(META_KEY) ?? 'null') as Meta | null;
    if (m?.saves) meta = m;
  } catch { /* start afresh */ }
  if (read(ON_KEY) !== '1') return;
  const connect = () => {
    if (client) return retry();
    setState({ status: 'connecting' });
    loadClient().catch(() => setState({ status: 'offline' }));
  };
  connect();
  listenForNetwork(connect);
}

let listening = false;
function listenForNetwork(back: () => void) {
  if (listening) return;
  listening = true;
  window.addEventListener('online', back);
  window.addEventListener('offline', refreshStatus);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.error) retry(); });
}

export async function signInToSync() {
  setState({ status: 'connecting', error: null });
  try {
    const c = await loadClient();
    write(ON_KEY, '1'); // before signing in: it may leave the page and come back
    await c.signIn();
    listenForNetwork(retry);
  } catch (e) {
    if (state.user) return refreshStatus();
    write(ON_KEY, '0');
    const code = String((e as { code?: string })?.code ?? '');
    const cancelled = code.includes('popup-closed') || code.includes('cancelled-popup');
    setState({ status: 'signed-out', error: cancelled ? null : navigator.onLine ? errorOf(e) : errorOf({ code: 'network' }) });
  }
}

/** The saves stay on this device, and in the account. */
export async function signOutOfSync() {
  stop();
  write(ON_KEY, '0');
  await client?.signOut().catch(() => undefined);
  setState({ status: 'signed-out', user: null, conflicts: [], choose: false, lastSync: null, error: null });
}

/** You picked the save to go on with (App opens it); the others stay in the list. */
export function finishChoosing() {
  saveChosen();
  setState({ choose: false });
}

/** Answer to a conflict: keep the account's save or this device's. */
export function resolveConflict(id: string, keep: 'cloud' | 'device') {
  const c = state.conflicts.find((x) => x.id === id);
  if (!c) return;
  setState({ conflicts: state.conflicts.filter((x) => x !== c) });
  if (keep === 'cloud') return bring(id, c.cloud, c.version);
  meta.saves[id] = { version: c.version, dirty: true };
  saveMeta();
  schedulePush(id, 0);
}
