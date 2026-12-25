import { useSyncExternalStore } from 'react';
import type { Franchise } from './types';

/** Short message at the bottom of the screen; with `undo`, it offers to take the last change back. */
export interface Notice {
  text: string;
  /** What it was about, in a softer colour */
  detail?: string;
  /** Applied to the save as it is when you tap Undo */
  undo?: (f: Franchise) => Franchise;
}

let current: Notice | null = null;
const listeners = new Set<() => void>();
const set = (n: Notice | null) => { current = n; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const notify = (n: Notice | string) => set(typeof n === 'string' ? { text: n } : n);
export const clearNotice = () => set(null);
export const useNotice = () => useSyncExternalStore(subscribe, () => current);
