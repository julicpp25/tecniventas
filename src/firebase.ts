import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Firestore,
} from 'firebase/firestore';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);

let firestoreDb: Firestore;
try {
  // Enable persistent offline IndexedDB cache so opening the app without internet
  // preserves all custom users, sales, and service orders on the device.
  firestoreDb = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = firestoreDb;
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export interface GoogleAccountResult {
  email: string;
  displayName: string;
  uid: string;
}

/**
 * Opens the native Google Account chooser on the user's phone/browser
 * so they can select their phone's Gmail account automatically in one tap.
 */
export async function pickGoogleAccountWithPopup(): Promise<GoogleAccountResult> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  if (!user.email) {
    throw new Error('No se pudo obtener el correo de la cuenta Google.');
  }
  return {
    email: user.email,
    displayName: user.displayName || user.email.split('@')[0],
    uid: user.uid,
  };
}

export async function signOutGoogleAuth(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  }
}
