import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

export type FirebaseConfigSource = 'applet' | 'none';

const appletHasConfig = Boolean(
  appletConfig?.apiKey &&
    appletConfig?.projectId &&
    appletConfig.projectId !== 'remixed-project-id'
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;
let firebaseConfigSource: FirebaseConfigSource = 'none';

if (appletHasConfig) {
  app = initializeApp({
    apiKey: appletConfig.apiKey,
    authDomain: appletConfig.authDomain,
    projectId: appletConfig.projectId,
    storageBucket: appletConfig.storageBucket,
    messagingSenderId: appletConfig.messagingSenderId,
    appId: appletConfig.appId,
  });
  auth = getAuth(app);
  db = appletConfig.firestoreDatabaseId
    ? getFirestore(app, appletConfig.firestoreDatabaseId)
    : getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  firebaseConfigSource = 'applet';

  // Validate Firestore connectivity on startup
  void (async function testConnection() {
    if (!db) return;
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.error('Please check your Firebase configuration.');
      }
    }
  })();
}

export const isFirebaseConfigured = Boolean(app && auth && db);
export const activeProjectId = appletHasConfig ? appletConfig.projectId : '';
export { app, auth, db, googleProvider, firebaseConfigSource };
