import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

const hasValidConfig = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.databaseURL &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
);

export const isFirebaseConfigured = hasValidConfig;
export const firebaseConfigError = hasValidConfig ? null : 'Firebase yapılandırması eksik';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Database | null = null;

if (hasValidConfig) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
}

export { app, auth, db };

export async function ensureAnonymousAuth(): Promise<string> {
  if (!hasValidConfig || !auth) {
    throw new Error('Firebase yapılandırması eksik');
  }

  if (auth.currentUser) {
    return auth.currentUser.uid;
  }

  const existingUser = await new Promise<string | null>((resolve) => {
    const unsubscribe = onAuthStateChanged(auth!, (user) => {
      unsubscribe();
      resolve(user ? user.uid : null);
    });
  });

  if (existingUser) {
    return existingUser;
  }

  const credential = await signInAnonymously(auth);
  return credential.user.uid;
}
