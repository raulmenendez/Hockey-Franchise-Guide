/**
 * Firebase web config, given at build time in VITE_FIREBASE_CONFIG (GitHub: repository variable
 * FIREBASE_CONFIG, see .github/workflows/deploy-pages.yml). It accepts JSON or the snippet exactly
 * as the Firebase console shows it (`const firebaseConfig = { apiKey: "…", … };`).
 * A web config is not secret: who can read or write what is decided by the Firestore rules.
 * Without it the app has no cloud sync and keeps everything on the device, as always.
 */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

export function parseFirebaseConfig(raw: string | undefined): FirebaseWebConfig | null {
  if (!raw || !raw.trim()) return null;
  const out: Record<string, string> = {};
  for (const m of raw.matchAll(/["']?(\w+)["']?\s*:\s*(["'`])([^"'`]*)\2/g)) out[m[1]] = m[3];
  if (!out.apiKey || !out.projectId || !out.appId) return null;
  return {
    apiKey: out.apiKey,
    authDomain: out.authDomain || `${out.projectId}.firebaseapp.com`,
    projectId: out.projectId,
    appId: out.appId,
    ...(out.storageBucket ? { storageBucket: out.storageBucket } : {}),
    ...(out.messagingSenderId ? { messagingSenderId: out.messagingSenderId } : {}),
  };
}

export const FIREBASE_CONFIG = parseFirebaseConfig(import.meta.env.VITE_FIREBASE_CONFIG as string | undefined);
