import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import {
  setRuntimeSmtpConfig,
  setRuntimeGmailOAuth,
  getActiveSmtpCredentials,
  getActiveSmtpCredentialsAsync,
  verifySmtpCredentials,
  updateEnvLocalFile,
  updatePermanentSmtpConfigFile,
  dispatchRealLiveEmail,
  invalidateCloudSmtpCache,
} from '@/lib/smtp';
import { firebaseConfig } from '@/firebase/config';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const hosted = await forwardDesktopGoogleRequest(req);
  if (hosted) return hosted;
  try {
    const ctx = await getAdminRequestContext(req);
    if (!ctx || (!ctx.isSuperAdmin && !ctx.isDeveloper && !ctx.isAdmin)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: ctx ? 403 : 401 });
    }
    const creds = await getActiveSmtpCredentialsAsync();
    const authType = creds.hasOAuthToken ? 'oauth' : creds.isConfigured ? 'smtp' : 'none';
    return NextResponse.json({
      success: true,
      isConfigured: creds.isConfigured,
      gmailUser: creds.user ? `${creds.user.substring(0, 3)}***@${creds.user.split('@')[1] || 'gmail.com'}` : '',
      host: creds.host,
      port: creds.port,
      hasOAuthToken: creds.hasOAuthToken,
      oauthEmail: creds.oauthEmail,
      authType,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to fetch status' }, { status: 500 });
  }
}

const AUTHORIZED_SUPER_ADMIN_EMAILS = [
  'prabhjotsinghmusic@gmail.com',
  'prabhjotsinghmsuic@gmail.com',
  'prabhjotsinghmusis@gmail.com',
  'babaajapalsingh@gmail.com',
];

function isAuthorizedSuperAdmin(email?: string, role?: string): boolean {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanRole = (role || '').trim().toLowerCase();
  return (
    AUTHORIZED_SUPER_ADMIN_EMAILS.includes(cleanEmail) ||
    cleanRole === 'superadmin' ||
    cleanRole === 'super-admin'
  );
}

