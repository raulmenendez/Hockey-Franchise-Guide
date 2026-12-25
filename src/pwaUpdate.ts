import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

/**
 * Service-worker updates. The new worker waits instead of taking over on its own ("prompt" mode),
 * so the app can say a new version is ready and reload only when you tap Update.
 */
const CHECK_EVERY_MS = 30 * 60 * 1000;

let needRefresh = false;
let applyUpdateFn: ((reload?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function initPwaUpdates() {
  applyUpdateFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      needRefresh = true;
      emit();
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Installed apps on phones can stay open for days: look for a new version
      // whenever the app comes back to the foreground and every 30 minutes.
      const check = () => {
        if (document.visibilityState !== 'visible' || !navigator.onLine || registration.installing) return;
        registration.update().catch(() => { /* offline: try again next time */ });
      };
      document.addEventListener('visibilitychange', check);
      window.addEventListener('online', check);
      setInterval(check, CHECK_EVERY_MS);
    },
  });
}

export function useNeedRefresh() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => needRefresh,
  );
}

/** Activates the waiting worker and reloads the page on the new version. */
export function applyUpdate() {
  if (!applyUpdateFn) return window.location.reload();
  // A page opened before any worker existed isn't controlled, so the worker can't reload it: do it here.
  const uncontrolled = !navigator.serviceWorker?.controller;
  void applyUpdateFn(true);
  if (uncontrolled) setTimeout(() => window.location.reload(), 1500);
}

export function dismissUpdate() {
  needRefresh = false;
  emit();
}

/** "2026-12-22 · abc1234": build date and commit, shown in Ajustes. */
export const APP_VERSION = `${__APP_BUILD_DATE__} · ${__APP_COMMIT__}`;
