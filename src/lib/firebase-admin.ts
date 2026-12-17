import fs from 'fs';
import path from 'path';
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
      const db = getFirestore(app);
      try {
        db.settings({ ignoreUndefinedProperties: true });
      } catch (_) {}
      cachedAdminResult = { app, auth: getAuth(app), db };
      return cachedAdminResult;
    }

    // getEnvValue() checks the environment and .env.local files discovered from
    // the application root and current server directory.
    const projectId =
      getEnvValue('FIREBASE_PROJECT_ID') ||
      getEnvValue('NEXT_PUBLIC_FIREBASE_PROJECT_ID') ||
      'studio-2642813347-1f8c4';
    let clientEmail = getEnvValue('FIREBASE_CLIENT_EMAIL');
    let privateKey = formatPrivateKey(getEnvValue('FIREBASE_PRIVATE_KEY'));

    if (!clientEmail || !privateKey) {
      const rawServiceAccount =
        getEnvValue('FIREBASE_SERVICE_ACCOUNT') ||
        getEnvValue('FIREBASE_SERVICE_ACCOUNT_KEY');
      if (rawServiceAccount) {
        try {
          const parsed = JSON.parse(rawServiceAccount);
          if (parsed?.client_email && parsed?.private_key) {
            clientEmail = parsed.client_email;
            privateKey = formatPrivateKey(parsed.private_key);
          }
        } catch (_) {}
      }
    }

    if (!clientEmail || !privateKey) {
      try {
        const candidateFiles = [
          path.resolve(process.cwd(), 'studio-2642813347-1f8c4-firebase-adminsdk-fbsvc-c0a3465cd5.json'),
          path.resolve(process.cwd(), 'serviceAccountKey.json'),
        ];
        for (const file of candidateFiles) {
          if (fs.existsSync(file)) {
            const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
            if (raw.client_email && raw.private_key) {
              clientEmail = raw.client_email;
              privateKey = formatPrivateKey(raw.private_key);
              break;
            }
          }
        }
      } catch (_) {}
    }

    let app: App;

    if (clientEmail && privateKey) {
      app = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        projectId,
        storageBucket:
          getEnvValue('FIREBASE_STORAGE_BUCKET') ||
          getEnvValue('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'),
      });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE) {
      // Fallback to application default credentials (ADC) only when explicitly configured (e.g. Cloud Run / App Hosting)
      app = initializeApp({
        projectId,
        storageBucket:
          getEnvValue('FIREBASE_STORAGE_BUCKET') ||
          getEnvValue('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'),
      });
    } else {
      console.warn('[Firebase Admin Initialization Notice]: Missing FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY credentials.');
      return null;
    }

    const db = getFirestore(app);
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch (_) {}

    cachedAdminResult = {
      app,
      auth: getAuth(app),
      db,
    };
    return cachedAdminResult;
  } catch (err: unknown) {
    console.warn('[Firebase Admin Initialization Notice]:', (err instanceof Error ? err.message : String(err)) || err);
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

