import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || 'AIzaSyDKTP7oGwGt-AyFFKRr_hoSiCpbWccskuw',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || 'pasta-ruleti.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL?.trim() ||
    'https://pasta-ruleti-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || 'pasta-ruleti',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || 'pasta-ruleti.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '459621392591',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '1:459621392591:web:616b4aafed4ebde79117ba',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || 'G-JL61JGL2X5',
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
