import { useSyncExternalStore } from 'react';

/** Installing the app on the device, from the app itself. */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallState = 'none' | 'prompt' | 'ios';

let offer: InstallPrompt | null = null;
let installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// The browser offers it once, on loading: long before the menu with the button is opened.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallPrompt; emit(); });
window.addEventListener('appinstalled', () => { installed = true; offer = null; emit(); });

const stateNow = (): InstallState => (installed ? 'none' : offer ? 'prompt' : ios ? 'ios' : 'none');

/** 'prompt': the browser can install it; 'ios': by hand, from the share menu; 'none': installed or not possible. */
export const useInstallState = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, stateNow);

export async function installApp() {
  const now = offer;
  if (!now) return;
  // Each offer works once.
  offer = null;
  await now.prompt();
  if ((await now.userChoice).outcome === 'accepted') installed = true;
  emit();
}
