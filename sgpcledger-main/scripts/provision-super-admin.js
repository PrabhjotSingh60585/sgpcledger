const fs = require('fs');
const path = require('path');
const readline = require('readline');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env.local') });

const SUPER_ADMIN_UID = '8zH7VYp5CzOTFTowKJiwcPf9f023';

function promptSecret(question) {
  return new Promise((resolve) => {
    const input = process.stdin;
    const output = process.stdout;
    output.write(question);
    input.setRawMode?.(true);
    input.resume();
    let value = '';
    const onData = (chunk) => {
      const char = chunk.toString();
      if (char === '\r' || char === '\n') {
        input.setRawMode?.(false);
        input.pause();
        input.removeListener('data', onData);
        output.write('\n');
        resolve(value);
      } else if (char === '\u0003') {
        process.exit(130);
      } else if (char === '\u0008' || char === '\u007f') {
        value = value.slice(0, -1);
      } else {
        value += char;
      }
    };
    input.on('data', onData);
  });
}

async function main() {
  const email = (process.env.SUPER_ADMIN_EMAIL || 'babaajapalsingh@gmail.com').trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || await promptSecret('Super Admin password (hidden): ');
  if (!password || password.length < 8) throw new Error('Password must be at least 8 characters.');

  const { initializeApp, cert, getApps } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  const { getFirestore } = require('firebase-admin/firestore');

  if (getApps().length === 0) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
    const serviceAccountPath = path.resolve(__dirname, '../service-account.json');
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    const options = { projectId };
    if (fs.existsSync(serviceAccountPath)) options.credential = cert(require(serviceAccountPath));
    else if (process.env.FIREBASE_CLIENT_EMAIL && privateKey) {
      options.credential = cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey });
    }
    initializeApp(options);
  }

  const auth = getAuth();
  const db = getFirestore();
  let user;
  try {
    user = await auth.getUserByEmail(email);
    user = await auth.updateUser(user.uid, { password, displayName: 'SGPC Super Admin', disabled: false, emailVerified: true });
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
    user = await auth.createUser({ email, password, displayName: 'SGPC Super Admin', emailVerified: true });
  }

  const now = new Date().toISOString();
  await db.collection('users').doc(user.uid).set({
    uid: user.uid,
    email,
    displayName: 'SGPC Super Admin',
    role: 'superadmin',
    status: 'active',
    governedBranchIds: [],
    mustChangePassword: false,
    isTemporaryPassword: false,
    updatedAt: now,
  }, { merge: true });

  console.log(`Super Admin provisioned: ${email}`);
  console.log(`UID: ${user.uid}`);
  if (user.uid !== SUPER_ADMIN_UID) {
    console.log('The formal superadmin role is active; no hard-coded UID update is required.');
  }
}

main().catch((error) => {
  console.error('[Super Admin provisioning failed]', error.message);
  process.exitCode = 1;
});