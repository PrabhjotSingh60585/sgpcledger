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

    // getEnvValue() also reads the .env.local discovered via SGPC_USER_DATA_DIR /
    // SGPC_APP_ROOT, which is how the packaged desktop app (whose process.cwd() is
    // the .next/standalone build output) resolves its service account.
    const projectId =
      getEnvValue('FIREBASE_PROJECT_ID') ||
      getEnvValue('NEXT_PUBLIC_FIREBASE_PROJECT_ID') ||
      'studio-2642813347-1f8c4';
    let clientEmail = getEnvValue('FIREBASE_CLIENT_EMAIL');
    let privateKey = formatPrivateKey(getEnvValue('FIREBASE_PRIVATE_KEY'));

    if (!clientEmail || !privateKey) {
      try {
        const fs = require('fs');
        const path = require('path');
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
    } else {
      // Fallback to application default credentials (ADC) or environment-managed credential
      app = initializeApp({
        projectId,
        storageBucket:
          getEnvValue('FIREBASE_STORAGE_BUCKET') ||
          getEnvValue('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'),
      });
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

