/**
 * Standalone Script: Clean up orphaned Firebase Authentication users
 * 
 * Usage:
 *   node scripts/cleanup-orphaned-users.js
 * 
 * To run in dry-run mode (only inspect, do not delete):
 *   node scripts/cleanup-orphaned-users.js --dry-run
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from .env.local and .env
const envLocalPath = path.resolve(__dirname, '../.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const isDryRun = process.argv.includes('--dry-run');
const SUPER_ADMIN_UID = '8zH7VYp5CzOTFTowKJiwcPf9f023';

function initAdmin() {
  if (getApps().length > 0) {
    return { auth: getAuth(), db: getFirestore() };
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (privateKey) {
    privateKey = privateKey.replace(/\\n/g, '\n');
  }

  // Check if a service account json file exists in the project root
  const serviceAccountJson = path.resolve(__dirname, '../service-account.json');
  let app;

  if (fs.existsSync(serviceAccountJson)) {
    console.log(`[INFO]: Using service account from ${serviceAccountJson}`);
    const serviceAccount = require(serviceAccountJson);
    app = initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id || projectId,
    });
  } else if (clientEmail && privateKey) {
    console.log('[INFO]: Using service account from environment variables');
    app = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
  } else {
    console.log('[INFO]: Attempting to use default credentials for project:', projectId);
    app = initializeApp({
      projectId,
    });
  }

  return {
    auth: getAuth(app),
    db: getFirestore(app),
  };
}

async function main() {
  console.log('====================================================');
  console.log('  SGPC LEDGER - FIREBASE AUTH ORPHAN CLEANUP SCRIPT  ');
  console.log('====================================================\n');

  if (isDryRun) {
    console.log('>>> RUNNING IN DRY-RUN MODE: No users will be deleted <<<\n');
  }

  let auth, db;
  try {
    const initialized = initAdmin();
    auth = initialized.auth;
    db = initialized.db;
  } catch (err) {
    console.error('[ERROR]: Failed to initialize Firebase Admin SDK.');
    console.error(err.message);
    console.log('\nPlease make sure you have configured either:');
    console.log('  1. .env.local with FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY');
    console.log('  2. OR placed service-account.json in the project root directory.');
    process.exit(1);
  }

  console.log('[1/3] Fetching users from Firestore...');
  const existingFirestoreUids = new Set();
  const existingFirestoreEmails = new Set();

  try {
    const firestoreSnap = await db.collection('users').get();
    firestoreSnap.forEach(doc => {
      existingFirestoreUids.add(doc.id);
      const data = doc.data();
      if (data?.uid) existingFirestoreUids.add(data.uid);
      if (data?.email) existingFirestoreEmails.add(data.email.toLowerCase().trim());
    });
    console.log(`Found ${existingFirestoreUids.size} user reference(s) in Firestore.\n`);
  } catch (err) {
    console.error('[ERROR]: Failed to read Firestore users collection:', err.message);
    process.exit(1);
  }

  console.log('[2/3] Fetching users from Firebase Authentication...');
  const authUsers = [];
  let nextPageToken = undefined;

  try {
    do {
      const listResult = await auth.listUsers(1000, nextPageToken);
      listResult.users.forEach(u => {
        authUsers.push({
          uid: u.uid,
          email: u.email || 'no-email',
          displayName: u.displayName || 'No Name',
          disabled: u.disabled,
          createdAt: u.metadata.creationTime,
        });
      });
      nextPageToken = listResult.pageToken;
    } while (nextPageToken);
    console.log(`Found ${authUsers.length} user(s) in Firebase Authentication.\n`);
  } catch (err) {
    console.error('[ERROR]: Failed to list Firebase Auth users:', err.message);
    process.exit(1);
  }

  console.log('[3/3] Identifying orphaned users (deleted from app, remaining in Auth)...');
  const orphanedUsers = authUsers.filter(u => {
    // Preserve super admin
    if (u.uid === SUPER_ADMIN_UID) return false;
    // Check if UID is present in Firestore
    if (existingFirestoreUids.has(u.uid)) return false;
    // Also check if email matches any active user
    if (u.email && existingFirestoreEmails.has(u.email.toLowerCase().trim())) return false;
    return true;
  });

  if (orphanedUsers.length === 0) {
    console.log('🎉 No orphaned users found! Firebase Auth is completely in sync with the app.');
    return;
  }

  console.log(`\nFound ${orphanedUsers.length} orphaned user(s):`);
  console.table(orphanedUsers.map(u => ({
    UID: u.uid,
    Email: u.email,
    DisplayName: u.displayName,
    Created: u.createdAt,
  })));

  if (isDryRun) {
    console.log('\n[DRY RUN FINISHED]: Run without --dry-run to permanently delete these users.');
    return;
  }

  console.log(`\nDeleting ${orphanedUsers.length} orphaned user(s) from Firebase Authentication...`);
  const uidsToDelete = orphanedUsers.map(u => u.uid);

  try {
    // Delete in chunks of 1000 (deleteUsers limit)
    let deletedCount = 0;
    for (let i = 0; i < uidsToDelete.length; i += 1000) {
      const chunk = uidsToDelete.slice(i, i + 1000);
      const res = await auth.deleteUsers(chunk);
      deletedCount += res.successCount;
      if (res.failureCount > 0) {
        console.warn(`[WARNING]: ${res.failureCount} failed to delete in chunk.`);
        res.errors.forEach(e => console.error(e.error.toJSON()));
      }
    }

    console.log(`\n✅ Successfully deleted ${deletedCount} orphaned user(s) from Firebase Authentication backend!`);
  } catch (err) {
    console.error('[ERROR]: Failed to delete users:', err.message);
  }
}

main().catch(console.error);
