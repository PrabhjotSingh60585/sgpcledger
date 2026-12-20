import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';

export const dynamic = 'force-dynamic';

function getSafeAdminDb() {
  try {
    return getAdminDb();
  } catch (err: unknown) {
    console.warn('[Biometric API Key] Admin DB init notice:', (err instanceof Error ? err.message : String(err)));
    return null;
  }
}

async function getWebhookStatus(adminDb: any, branchId: string) {
  try {
    const snap = await adminDb.collection('system_settings').doc(`biometric_webhook_status_${branchId}`).get();
    return snap.exists ? snap.data() : null;
  } catch {
    return null;
  }
}

// GET: Retrieve the active API key for a branch
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;
    const { branchId } = authorization;

    // 1. Try querying Firestore Admin collection 'api_keys'
    const adminDb = getSafeAdminDb();
    if (!adminDb) {
      return NextResponse.json({ success: false, error: 'Biometric key storage is unavailable.' }, { status: 503 });
    }
    let keyCollectionReadFailed = false;
    {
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
            const status = data.status || 'active';
            const rawKey = data.key ? String(data.key) : '';
            return {
              id: doc.id,
              keyPreview: rawKey ? `${rawKey.slice(0, 4)}••••` : '',
              ...(status === 'active' && rawKey ? { key: rawKey } : {}),
              name: data.name || 'Biometric Default Key',
              branchId: data.branchId || branchId,
              status,
              createdAt: data.createdAt || new Date().toISOString(),
              createdBy: data.createdBy || '',
              lastUsedAt: data.lastUsedAt || null,
            };
          });

          keys.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
          const activeKey = keys.find((k) => k.status === 'active') || keys[0];
          const webhookStatus = await getWebhookStatus(adminDb, branchId);

          return NextResponse.json({
            success: true,
            key: activeKey,
            keys,
            webhookStatus,
          });
        }
      } catch (dbErr: unknown) {
        console.warn('[Biometric API Key] Firestore query notice:', (dbErr instanceof Error ? dbErr.message : String(dbErr)));
        keyCollectionReadFailed = true;
      }

      // Check system_settings for branch or global biometric config
      try {
        const bSnap = await adminDb.collection('system_settings').doc(`biometric_config_${branchId}`).get();
        if (bSnap.exists && bSnap.data()?.apiKey) {
          const rawKey = String(bSnap.data()?.apiKey);
          const webhookStatus = await getWebhookStatus(adminDb, branchId);
          const configKey = {
              id: `config_${branchId}`,
              key: rawKey,
              keyPreview: `${rawKey.slice(0, 4)}••••`,
              name: 'Biometric Default Key',
              branchId,
              status: 'active',
              createdAt: bSnap.data()?.updatedAt || new Date().toISOString(),
            };
          return NextResponse.json({
            success: true,
            key: configKey,
            keys: [configKey],
            webhookStatus,
          });
        }
      } catch (configErr: unknown) {
        console.error('[Biometric API Key] Config lookup failed:', (configErr instanceof Error ? configErr.message : String(configErr)));
        return NextResponse.json({ success: false, error: 'Could not load biometric key status.' }, { status: 503 });
      }
    }

    if (keyCollectionReadFailed) {
      return NextResponse.json({ success: false, error: 'Could not load biometric key status.' }, { status: 503 });
    }
    const webhookStatus = await getWebhookStatus(adminDb, branchId);
    return NextResponse.json({ success: true, key: null, keys: [], webhookStatus });
  } catch (error: unknown) {
    console.error('[Biometric API Key GET Error]:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Internal server error' }, { status: 500 });
  }
}

// POST: Generate or rotate a new active API key for a branch
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const authorization = await authorizeBiometricSetupRequest(req, body.branchId);
    if (!authorization.authorized) return authorization.response;
    const { branchId } = authorization;
    const createdBy = authorization.context.uid;
    const name = body.name || 'Biometric Default Key';

    // Generate secure 32-character hex key
    const newKey = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date().toISOString();
    let createdDocId = `key_${Date.now()}`;

    // 1. Persist to Firestore Admin if available
    const adminDb = getSafeAdminDb();
    if (!adminDb) {
      return NextResponse.json({ success: false, error: 'Biometric key storage is unavailable.' }, { status: 503 });
    }

    const activeSnap = await adminDb
      .collection('api_keys')
      .where('branchId', '==', branchId)
      .where('status', '==', 'active')
      .get();

    const batch = adminDb.batch();
    activeSnap.docs.forEach((doc) => {
      batch.update(doc.ref, { status: 'revoked', revokedAt: nowIso });
    });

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
    batch.set(
      adminDb.collection('system_settings').doc(`biometric_config_${branchId}`),
      { apiKey: newKey, branchId, updatedAt: nowIso },
      { merge: true }
    );
    await batch.commit();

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
  } catch (error: unknown) {
    console.error('[Biometric API Key POST Error]:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to generate key' }, { status: 500 });
  }
}
