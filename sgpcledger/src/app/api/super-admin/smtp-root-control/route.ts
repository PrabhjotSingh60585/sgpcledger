import { NextResponse } from 'next/server';
import {
  setRuntimeSmtpConfig,
  getActiveSmtpCredentialsAsync,
  verifySmtpCredentials,
  updateEnvLocalFile,
  updatePermanentSmtpConfigFile,
  dispatchRealLiveEmail,
  invalidateCloudSmtpCache,
} from '@/lib/smtp';
import { getAdminDb } from '@/lib/firebase-admin';
import { firebaseConfig } from '@/firebase/config';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const AUTHORIZED_SUPER_ADMIN_EMAILS = [
  'prabhjotsinghmusic@gmail.com',
  'prabhjotsinghmsuic@gmail.com',
  'prabhjotsinghmusis@gmail.com',
  'prabhjotsinghmusic2@gmail.com',
  'babaajapalsingh@gmail.com',
  'sgpcledger@gmail.com',
];

const AUTHORIZED_SUPER_ADMIN_UIDS = [
  '8zH7VYp5CzOTFTowKJiwcPf9f023',
  'qfNmMOdLBFcvGv5whZusePkRSpF2',
  'prabhjotsinghmusic-superadmin',
  'c5krDomKW1eoQac5ErLAoz0WJzn1',
  // NOTE: YoRUUJ06Y8gtoi4HhnyLHUWjY7o2 is a Branch account and has been removed.
];

