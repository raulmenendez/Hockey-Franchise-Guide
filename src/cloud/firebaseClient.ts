/**
 * Everything that touches the Firebase SDK. Loaded on demand (dynamic import from sync.ts), so
 * people who never sign in never download it.
 */
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { Bytes, collection, connectFirestoreEmulator, doc, documentId, getFirestore, onSnapshot, query, runTransaction, where } from 'firebase/firestore';
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { Franchise } from '../types';
import type { FirebaseWebConfig } from './config';

export interface CloudUser { uid: string; name: string; email: string; photo: string | null }

/** One save in the cloud: users/{uid}/saves/hockey-{franchise id}. */
export interface CloudSave {
  /** Goes up by one with each upload: tells which copy is newer without trusting the devices' clocks. */
  version: number;
  /** Made up for each upload, so a device recognises its own. */
  upload: string;
  /** Date.now() of the device that wrote it, to show it. */
  updatedAt: number;
  /** null = deleted. Unzipped only when asked for. */
  read: () => Franchise | null;
}

// The basketball app keeps its saves in the same collection when both share a Firebase project; this
// prefix tells ours apart (it ignores the ones it does not know).
const PREFIX = 'hockey-';

function toSave(v: Record<string, unknown> | undefined): CloudSave | null {
  if (!v || typeof v.version !== 'number') return null;
  return {
    version: v.version,
    upload: String(v.upload ?? ''),
    updatedAt: Number(v.updatedAt ?? 0),
    // A save has some 2,000 players: zipped it takes about a tenth, far from Firestore's 1 MB per document.
    read: () => (v.data instanceof Bytes ? (JSON.parse(strFromU8(gunzipSync(v.data.toUint8Array()))) as Franchise) : null),
  };
}

export function createClient(config: FirebaseWebConfig) {
  // Named, because the basketball app lives on the same site: signing out of one leaves the other signed in.
  const app = initializeApp(config, 'hockey');
  const auth = getAuth(app);
  const db = getFirestore(app);
  // Local testing only (VITE_FIREBASE_EMULATOR=1 and `firebase emulators:start`).
  if (import.meta.env.VITE_FIREBASE_EMULATOR) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const toUser = (u: User): CloudUser => ({ uid: u.uid, name: u.displayName ?? '', email: u.email ?? '', photo: u.photoURL });

  return {
    onUser(cb: (user: CloudUser | null) => void) {
      return onAuthStateChanged(auth, (u) => cb(u ? toUser(u) : null));
    },
    async signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      if (import.meta.env.VITE_FIREBASE_EMULATOR) {
        // The emulator accepts a made-up Google account (the pop-up needs Google servers).
        await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: 'tester', email: 'tester@example.com', name: 'Tester' })));
        return;
      }
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        // Some installed apps block pop-ups: go to Google and come back instead.
        const code = (e as { code?: string }).code;
        if (code !== 'auth/popup-blocked' && code !== 'auth/operation-not-supported-in-this-environment') throw e;
        await signInWithRedirect(auth, provider);
      }
    },
    signOut: () => signOut(auth),
    /** Every save of this user, by franchise id; called again on each change made from any device. */
    watchSaves(uid: string, cb: (saves: Map<string, CloudSave>, fromCache: boolean) => void, onError: (e: unknown) => void) {
      return onSnapshot(
        query(collection(db, 'users', uid, 'saves'), where(documentId(), '>=', PREFIX), where(documentId(), '<', `${PREFIX}\uf8ff`)),
        // Without metadata changes, an account with no saves opened offline would never hear from the server.
        { includeMetadataChanges: true },
        (snap) => {
          const out = new Map<string, CloudSave>();
          snap.forEach((d) => {
            const s = toSave(d.data());
            if (s) out.set(d.id.slice(PREFIX.length), s);
          });
          cb(out, snap.metadata.fromCache);
        },
        onError
      );
    },
    /**
     * Uploads a save (null = deleted) only if the cloud still has the copy this device started from:
     * `version`, or its own previous upload. Otherwise writes nothing and returns the cloud's copy.
     */
    writeSave(uid: string, id: string, franchise: Franchise | null, upload: string, from: { version?: number; upload?: string }): Promise<{ version: number } | { newer: CloudSave }> {
      const ref = doc(db, 'users', uid, 'saves', PREFIX + id);
      const data = franchise && Bytes.fromUint8Array(gzipSync(strToU8(JSON.stringify(franchise))));
      return runTransaction(db, async (tx) => {
        const now = toSave((await tx.get(ref)).data());
        if (now) {
          if (now.upload === upload) return { version: now.version }; // it had arrived; only the answer was lost
          if (now.version !== from.version && now.upload !== from.upload) return { newer: now };
        }
        const version = Math.max(now?.version ?? 0, from.version ?? 0) + 1;
        tx.set(ref, { version, upload, updatedAt: Date.now(), data });
        return { version };
      });
    },
  };
}

export type CloudClient = ReturnType<typeof createClient>;
