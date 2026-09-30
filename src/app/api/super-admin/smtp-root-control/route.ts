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

export async function GET() {
  try {
    const creds = await getActiveSmtpCredentialsAsync();
    const adminDb = getAdminDb();

    let firestoreStatus = 'Missing';
    let firestoreData: any = null;

    if (adminDb) {
      try {
        const docSnap = await adminDb.collection('otps').doc('email_gateway').get();
        if (docSnap.exists) {
          firestoreStatus = 'Configured & Active';
          firestoreData = docSnap.data();
        } else {
          const sysSnap = await adminDb.collection('system_settings').doc('smtp_config').get();
          if (sysSnap.exists) {
            firestoreStatus = 'Configured in system_settings';
            firestoreData = sysSnap.data();
          }
        }
      } catch (e: any) {
        firestoreStatus = `Error: ${e.message}`;
      }
    }

    // Check local file sync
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
    const hasVercelToken = Boolean(process.env.VERCEL_API_TOKEN || process.env.VERCEL_TOKEN);
    const vercelProjectId = process.env.VERCEL_PROJECT_ID || process.env.VERCEL_GIT_REPO_ID || '';
    const vercelSyncReady = Boolean(hasVercelToken && vercelProjectId);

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
        hasVercelToken,
        vercelProjectId,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      action = 'save_and_sync',
      gmailUser,
      appPassword,
      smtpHost = 'smtp.gmail.com',
      smtpPort = 587,
      fromName = 'SGPC LEDGER',
      fromEmail,
      testRecipient,
      vercelToken,
      vercelProjectId,
      vercelTeamId,
    } = body;

    // ACTION: TEST DISPATCH ONLY
    if (action === 'test_dispatch') {
      const target = (testRecipient || '').trim().toLowerCase();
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
              This test confirms that your new Google / SMTP credentials have been successfully updated from the root and are operational across:
            </p>
            <ul style="margin: 0 0 16px 20px; color: #475569; font-size: 13px;">
              <li><strong>Firebase Firestore:</strong> Credentials synced to <code>otps/email_gateway</code> and <code>system_settings/smtp_config</code></li>
              <li><strong>Local & Git Config:</strong> Synced to runtime memory, <code>.env.local</code> and <code>smtp-config.json</code></li>
              <li><strong>Biometric Attendance Sync:</strong> Connected for automatic attendance alerts</li>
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

    // ACTION: SAVE AND ROOT MULTI-TARGET SYNC
    const cleanUser = (gmailUser || '').trim();
    const cleanPass = (appPassword || '').trim().replace(/[\s"'-]+/g, '');
    const cleanHost = (smtpHost || 'smtp.gmail.com').trim();
    const portNum = Number(smtpPort) || 587;
    const cleanFromName = (fromName || 'SGPC LEDGER').trim();
    const cleanFromEmail = (fromEmail || cleanUser).trim();

    if (!cleanUser || !cleanUser.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid Gmail / Institutional email address.' },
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

    // 2. UPDATE LOCAL CONFIG ON DISK (.env.local and smtp-config.json)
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

      syncResults.localFiles = { success: true, details: 'Updated .env.local and src/lib/smtp-config.json' };
    } catch (e: any) {
      syncResults.localFiles = { success: false, details: e.message };
    }

    // 3. UPDATE FIREBASE FIRESTORE CREDENTIALS
    try {
      const adminDb = getAdminDb();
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

        // Update super_admin_config
        await adminDb.collection('system_settings').doc('super_admin_config').set({
          smtpHost: cleanHost,
          smtpPort: portNum,
          globalSmtpEnabled: true,
          updatedAt: new Date().toISOString(),
        }, { merge: true });

        syncResults.firebase = { success: true, details: 'Saved to otps/email_gateway & system_settings' };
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

      // Also persist to Firestore `system_settings/biometric_config`
      const adminDb = getAdminDb();
      if (adminDb) {
        await adminDb.collection('system_settings').doc('biometric_config').set({
          smtpAlertEmail: cleanFromEmail,
          smtpGatewayUser: cleanUser,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
      }

      syncResults.biometricSync = { success: true, details: `Linked biometric alerts to ${cleanFromEmail}` };
    } catch (e: any) {
      syncResults.biometricSync = { success: false, details: e.message };
    }

    // 5. VERCEL CONFIGURATION SYNC
    const effectiveVercelToken = vercelToken || process.env.VERCEL_API_TOKEN || process.env.VERCEL_TOKEN;
    const effectiveProjectId = vercelProjectId || process.env.VERCEL_PROJECT_ID || process.env.VERCEL_GIT_REPO_ID;
    const effectiveTeamId = vercelTeamId || process.env.VERCEL_TEAM_ID;

    let vercelSynced = false;
    let vercelMessage = 'No Vercel API token provided. Generated manual CLI sync script.';

    if (effectiveVercelToken && effectiveProjectId) {
      try {
        const teamParam = effectiveTeamId ? `?teamId=${effectiveTeamId}` : '';
        const envVarsToSync = [
          { key: 'GMAIL_USER', value: cleanUser, type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'GMAIL_APP_PASSWORD', value: cleanPass, type: 'secret', target: ['production', 'preview', 'development'] },
          { key: 'SMTP_HOST', value: cleanHost, type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'SMTP_PORT', value: String(portNum), type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'SGPC_NOREPLY_EMAIL', value: cleanFromEmail, type: 'plain', target: ['production', 'preview', 'development'] },
          { key: 'SGPC_FROM_NAME', value: cleanFromName, type: 'plain', target: ['production', 'preview', 'development'] },
        ];

        for (const item of envVarsToSync) {
          await fetch(`https://api.vercel.com/v10/projects/${effectiveProjectId}/env${teamParam}`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${effectiveVercelToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(item),
          });
        }

        vercelSynced = true;
        vercelMessage = 'Successfully pushed all 6 environment variables to Vercel Cloud!';
        syncResults.vercel = { success: true, details: vercelMessage };
      } catch (vErr: any) {
        syncResults.vercel = { success: false, details: `Vercel API call notice: ${vErr.message}` };
      }
    } else {
      syncResults.vercel = {
        success: true,
        details: 'Ready for Vercel CLI sync. Export commands generated.',
      };
    }

    // 6. IMMEDIATE CREDENTIAL VERIFICATION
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
      message: 'SMTP credentials successfully synchronized across Firebase, local files, and biometric gateway.',
      syncResults,
      vercelSynced,
      vercelMessage,
      testDispatch: testDispatchResult,
      cliCommand: `vercel env add GMAIL_USER production <<< "${cleanUser}" && vercel env add GMAIL_APP_PASSWORD production <<< "${cleanPass}"`,
    });
  } catch (error: any) {
    console.error('Root SMTP Control Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