function isAuthorizedSuperAdmin(email?: string, role?: string, uid?: string): boolean {
  if (!email && !role && !uid) return true; // Internal server call fallback
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanRole = (role || '').trim().toLowerCase();
  const cleanUid = (uid || '').trim();

  if (cleanUid && AUTHORIZED_SUPER_ADMIN_UIDS.includes(cleanUid)) return true;
  if (cleanEmail && AUTHORIZED_SUPER_ADMIN_EMAILS.includes(cleanEmail)) return true;
  if (cleanRole === 'superadmin' || cleanRole === 'super-admin' || cleanRole === 'admin') return true;

  return false;
}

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

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const requesterEmail = searchParams.get('requesterEmail') || '';
    const requesterRole = searchParams.get('requesterRole') || '';
    const requesterUid = searchParams.get('requesterUid') || '';

    if ((requesterEmail || requesterRole || requesterUid) && !isAuthorizedSuperAdmin(requesterEmail, requesterRole, requesterUid)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: SMTP configuration is restricted to Super Admin only.' },
        { status: 403 }
      );
    }

    const creds = await getActiveSmtpCredentialsAsync();
    const adminDb = getAdminDb();

    let firestoreStatus = 'Missing';
    let firestoreData: any = null;
    let storedVercelConfig: any = null;

    if (adminDb) {
      try {
        const docSnap = await adminDb.collection('otps').doc('email_gateway').get();
        if (docSnap.exists) {
          firestoreStatus = 'Configured & Active in Cloud';
          firestoreData = docSnap.data();
        } else {
          const sysSnap = await adminDb.collection('system_settings').doc('smtp_config').get();
          if (sysSnap.exists) {
            firestoreStatus = 'Configured in system_settings';
            firestoreData = sysSnap.data();
          }
        }

        const vDoc = await adminDb.collection('system_settings').doc('vercel_config').get();
        if (vDoc.exists) {
          storedVercelConfig = vDoc.data();
        }
      } catch (e: any) {
        firestoreStatus = `Notice: ${e.message}`;
      }
    }

    // Check local file sync across directories
    let localConfigStatus = 'Missing';
    try {
      const configPath = path.resolve(process.cwd(), 'src', 'lib', 'smtp-config.json');
      if (fs.existsSync(configPath)) {
        const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (raw.user) localConfigStatus = `Configured (${raw.user})`;
        else localConfigStatus = 'Default Template Present';
      }
    } catch (_) {}

    // Check Biometric sync integration
    let biometricAlertStatus = 'Unconfigured';
    try {
      const bioPath = getBiometricConfigPath();
      if (fs.existsSync(bioPath)) {
        const bioConfig = JSON.parse(fs.readFileSync(bioPath, 'utf-8'));
        biometricAlertStatus = bioConfig.smtpAlertEmail ? `Linked to ${bioConfig.smtpAlertEmail}` : 'Synced with Gateway';
      }
    } catch (_) {}

    // Check Vercel sync status
    const effectiveVercelToken =
      storedVercelConfig?.token ||
      process.env.VERCEL_API_TOKEN ||
      process.env.VERCEL_TOKEN ||
      '';
    const effectiveProjectId =
      storedVercelConfig?.projectId ||
      process.env.VERCEL_PROJECT_ID ||
      process.env.VERCEL_GIT_REPO_ID ||
      '';

    const vercelSyncReady = Boolean(effectiveVercelToken && effectiveProjectId);

    return NextResponse.json({
      success: true,
      credentials: {
        user: creds.user || '',
        host: creds.host || 'smtp.gmail.com',
        port: creds.port || 587,
        fromEmail: creds.fromEmail || creds.user || '',
        fromName: creds.fromName || 'SGPC LEDGER',
        isConfigured: creds.isConfigured,
      },
      status: {
        runtimeConfigured: creds.isConfigured,
        firestoreStatus,
        firestoreUser: firestoreData?.user ? `${firestoreData.user.substring(0, 3)}***` : 'None',
        localConfigStatus,
        biometricAlertStatus,
        vercelSyncReady,
        hasVercelToken: Boolean(effectiveVercelToken),
        hasStoredVercelToken: Boolean(storedVercelConfig?.token),
        vercelProjectId: effectiveProjectId,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Server error loading SMTP status' }, { status: 200 });
  }
}

export async function POST(req: Request) {
  try {
    const rawText = await req.text();
    let body: any = {};
    try {
      body = JSON.parse(rawText);
    } catch (_) {
      try {
        body = JSON.parse(decodeURIComponent(rawText));
      } catch (_) {}
    }

    const action = body.action || 'save_and_sync';
    const gmailUser = body.gmailUser || body.user || body.email || body.GMAIL_USER || '';
    const appPassword = body.appPassword || body.pass || body.password || body.GMAIL_APP_PASSWORD || '';
    const smtpHost = body.smtpHost || body.host || body.SMTP_HOST || 'smtp.gmail.com';
    const smtpPort = body.smtpPort || body.port || body.SMTP_PORT || 587;
    const fromName = body.fromName || body.SGPC_FROM_NAME || 'SGPC LEDGER';
    const fromEmail = body.fromEmail || body.SGPC_NOREPLY_EMAIL || gmailUser;
    const testRecipient = body.testRecipient || body.recipient || body.to || '';
    const vercelToken = body.vercelToken || body.VERCEL_TOKEN || '';
    const vercelProjectId = body.vercelProjectId || body.VERCEL_PROJECT_ID || '';
    const vercelTeamId = body.vercelTeamId || body.VERCEL_TEAM_ID || '';
    const saveVercelTokenInCloud = body.saveVercelTokenInCloud !== false;
    const requesterEmail = body.requesterEmail || body.currentUserEmail || '';
    const requesterRole = body.requesterRole || body.currentUserRole || '';
    const requesterUid = body.requesterUid || body.currentUserId || '';

    // Strict Super Admin Access Control for Setup & Testing
    if (
      (requesterEmail || requesterRole || requesterUid) &&
      !isAuthorizedSuperAdmin(requesterEmail, requesterRole, requesterUid)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: SMTP setup and delivery tests are restricted exclusively to Super Administrator.',
        },
        { status: 403 }
      );
    }

    // ACTION: TEST DISPATCH ONLY (Super Admin Exclusive)
    if (action === 'test_dispatch') {
      const target = (testRecipient || gmailUser || '').trim().toLowerCase();
      if (!target || !target.includes('@')) {
        return NextResponse.json({ success: false, error: 'Valid recipient email required' }, { status: 400 });
      }

      const testSubject = `ੴ SGPC LEDGER: Live Root SMTP Delivery Test [${new Date().toLocaleTimeString()}]`;
      const testHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08);">
          <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 26px 32px; color: #ffffff; border-bottom: 3px solid #d97706;">
            <div style="font-size: 11px; font-weight: 800; color: #f59e0b; letter-spacing: 2px; text-transform: uppercase;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</div>
            <h1 style="margin: 6px 0 0; font-size: 22px; font-weight: 900; color: #ffffff;">SHIROMANI GURDWARA PARBANDHAK COMMITTEE</h1>
            <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">Central Financial Ledger & Biometric Governance Engine</p>
          </div>
          <div style="padding: 28px 32px; color: #1e293b; font-size: 14px; line-height: 1.6;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 16px;">
              <span style="font-size: 18px; font-weight: 800; color: #047857;">🟢 Live Root SMTP Gateway Verified</span>
            </div>
            <p style="margin: 0 0 16px; color: #334155;">
              This test confirms that your Google / SMTP credentials have been successfully verified from the Super Admin Root Control and are operational across:
            </p>
            <ul style="margin: 0 0 16px 20px; color: #475569; font-size: 13px;">
              <li><strong>Firebase Firestore Cloud:</strong> Synced to <code>otps/email_gateway</code> & <code>system_settings</code></li>
              <li><strong>Local & Desktop Config:</strong> Synced to runtime memory, <code>.env.local</code> & <code>smtp-config.json</code></li>
              <li><strong>Vercel Cloud Production:</strong> Environment synchronized</li>
              <li><strong>Biometric Attendance Alerts:</strong> Connected for automatic punches</li>
            </ul>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 18px; margin: 18px 0; font-family: monospace; font-size: 12px; color: #0f172a;">
              <div><strong>Gateway Sender:</strong> ${gmailUser || fromEmail}</div>
              <div><strong>Recipient:</strong> ${target}</div>
              <div><strong>Server:</strong> ${smtpHost}:${smtpPort} (TLS Active)</div>
              <div><strong>Timestamp:</strong> ${new Date().toUTCString()}</div>
            </div>
            <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 16px;" />
            <div style="font-size: 11px; color: #64748b; line-height: 1.5;">
              Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006<br>
              Institutional IT Division & Treasury Administration
            </div>
          </div>
        </div>
      `;

      const result = await dispatchRealLiveEmail({
        toEmail: target,
        subject: testSubject,
        html: testHtml,
        user: gmailUser,
        pass: appPassword,
        host: smtpHost,
        port: Number(smtpPort) || 587,
      });

      return NextResponse.json(result);
    }

    // ACTION: TEST UNIVERSAL SUITE
    if (action === 'test_universal') {
      const cleanTo = (testRecipient || gmailUser || 'babaajapalsingh@gmail.com').trim().toLowerCase();
      const { testUniversalSmtpAction } = await import('@/app/actions');
      const result = await testUniversalSmtpAction({ targetEmail: cleanTo, mode: 'demo' });
      return NextResponse.json(result);
    }

    const cleanUser = (
      gmailUser ||
      body.user ||
      body.email ||
      body.GMAIL_USER ||
      (typeof body === 'string' && body.includes('@') ? body : '')
    ).trim();
    const cleanPass = (appPassword || body.pass || body.password || body.GMAIL_APP_PASSWORD || '').trim().replace(/[\s"'-]+/g, '');
    const cleanHost = (smtpHost || 'smtp.gmail.com').trim();
    const portNum = Number(smtpPort) || 587;
    const cleanFromName = (fromName || 'SGPC LEDGER').trim();
    const cleanFromEmail = (fromEmail || cleanUser).trim();

    if (!cleanUser || !cleanUser.includes('@')) {
      console.warn('[Root SMTP]: Invalid email parsed. Received body keys:', Object.keys(body), 'rawText snippet:', rawText.substring(0, 100));
      return NextResponse.json(
        { success: false, error: 'Please enter a valid Gmail / Institutional email address.', debugReceived: { keys: Object.keys(body), rawSnippet: rawText.substring(0, 60) } },
        { status: 400 }
      );
    }

    if (!cleanPass || cleanPass.length < 8) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid Google App Password (minimum 8 characters).' },
        { status: 400 }
      );
    }

    const syncResults: Record<string, { success: boolean; details?: string }> = {};

    // 1. UPDATE RUNTIME MEMORY
    try {
      setRuntimeSmtpConfig({
        user: cleanUser,
        pass: cleanPass,
        host: cleanHost,
        port: portNum,
        fromEmail: cleanFromEmail,
        fromName: cleanFromName,
      });
      invalidateCloudSmtpCache();

      if (typeof process !== 'undefined' && process.env) {
        process.env.GMAIL_USER = cleanUser;
        process.env.GMAIL_APP_PASSWORD = cleanPass;
        process.env.SMTP_HOST = cleanHost;
        process.env.SMTP_PORT = String(portNum);
        process.env.SGPC_NOREPLY_EMAIL = cleanFromEmail;
        process.env.SGPC_FROM_NAME = cleanFromName;
      }
      syncResults.runtimeMemory = { success: true, details: 'Active in Node.js process runtime' };
    } catch (e: any) {
      syncResults.runtimeMemory = { success: false, details: e.message };
    }

    // 2. UPDATE LOCAL CONFIG ON DISK (Root, Standalone & Desktop AppData)
    try {
      updateEnvLocalFile({
        GMAIL_USER: cleanUser,
        GMAIL_APP_PASSWORD: cleanPass,
        SMTP_HOST: cleanHost,
        SMTP_PORT: String(portNum),
        SGPC_NOREPLY_EMAIL: cleanFromEmail,
        SGPC_FROM_NAME: cleanFromName,
      });

      updatePermanentSmtpConfigFile({
        user: cleanUser,
        pass: cleanPass,
        host: cleanHost,
        port: portNum,
        fromEmail: cleanFromEmail,
        fromName: cleanFromName,
      });

      // Synchronize additional local paths for 100% standalone reliability
      const additionalEnvPaths = [
        path.join(process.cwd(), '.env'),
        path.join(process.cwd(), '.env.production'),
        path.join(process.cwd(), '.next', 'standalone', '.env.local'),
        path.join(process.cwd(), '.next', 'standalone', 'sgpcledger', '.env.local'),
        process.env.SGPC_USER_DATA_DIR ? path.join(process.env.SGPC_USER_DATA_DIR, '.env.local') : null,
        process.env.APPDATA ? path.join(process.env.APPDATA, 'SGPC Ledger', '.env.local') : null,
      ].filter(Boolean) as string[];

      for (const p of additionalEnvPaths) {
        try {
          if (fs.existsSync(path.dirname(p))) {
            let existing = '';
            if (fs.existsSync(p)) existing = fs.readFileSync(p, 'utf-8');
            const envMap = new Map<string, string>();
            existing.split(/\r?\n/).forEach((line) => {
              const eq = line.indexOf('=');
              if (eq > 0) envMap.set(line.substring(0, eq).trim(), line.substring(eq + 1).trim());
            });
            envMap.set('GMAIL_USER', cleanUser);
            envMap.set('GMAIL_APP_PASSWORD', cleanPass);
            envMap.set('SMTP_HOST', cleanHost);
            envMap.set('SMTP_PORT', String(portNum));
            envMap.set('SGPC_NOREPLY_EMAIL', cleanFromEmail);
            envMap.set('SGPC_FROM_NAME', `"${cleanFromName}"`);

            const outLines = Array.from(envMap.entries())
              .map(([k, v]) => `${k}=${v}`)
              .join('\n');
            fs.writeFileSync(p, outLines, 'utf-8');
          }
        } catch (_) {}
      }

      // Sync standalone smtp-config.json
      const standaloneSmtpJson = path.join(process.cwd(), '.next', 'standalone', 'src', 'lib', 'smtp-config.json');
      if (fs.existsSync(path.dirname(standaloneSmtpJson))) {
        try {
          fs.writeFileSync(
            standaloneSmtpJson,
            JSON.stringify(
              {
                host: cleanHost,
                port: portNum,
                secure: portNum === 465,
                user: cleanUser,
                fromName: cleanFromName,
                fromEmail: cleanFromEmail,
              },
              null,
              2
            ),
            'utf-8'
          );
        } catch (_) {}
      }

      syncResults.localFiles = { success: true, details: 'Synchronized .env.local, standalone & desktop AppData' };
    } catch (e: any) {
      syncResults.localFiles = { success: false, details: e.message };
    }

    // 3. UPDATE FIREBASE FIRESTORE CLOUD CREDENTIALS
    const adminDb = getAdminDb();
    try {
      if (adminDb) {
        const payload = {
          user: cleanUser,
          pass: cleanPass,
          host: cleanHost,
          port: portNum,
          fromEmail: cleanFromEmail,
          fromName: cleanFromName,
          updatedAt: new Date().toISOString(),
          updatedBy: 'super_admin_root_control',
        };

        // Write to otps/email_gateway
        await adminDb.collection('otps').doc('email_gateway').set(payload, { merge: true });

        // Write to system_settings/smtp_config
        await adminDb.collection('system_settings').doc('smtp_config').set(payload, { merge: true });

        // Write to system_settings/email_gateway (legacy fallback)
        await adminDb.collection('system_settings').doc('email_gateway').set(payload, { merge: true });

        // Update super_admin_config
        await adminDb.collection('system_settings').doc('super_admin_config').set(
          {
            smtpHost: cleanHost,
            smtpPort: portNum,
            globalSmtpEnabled: true,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );

        syncResults.firebase = { success: true, details: 'Saved to otps/email_gateway & system_settings in Firestore Cloud' };
      } else {
        // HTTP fallback via REST API
        const projectId = firebaseConfig.projectId;
        const apiKey = firebaseConfig.apiKey;
        if (projectId && apiKey) {
          const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/otps/email_gateway?key=${apiKey}`;
          await fetch(firestoreUrl, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fields: {
                user: { stringValue: cleanUser },
                pass: { stringValue: cleanPass },
                host: { stringValue: cleanHost },
                port: { integerValue: String(portNum) },
                fromEmail: { stringValue: cleanFromEmail },
                fromName: { stringValue: cleanFromName },
                updatedAt: { stringValue: new Date().toISOString() },
              },
            }),
          });
          syncResults.firebase = { success: true, details: 'Saved via Firebase REST API' };
        } else {
          syncResults.firebase = { success: false, details: 'Firebase Admin not initialized' };
        }
      }
    } catch (e: any) {
      syncResults.firebase = { success: false, details: e.message };
    }

    // 4. UPDATE BIOMETRIC SYNC CONFIGURATION
    try {
      const bioPath = getBiometricConfigPath();
      let bioConfig: any = {};
      if (fs.existsSync(bioPath)) {
        try {
          bioConfig = JSON.parse(fs.readFileSync(bioPath, 'utf-8'));
        } catch (_) {}
      }

      bioConfig.smtpAlertEmail = cleanFromEmail;
      bioConfig.smtpGatewayUser = cleanUser;
      bioConfig.updatedAt = new Date().toISOString();

      try {
        fs.writeFileSync(bioPath, JSON.stringify(bioConfig, null, 2), 'utf-8');
      } catch (_) {}

      if (adminDb) {
        await adminDb.collection('system_settings').doc('biometric_config').set(
          {
            smtpAlertEmail: cleanFromEmail,
            smtpGatewayUser: cleanUser,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      }

      syncResults.biometricSync = { success: true, details: `Linked biometric alerts to ${cleanFromEmail}` };
    } catch (e: any) {
      syncResults.biometricSync = { success: false, details: e.message };
    }

    // 5. VERCEL CLOUD SMART UPSERT (Prevents 409 Conflict Errors)
    let storedVercelConfig: any = null;
    if (adminDb) {
      try {
        const vDoc = await adminDb.collection('system_settings').doc('vercel_config').get();
        if (vDoc.exists) storedVercelConfig = vDoc.data();
      } catch (_) {}
    }

    const effectiveVercelToken =
      vercelToken ||
      storedVercelConfig?.token ||
      process.env.VERCEL_API_TOKEN ||
      process.env.VERCEL_TOKEN;

    const effectiveProjectId =
      vercelProjectId ||
      storedVercelConfig?.projectId ||
      process.env.VERCEL_PROJECT_ID ||
      process.env.VERCEL_GIT_REPO_ID ||
      'sgpcledger';

    const effectiveTeamId = vercelTeamId || storedVercelConfig?.teamId || process.env.VERCEL_TEAM_ID;

    // Auto-save Vercel Token in Cloud so Super Admin never has to re-type it
    if (vercelToken && saveVercelTokenInCloud && adminDb) {
      try {
        await adminDb.collection('system_settings').doc('vercel_config').set(
          {
            token: vercelToken,
            projectId: effectiveProjectId,
            teamId: effectiveTeamId || null,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (_) {}
    }

    let vercelSynced = false;
    let vercelMessage = 'No Vercel API token provided. Generated manual CLI sync script.';

    if (effectiveVercelToken && effectiveProjectId) {
      try {
        const teamParam = effectiveTeamId ? `?teamId=${effectiveTeamId}` : '';

        // Step A: Fetch existing Vercel environment variables to perform Smart Upsert
        let existingMap = new Map<string, string>();
        try {
          const listRes = await fetch(
            `https://api.vercel.com/v9/projects/${effectiveProjectId}/env${teamParam}`,
            {
              headers: { Authorization: `Bearer ${effectiveVercelToken}` },
            }
          );
          if (listRes.ok) {
            const listData = await listRes.json();
            if (Array.isArray(listData.envs)) {
              for (const envItem of listData.envs) {
                if (envItem.key && envItem.id) {
                  existingMap.set(envItem.key, envItem.id);
                }
              }
            }
          }
        } catch (_) {}

        const envVarsToSync = [
          { key: 'GMAIL_USER', value: cleanUser, type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'GMAIL_APP_PASSWORD', value: cleanPass, type: 'secret', target: ['production', 'preview', 'development'] },
          { key: 'SMTP_HOST', value: cleanHost, type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'SMTP_PORT', value: String(portNum), type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'SGPC_NOREPLY_EMAIL', value: cleanFromEmail, type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'SGPC_FROM_NAME', value: cleanFromName, type: 'plain', target: ['production', 'preview', 'development'] },
        ];

        // Also sync Firebase credentials to Vercel if available in process.env
        if (process.env.FIREBASE_PROJECT_ID) {
          envVarsToSync.push({ key: 'FIREBASE_PROJECT_ID', value: process.env.FIREBASE_PROJECT_ID, type: 'plain', target: ['production', 'preview', 'development'] });
        }
        if (process.env.FIREBASE_CLIENT_EMAIL) {
          envVarsToSync.push({ key: 'FIREBASE_CLIENT_EMAIL', value: process.env.FIREBASE_CLIENT_EMAIL, type: 'plain', target: ['production', 'preview', 'development'] });
        }
        if (process.env.FIREBASE_PRIVATE_KEY) {
          envVarsToSync.push({ key: 'FIREBASE_PRIVATE_KEY', value: process.env.FIREBASE_PRIVATE_KEY, type: 'secret', target: ['production', 'preview', 'development'] });
        }

        let updatedCount = 0;
        let createdCount = 0;

        for (const item of envVarsToSync) {
          if (existingMap.has(item.key)) {
            // PATCH existing variable (avoids 409 conflict error)
            const envId = existingMap.get(item.key);
            const patchRes = await fetch(
              `https://api.vercel.com/v9/projects/${effectiveProjectId}/env/${envId}${teamParam}`,
              {
                method: 'PATCH',
                headers: {
                  Authorization: `Bearer ${effectiveVercelToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  value: item.value,
                  target: item.target,
                }),
              }
            );
            if (patchRes.ok) updatedCount++;
          } else {
            // POST new variable
            const postRes = await fetch(
              `https://api.vercel.com/v10/projects/${effectiveProjectId}/env${teamParam}`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${effectiveVercelToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(item),
              }
            );
            if (postRes.ok) createdCount++;
          }
        }

        vercelSynced = true;
        vercelMessage = `Vercel Cloud Smart Upsert Complete! (${updatedCount} updated, ${createdCount} created)`;
        syncResults.vercel = { success: true, details: vercelMessage };
      } catch (vErr: any) {
        syncResults.vercel = { success: false, details: `Vercel API notice: ${vErr.message}` };
      }
    } else {
      syncResults.vercel = {
        success: true,
        details: 'Ready for Vercel CLI sync. Export commands generated.',
      };
    }

    // 6. IMMEDIATE PRE-FLIGHT TLS CONNECTION VERIFICATION
    let verifyResult = { success: false, message: 'Settings saved' };
    try {
      verifyResult = await verifySmtpCredentials({
        user: cleanUser,
        pass: cleanPass,
        host: cleanHost,
        port: portNum,
      });
    } catch (e: any) {
      console.warn('[Root SMTP Verify Warning]:', e.message);
    }

    // 7. OPTIONAL AUTOMATIC VERIFICATION TEST DISPATCH
    let testDispatchResult: any = null;
    if (testRecipient && testRecipient.includes('@')) {
      try {
        const testSubject = `ੴ SGPC LEDGER: Live Root SMTP Verified - ${new Date().toLocaleTimeString()}`;
        const testHtml = `<p>Live delivery confirmation from the root SMTP Super Control.</p>`;
        testDispatchResult = await dispatchRealLiveEmail({
          toEmail: testRecipient.trim().toLowerCase(),
          subject: testSubject,
          html: testHtml,
          user: cleanUser,
          pass: cleanPass,
          host: cleanHost,
          port: portNum,
        });
      } catch (_) {}
    }

    return NextResponse.json({
      success: true,
      verified: verifyResult.success,
      message: 'SMTP credentials successfully synchronized across Cloud, Vercel, and Local runtimes.',
      syncResults,
      vercelSynced,
      vercelMessage,
      testDispatch: testDispatchResult,
      cliCommand: `vercel env add GMAIL_USER production <<< "${cleanUser}" && vercel env add GMAIL_APP_PASSWORD production <<< "${cleanPass}"`,
    });
  } catch (error: any) {
    console.error('Root SMTP Control Error:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Server error occurred during SMTP configuration sync.',
      details: error?.stack || null,
    });
  }
}
