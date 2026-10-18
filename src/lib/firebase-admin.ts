import { initializeApp, getApps, cert, getApp, App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getEnvValue } from './runtime-credentials';

function formatPrivateKey(key: string | undefined): string | undefined {
  if (!key) return undefined;
  let clean = key.trim();
  if ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith("'") && clean.endsWith("'"))) {
    clean = clean.slice(1, -1);
  }
  return clean.replace(/\\n/g, '\n');
}

let cachedAdminResult: { app: App; auth: ReturnType<typeof getAuth>; db: ReturnType<typeof getFirestore> } | null = null;

export function initFirebaseAdmin(): { app: App; auth: ReturnType<typeof getAuth>; db: ReturnType<typeof getFirestore> } | null {
  if (cachedAdminResult) return cachedAdminResult;

  try {
    if (getApps().length > 0) {
      const app = getApp();
      cachedAdminResult = { app, auth: getAuth(app), db: getFirestore(app) };
      return cachedAdminResult;
    }

    // getEnvValue() also reads the .env.local discovered via SGPC_USER_DATA_DIR /
    // SGPC_APP_ROOT, which is how the packaged desktop app (whose process.cwd() is
    // the .next/standalone build output) resolves its service account.
    const projectId =
      getEnvValue('FIREBASE_PROJECT_ID') ||
      getEnvValue('NEXT_PUBLIC_FIREBASE_PROJECT_ID') ||
      'studio-2642813347-1f8c4';
    const clientEmail = getEnvValue('FIREBASE_CLIENT_EMAIL');
    const privateKey = formatPrivateKey(getEnvValue('FIREBASE_PRIVATE_KEY'));

    let app: App;

    if (clientEmail && privateKey) {
      app = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        projectId,
      });
    } else {
      // Fallback to application default credentials (ADC) or environment-managed credential
      app = initializeApp({
        projectId,
      });
    }

    cachedAdminResult = {
      app,
      auth: getAuth(app),
      db: getFirestore(app),
    };
    return cachedAdminResult;
  } catch (err: any) {
    console.warn('[Firebase Admin Initialization Notice]:', err?.message || err);
    return null;
  }
}

export const getAdminAuth = () => {
  const admin = initFirebaseAdmin();
  return admin ? admin.auth : null;
};

export const getAdminDb = () => {
  const admin = initFirebaseAdmin();
  return admin ? admin.db : null;
};

