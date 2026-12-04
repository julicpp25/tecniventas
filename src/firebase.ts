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
import { Capacitor, registerPlugin } from '@capacitor/core';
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

interface DeviceAccountPluginInterface {
  pickGoogleAccount: () => Promise<{ email: string }>;
}

const DeviceAccount = registerPlugin<DeviceAccountPluginInterface>('DeviceAccount');

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export interface GoogleAccountResult {
  email: string;
  displayName: string;
  uid: string;
  source: 'native-android' | 'google-popup';
}

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

const DEFAULT_NATIVE_API_BASE =
  'https://ais-pre-dprabny24zrb2ek5szulxp-373507003832.us-east1.run.app';

export function getApiUrl(path: string): string {
  if (!isNativeAndroidApp()) {
    return path;
  }
  const base =
    (import.meta as any).env?.VITE_API_BASE_URL || DEFAULT_NATIVE_API_BASE;
  return `${String(base).replace(/\/+$/, '')}${path}`;
}

export function formatFirebaseAuthError(err: any): string {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Selección cancelada.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Tu navegador bloqueó la ventana emergente de Google. Usa el botón de código por correo o escribe tu Gmail.';
  }
  if (
    code === 'auth/unauthorized-domain' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    msg.includes('requested action is invalid')
  ) {
    return 'El inicio rápido con navegador de Google no está disponible en este entorno móvil. Usa la verificación por código a tu Gmail.';
  }
  return err?.message || 'No se pudo completar la verificación con Google.';
}

/**
 * Picks a Google account on the user's device:
 * - On Capacitor Android APK: opens the native Android system account chooser WITHOUT opening any browser.
 * - On Web: uses Google signInWithPopup with clear mobile error handling.
 */
export async function pickGoogleAccountWithPopup(): Promise<GoogleAccountResult> {
  if (isNativeAndroidApp()) {
    const res = await DeviceAccount.pickGoogleAccount();
    if (!res?.email) {
      throw new Error('No se seleccionó ninguna cuenta del celular.');
    }
    return {
      email: res.email.trim(),
      displayName: res.email.split('@')[0],
      uid: `native_${res.email.trim().toLowerCase()}`,
      source: 'native-android',
    };
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    if (!user.email) {
      throw new Error('No se pudo obtener el correo de la cuenta Google.');
    }
    return {
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      uid: user.uid,
      source: 'google-popup',
    };
  } catch (err: any) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signOutGoogleAuth(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  }
}
