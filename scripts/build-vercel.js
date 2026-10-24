const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function parseEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, 'utf8');
  const res = {};
  content.split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) return;
    const key = trimmed.substring(0, eq).trim();
    let val = trimmed.substring(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (val.includes('\\n')) val = val.replace(/\\n/g, '\n');
    res[key] = val;
  });
  return res;
}

const envFromLocal = parseEnv(path.resolve(process.cwd(), '.env.local'));
const envFromDot = parseEnv(path.resolve(process.cwd(), '.env'));

// Check service account json fallback for Firebase Admin
let saFallback = {};
try {
  const saPath = path.resolve(process.cwd(), 'studio-2642813347-1f8c4-firebase-adminsdk-fbsvc-c0a3465cd5.json');
  if (fs.existsSync(saPath)) {
    const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
    if (sa.client_email && sa.private_key) {
      saFallback.FIREBASE_PROJECT_ID = sa.project_id || 'studio-2642813347-1f8c4';
      saFallback.FIREBASE_CLIENT_EMAIL = sa.client_email;
      saFallback.FIREBASE_PRIVATE_KEY = sa.private_key;
    }
  }
} catch (_) {}

// Check SMTP config fallback
let smtpFallback = {};
try {
  const smtpPath = path.resolve(process.cwd(), 'src/lib/smtp-config.json');
  if (fs.existsSync(smtpPath)) {
    const smtp = JSON.parse(fs.readFileSync(smtpPath, 'utf8'));
    if (smtp.user) {
      smtpFallback.GMAIL_USER = smtp.user;
      smtpFallback.SMTP_USER = smtp.user;
      smtpFallback.GMAIL_APP_PASSWORD = smtp.pass;
      smtpFallback.SMTP_PASS = smtp.pass;
      smtpFallback.SMTP_HOST = smtp.host || 'smtp.gmail.com';
      smtpFallback.SMTP_PORT = String(smtp.port || 587);
      smtpFallback.SGPC_NOREPLY_EMAIL = smtp.fromEmail || smtp.user;
      smtpFallback.SGPC_FROM_NAME = smtp.fromName || 'SGPC LEDGER';
    }
  }
} catch (_) {}

const env = {
  ...saFallback,
  ...smtpFallback,
  ...envFromDot,
  ...envFromLocal,
  ...process.env,
  VERCEL: '1'
};

delete env.NEXT_EXPORT;
delete env.CAPACITOR_STATIC_EXPORT;

console.log('[Vercel Build] Environment configured:');
console.log(' - GMAIL_USER:', env.GMAIL_USER ? '✓ present' : '✗ missing');
console.log(' - GMAIL_APP_PASSWORD:', env.GMAIL_APP_PASSWORD ? '✓ present' : '✗ missing');
console.log(' - FIREBASE_PROJECT_ID:', env.FIREBASE_PROJECT_ID ? '✓ present' : '✗ missing');
console.log(' - FIREBASE_CLIENT_EMAIL:', env.FIREBASE_CLIENT_EMAIL ? '✓ present' : '✗ missing');
console.log(' - FIREBASE_PRIVATE_KEY:', env.FIREBASE_PRIVATE_KEY ? '✓ present' : '✗ missing');

const result = spawnSync(
  process.execPath,
  [require.resolve('next/dist/bin/next'), 'build'],
  { env, stdio: 'inherit' }
);

if (result.error) {
  throw result.error;
}

if (result.status === null) {
  throw new Error(`Next.js build terminated${result.signal ? ` by ${result.signal}` : ''}.`);
}

process.exitCode = result.status;

