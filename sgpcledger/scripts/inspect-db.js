const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

function formatPrivateKey(key) {
  if (!key) return undefined;
  let clean = key.trim();
  if ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith("'") && clean.endsWith("'"))) {
    clean = clean.slice(1, -1);
  }
  return clean.replace(/\\n/g, '\n');
}

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = formatPrivateKey(process.env.FIREBASE_PRIVATE_KEY);

if (!getApps().length) {
  if (clientEmail && privateKey) {
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId
    });
  } else {
    initializeApp({ projectId });
  }
}

const db = getFirestore();

async function inspect() {
  console.log('--- Inspecting Firestore ---');
  const collections = await db.listCollections();
  console.log('Total collections:', collections.length);
  for (const c of collections) {
    const countSnap = await c.count().get();
    console.log(`- ${c.id}: ${countSnap.data().count} total docs`);
    if (c.id === 'attendance_logs' || c.id === 'api_keys' || c.id === 'employees' || c.id === 'branches') {
      const snap = await c.limit(5).get();
      snap.forEach(d => {
        console.log(`    [${d.id}]:`, JSON.stringify(d.data()));
      });
    }
  }
}

inspect().catch(err => console.error('Inspect error:', err));