export async function POST(req: Request) {
  const hosted = await forwardDesktopGoogleRequest(req);
  if (hosted) return hosted;
  try {
    const ctx = await getAdminRequestContext(req);
    if (!ctx || (!ctx.isSuperAdmin && !ctx.isDeveloper)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: SMTP setup and email tests are restricted exclusively to verified Super Administrator.',
        },
        { status: ctx ? 403 : 401 }
      );
    }
    const body = await req.json();
    const {
      action,
      gmailUser,
      appPassword,
      smtpHost = 'smtp.gmail.com',
      smtpPort = 587,
      accessToken,
      email,
      toEmail,
    } = body;

    // Test Email Dispatch action
    if (action === 'test' || action === 'dispatch_test') {
      const cleanTo = (toEmail || '').trim().toLowerCase();
      if (!cleanTo || !cleanTo.includes('@')) {
        return NextResponse.json({ success: false, error: 'Valid recipient email required' }, { status: 400 });
      }

      const testSubject = `SGPC LEDGER: Live Email Delivery Test - ${new Date().toLocaleTimeString()}`;
      const testHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
          <div style="background: linear-gradient(180deg, #0b2545 0%, #081d37 100%); padding: 24px 30px; color: #ffffff;">
            <div style="font-size: 11px; font-weight: 800; color: #d97706; letter-spacing: 1.5px; text-transform: uppercase;">SMTP CONNECTION VERIFIED</div>
            <h1 style="margin: 4px 0 0; font-size: 22px; font-weight: 900; color: #ffffff;">SGPC LEDGER ERP</h1>
          </div>
          <div style="padding: 28px 30px; color: #1e293b; font-size: 14px; line-height: 1.6;">
            <p style="margin: 0 0 16px; font-weight: 700; color: #0f172a;">Live SMTP Delivery Test Successful 🟢</p>
            <p style="margin: 0 0 16px; color: #334155;">This email confirms that the SGPC LEDGER Institutional Email Gateway is active and delivering messages directly to your inbox.</p>
            <div style="background: #edf3fc; border: 1px solid #d6e4f6; border-radius: 10px; padding: 14px 18px; margin: 18px 0; font-family: monospace; font-size: 12px;">
              <div><strong>Recipient:</strong> ${cleanTo}</div>
              <div><strong>Sender:</strong> SGPC LEDGER &lt;${gmailUser || 'babaajapalsingh@gmail.com'}&gt;</div>
              <div><strong>Timestamp:</strong> ${new Date().toUTCString()}</div>
            </div>
            <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0 14px;" />
            <div style="font-size: 11px; color: #64748b; line-height: 1.5;">
              Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
              Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006
            </div>
          </div>
        </div>
      `;

      const result = await dispatchRealLiveEmail({
        toEmail: cleanTo,
        subject: testSubject,
        html: testHtml,
        user: gmailUser,
        pass: appPassword,
        host: smtpHost,
        port: Number(smtpPort) || 587,
        accessToken,
      });

      return NextResponse.json(result);
    }

    if (action === 'test_universal') {
      const cleanTo = (toEmail || 'babaajapalsingh@gmail.com').trim().toLowerCase();
      const { testUniversalSmtpAction } = await import('@/app/actions');
      const result = await testUniversalSmtpAction({ targetEmail: cleanTo, mode: 'demo' });
      return NextResponse.json(result);
    }

    if (action === 'oauth') {
      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanToken = (accessToken || '').trim();
      if (!cleanEmail || !cleanToken) {
        return NextResponse.json({ success: false, error: 'Email and access token required' }, { status: 400 });
      }

      setRuntimeGmailOAuth({ accessToken: cleanToken, email: cleanEmail });
      if (typeof process !== 'undefined' && process.env) {
        process.env.GMAIL_ACCESS_TOKEN = cleanToken;
        process.env.APP_GMAIL_USER = cleanEmail;
      }
      updateEnvLocalFile({
        GMAIL_ACCESS_TOKEN: cleanToken,
        APP_GMAIL_USER: cleanEmail,
      });
      return NextResponse.json({ success: true, message: 'Google OAuth account connected.' });
    }

    if (action === 'disconnect_oauth') {
      setRuntimeGmailOAuth(null);
      if (typeof process !== 'undefined' && process.env) {
        delete process.env.GMAIL_ACCESS_TOKEN;
        delete process.env.APP_GMAIL_USER;
      }
      updateEnvLocalFile({
        GMAIL_ACCESS_TOKEN: '',
      });
      return NextResponse.json({ success: true, message: 'Google OAuth disconnected.' });
    }

    // SMTP Save
    const cleanUser = (gmailUser || '').trim();
    const cleanPass = (appPassword || '').trim().replace(/[\s"'-]+/g, '');

    if (!cleanUser || !cleanUser.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid Gmail / Google Workspace address.' },
        { status: 400 }
      );
    }
    if (!cleanPass || cleanPass.length < 8) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid 16-character Google App Password.' },
        { status: 400 }
      );
    }

    const portNum = Number(smtpPort) || 587;

    // Set in memory & process.env
    setRuntimeSmtpConfig({
      user: cleanUser,
      pass: cleanPass,
      host: smtpHost,
      port: portNum,
      fromEmail: cleanUser,
      fromName: 'SGPC LEDGER',
    });
    // Force the next dispatch to re-read Firestore instead of a cached record.
    invalidateCloudSmtpCache();

    if (typeof process !== 'undefined' && process.env) {
      process.env.GMAIL_USER = cleanUser;
      process.env.GMAIL_APP_PASSWORD = cleanPass;
      process.env.SMTP_HOST = smtpHost;
      process.env.SMTP_PORT = String(portNum);
      process.env.SGPC_NOREPLY_EMAIL = cleanUser;
      process.env.SGPC_FROM_NAME = 'SGPC LEDGER';
    }

    // Persist to .env.local
    updateEnvLocalFile({
      GMAIL_USER: cleanUser,
      GMAIL_APP_PASSWORD: cleanPass,
      SMTP_HOST: smtpHost,
      SMTP_PORT: String(portNum),
      SGPC_NOREPLY_EMAIL: cleanUser,
      SGPC_FROM_NAME: 'SGPC LEDGER',
    });

    // Persist permanently in repository git config src/lib/smtp-config.json
    updatePermanentSmtpConfigFile({
      user: cleanUser,
      pass: cleanPass,
      host: smtpHost,
      port: portNum,
      fromEmail: cleanUser,
      fromName: 'SGPC LEDGER',
    });

    // Cloud synchronization to Firestore otps/email_gateway
    try {
      const adminDb = getAdminDb();
      if (adminDb) {
        await adminDb.collection('otps').doc('email_gateway').set({
          user: cleanUser,
          pass: cleanPass,
          host: smtpHost,
          port: portNum,
          fromEmail: cleanUser || 'babaajapalsingh@gmail.com',
          fromName: 'SGPC LEDGER',
          updatedAt: new Date().toISOString(),
        }, { merge: true });
      }
    } catch (_) {
      try {
        const projectId = firebaseConfig.projectId;
        const apiKey = firebaseConfig.apiKey;
        const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/otps/email_gateway?key=${apiKey}`;
        await fetch(firestoreUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              user: { stringValue: cleanUser },
              pass: { stringValue: cleanPass },
              host: { stringValue: smtpHost },
              port: { integerValue: String(portNum) },
              fromEmail: { stringValue: cleanUser || 'babaajapalsingh@gmail.com' },
              fromName: { stringValue: 'SGPC LEDGER' },
              updatedAt: { stringValue: new Date().toISOString() },
            },
          }),
        });
      } catch (_) {}
    }

    // Verify safely
    let verifyRes = { success: false, message: 'Settings saved.' };
    try {
      verifyRes = await verifySmtpCredentials({
        user: cleanUser,
        pass: cleanPass,
        host: smtpHost,
        port: portNum,
      });
    } catch (e: any) {
      console.warn('API verify warning:', e?.message);
    }

    return NextResponse.json({
      success: true,
      verified: verifyRes.success,
      message: verifyRes.message || 'Gmail SMTP configuration saved successfully.',
    });
  } catch (error: any) {
    console.error('SMTP API Route Error:', error);
    return NextResponse.json({
      success: false,
      verified: false,
      error: 'SMTP settings could not be saved or verified.',
    }, { status: 500 });
  }
}
