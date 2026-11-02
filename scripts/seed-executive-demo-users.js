#!/usr/bin/env node
/**
 * Provisions official demo accounts for SGPC Ledger:
 * 1. Principal Demo:
 *    - Email: tkaurmahajan@gmail.com
 *    - Password: Tejinder@12345
 *    - Role: principal
 * 2. Secretary Education Demo:
 *    - Email: secretary.education@sgpcledger.org (alias: secretary@sgpc.org)
 *    - Password: Music@65117
 *    - Role: executive / secretary_education
 * 3. Assistant Director Demo:
 *    - Email: assistant.director@sgpc.org (alias: assistant.director@sgpcledger.org)
 *    - Password: Music@65117
 *    - Role: assistant_director
 * 4. Head Office Demo:
 *    - Email: headoffice@sgpc.org (alias: headoffice@sgpcledger.org)
 *    - Password: Music@65117
 *    - Role: head_office
 */

const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

for (const file of ['.env.local', '.env']) {
  const full = path.resolve(process.cwd(), file);
  if (fs.existsSync(full)) dotenv.config({ path: full, override: false });
}

const DEMO_ACCOUNTS = [
  {
    email: 'tkaurmahajan@gmail.com',
    password: 'Tejinder@12345',
    role: 'principal',
    displayName: 'Tejinder Kaur (Principal)',
    branchId: 'baba_ajapal_singh',
    branchCode: 'BAS-NABHA',
    branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
  },
  {
    email: 'secretary.education@sgpcledger.org',
    password: 'Music@65117',
    role: 'executive',
    executiveRole: 'secretary_education',
    displayName: 'Secretary Education (SGPC Directorate)',
    branchId: 'sgpc_central_directorate',
    branchCode: 'SGPC-DIR',
    branchName: 'SGPC Directorate of Education, Amritsar',
  },
  {
    email: 'secretary@sgpc.org',
    password: 'Music@65117',
    role: 'executive',
    executiveRole: 'secretary_education',
    displayName: 'Secretary Education (SGPC Directorate)',
    branchId: 'sgpc_central_directorate',
    branchCode: 'SGPC-DIR',
    branchName: 'SGPC Directorate of Education, Amritsar',
  },
  {
    email: 'assistant.director@sgpc.org',
    password: 'Music@65117',
    role: 'assistant_director',
    displayName: 'Assistant Director (Education)',
    branchId: 'sgpc_central_directorate',
    branchCode: 'SGPC-DIR',
    branchName: 'SGPC Directorate of Education, Amritsar',
  },
  {
    email: 'assistant.director@sgpcledger.org',
    password: 'Music@65117',
    role: 'assistant_director',
    displayName: 'Assistant Director (Education)',
    branchId: 'sgpc_central_directorate',
    branchCode: 'SGPC-DIR',
    branchName: 'SGPC Directorate of Education, Amritsar',
  },
  {
    email: 'headoffice@sgpc.org',
    password: 'Music@65117',
    role: 'head_office',
    displayName: 'Head Office Secretariat',
    branchId: 'sgpc_head_office',
    branchCode: 'SGPC-HO',
    branchName: 'SGPC Head Office Secretariat, Sri Amritsar',
  },
  {
    email: 'headoffice@sgpcledger.org',
    password: 'Music@65117',
    role: 'head_office',
    displayName: 'Head Office Secretariat',
    branchId: 'sgpc_head_office',
    branchCode: 'SGPC-HO',
    branchName: 'SGPC Head Office Secretariat, Sri Amritsar',
  },
];

async function main() {
  const apply = process.argv.includes('--apply');
  console.log(`[Seed Demo Users] Mode: ${apply ? 'APPLY' : 'DRY-RUN (pass --apply to execute)'}`);

  const keyPath = path.resolve(process.cwd(), 'service-account.json');
  const hasServiceAccount = fs.existsSync(keyPath) || (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY);

  if (!hasServiceAccount) {
    console.log('[Seed Demo Users] No Firebase Admin service account detected. Official demo accounts are pre-seeded in offline auth and will authenticate in the browser via offline cache fallback.');
    for (const acc of DEMO_ACCOUNTS) {
      console.log(`  ✓ ${acc.role.padEnd(18)} : ${acc.email} / ${acc.password} [Cached Offline Available]`);
    }
    return;
  }

  const { initializeApp, cert, getApps } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  const { getFirestore } = require('firebase-admin/firestore');

  let app;
  if (getApps().length) app = getApps()[0];
  else {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
    let credential;
    if (fs.existsSync(keyPath)) credential = cert(require(keyPath));
    else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      credential = cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') });
    }
    app = initializeApp({ credential, projectId });
  }

  const auth = getAuth(app);
  const db = getFirestore(app);

  for (const acc of DEMO_ACCOUNTS) {
    let user;
    try {
      user = await auth.getUserByEmail(acc.email);
      console.log(`  Existing Firebase Auth user found: ${acc.email} (${user.uid})`);
      if (apply) {
        await auth.updateUser(user.uid, {
          password: acc.password,
          displayName: acc.displayName,
          emailVerified: true,
          disabled: false,
        });
      }
    } catch (e) {
      if (e.code === 'auth/user-not-found') {
        console.log(`  Creating new Firebase Auth user: ${acc.email}`);
        if (apply) {
          user = await auth.createUser({
            email: acc.email,
            password: acc.password,
            displayName: acc.displayName,
            emailVerified: true,
            disabled: false,
          });
        }
      } else {
        console.warn(`  Auth check error for ${acc.email}:`, e.message);
      }
    }

    if (apply && user) {
      const now = new Date().toISOString();
      const userDoc = {
        uid: user.uid,
        id: user.uid,
        email: acc.email,
        name: acc.displayName,
        displayName: acc.displayName,
        role: acc.role,
        ...(acc.executiveRole ? { executiveRole: acc.executiveRole } : {}),
        status: 'active',
        branchId: acc.branchId,
        branchCode: acc.branchCode,
        branchName: acc.branchName,
        schoolName: acc.branchName,
        institution: acc.branchName,
        demoAccount: true,
        twoFactorEnabled: false,
        updatedAt: now,
        createdAt: now,
      };
      await db.collection('users').doc(user.uid).set(userDoc, { merge: true });
      console.log(`  ✓ Synced Firestore /users/${user.uid} with role: ${acc.role}`);
    }
  }

  console.log('[Seed Demo Users] Done!');
}

main().catch(err => {
  console.error('[Seed Demo Users] Fatal error:', err);
  process.exit(1);
});
