import { NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

function getBiometricConfigPath(): string {
  if (process.env.SGPC_USER_DATA_DIR) {
    const userPath = path.join(process.env.SGPC_USER_DATA_DIR, 'biometric.config.json');
    if (fs.existsSync(userPath)) return userPath;
  }
  const cwdPath = path.join(process.cwd(), 'biometric.config.json');
  if (fs.existsSync(cwdPath)) return cwdPath;
  if (process.env.APPDATA) {
    const appDataPath = path.join(process.env.APPDATA, 'SGPC Ledger', 'biometric.config.json');
    if (fs.existsSync(appDataPath)) return appDataPath;
  }
  return cwdPath;
}

function getSafeAdminDb() {
  try {
    return getAdminDb();
  } catch (err: any) {
    console.warn('[Biometric API Key] Admin DB init notice:', err?.message);
    return null;
  }
}

// GET: Retrieve the active API key for a branch
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId') || '';

    if (!branchId) {
      return NextResponse.json({ success: false, error: 'branchId is required' }, { status: 400 });
    }

    // 1. Try querying Firestore Admin collection 'api_keys'
    const adminDb = getSafeAdminDb();
    if (adminDb) {
      try {
        let snapshot;
        try {
          snapshot = await adminDb
            .collection('api_keys')
            .where('branchId', '==', branchId)
            .orderBy('createdAt', 'desc')
            .get();
        } catch (_) {
          snapshot = await adminDb
            .collection('api_keys')
            .where('branchId', '==', branchId)
            .get();
        }

        if (!snapshot.empty) {
          const keys = snapshot.docs.map((doc) => {
            const data = doc.data();
            const rawKey = data.key || '';
            return {
              id: doc.id,
              key: rawKey,
              rawKey,
              name: data.name || 'Biometric Default Key',
              branchId: data.branchId || branchId,
              status: data.status || 'active',
              createdAt: data.createdAt || new Date().toISOString(),
              createdBy: data.createdBy || '',
              lastUsedAt: data.lastUsedAt || null,
            };
          });

          // Sort descending by createdAt
          keys.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          const activeKey = keys.find((k) => k.status === 'active') || keys[0];

          return NextResponse.json({
            success: true,
            key: activeKey,
            keys,
          });
        }
      } catch (dbErr: any) {
        console.warn('[Biometric API Key] Firestore query notice:', dbErr?.message);
      }

      // Check system_settings for branch or global biometric config
      try {
        const bSnap = await adminDb.collection('system_settings').doc(`biometric_config_${branchId}`).get();
        if (bSnap.exists && bSnap.data()?.apiKey) {
          const rawKey = bSnap.data()?.apiKey;
          return NextResponse.json({
            success: true,
            key: {
              id: `config_${branchId}`,
              key: rawKey,
              name: 'Biometric Default Key',
              branchId,
              status: 'active',
              createdAt: bSnap.data()?.updatedAt || new Date().toISOString(),
            },
          });
        }
      } catch (_) {}
    }

    // 2. Fallback to local disk config if available
    try {
      const configPath = getBiometricConfigPath();
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (data && data.apiKey) {
          return NextResponse.json({
            success: true,
            key: {
              id: 'local_disk_key',
              key: data.apiKey,
              name: 'Biometric Default Key',
              branchId,
              status: 'active',
              createdAt: new Date().toISOString(),
            },
          });
        }
      }
    } catch (_) {}

    return NextResponse.json({ success: true, key: null, keys: [] });
  } catch (error: any) {
    console.error('[Biometric API Key GET Error]:', error);
    return NextResponse.json({ success: false, key: null, keys: [], error: error?.message || 'Internal server error' }, { status: 200 });
  }
}

// POST: Generate or rotate a new active API key for a branch
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const branchId = body.branchId || '';
    const createdBy = body.createdBy || 'branch_user';
    const name = body.name || 'Biometric Default Key';

    if (!branchId) {
      return NextResponse.json({ success: false, error: 'branchId is required' }, { status: 400 });
    }

    // Generate secure 32-character hex key
    const newKey = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date().toISOString();
    let createdDocId = `key_${Date.now()}`;

    // 1. Persist to Firestore Admin if available
    const adminDb = getSafeAdminDb();
    if (adminDb) {
      try {
        // Revoke existing active keys for this branch
        const activeSnap = await adminDb
          .collection('api_keys')
          .where('branchId', '==', branchId)
          .where('status', '==', 'active')
          .get();

        const batch = adminDb.batch();
        activeSnap.docs.forEach((doc) => {
          batch.update(doc.ref, { status: 'revoked', revokedAt: nowIso });
        });

        // Create new active key document
        const newDocRef = adminDb.collection('api_keys').doc();
        createdDocId = newDocRef.id;
        batch.set(newDocRef, {
          id: newDocRef.id,
          key: newKey,
          branchId,
          name,
          status: 'active',
          createdAt: nowIso,
          createdBy,
          lastUsedAt: null,
        });

        // Also sync to branch-specific system_settings
        const branchConfigRef = adminDb.collection('system_settings').doc(`biometric_config_${branchId}`);
        batch.set(branchConfigRef, { apiKey: newKey, branchId, updatedAt: nowIso }, { merge: true });

        await batch.commit();
      } catch (dbErr: any) {
        console.warn('[Biometric API Key] Firestore write notice:', dbErr?.message);
      }
    }

    // 2. Persist to local disk config if writable
    try {
      const configPath = getBiometricConfigPath();
      let diskConfig: any = {};
      if (fs.existsSync(configPath)) {
        try {
          diskConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        } catch (_) {}
      }
      diskConfig.apiKey = newKey;
      diskConfig.branchId = branchId;
      diskConfig.updatedAt = nowIso;
      fs.writeFileSync(configPath, JSON.stringify(diskConfig, null, 2), 'utf-8');
    } catch (_) {}

    return NextResponse.json({
      success: true,
      key: newKey,
      apiKey: {
        id: createdDocId,
        key: newKey,
        branchId,
        name,
        status: 'active',
        createdAt: nowIso,
        createdBy,
      },
    });
  } catch (error: any) {
    console.error('[Biometric API Key POST Error]:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to generate key' }, { status: 200 });
  }
}
