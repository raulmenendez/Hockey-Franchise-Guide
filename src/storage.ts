import type { Franchise } from './types';

const KEY = 'hockey-franchise-guide:v1';

export function loadFranchises(): Franchise[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Franchise[]) : [];
  } catch {
    return [];
  }
}

/** False if it does not fit in this device's storage. */
export function saveFranchises(list: Franchise[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

const OPEN_KEY = 'hfg-open-save';
/** The save you had open on this device; the first one if there is none. */
export function lastOpenSave(list: Franchise[]): string | null {
  let id: string | null = null;
  try { id = localStorage.getItem(OPEN_KEY); } catch { /* ignore */ }
  return (list.find((f) => f.id === id) ?? list[0])?.id ?? null;
}
export function rememberOpenSave(id: string) {
  try { localStorage.setItem(OPEN_KEY, id); } catch { /* ignore */ }
}

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
