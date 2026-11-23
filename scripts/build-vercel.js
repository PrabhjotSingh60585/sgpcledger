require('./patch-firestore-assert.js');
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

// -------------------------------------------------------------
// STEP 1: Pre-build cleanup of temporary, stale & duplicate files
// -------------------------------------------------------------
console.log('[Vercel Build] 🧹 Cleaning temporary and duplicate files before compilation...');
let deletedTempCount = 0;

const tempFileTargets = [
  'tsconfig.tsbuildinfo',
  'patch-fee.js',
  'sim-genkit.mjs',
];

for (const target of tempFileTargets) {
  const p = path.resolve(process.cwd(), target);
  if (fs.existsSync(p)) {
    try {
      fs.unlinkSync(p);
      deletedTempCount++;
    } catch (_) {}
  }
}

// Clean any root .tmp, .log, or stray debug dump files
try {
  const rootFiles = fs.readdirSync(process.cwd());
  for (const f of rootFiles) {
    if (f.endsWith('.tmp') || f.endsWith('.tsbuildinfo') || (f.endsWith('.log') && f !== 'npm-debug.log') || f.startsWith('_inspect')) {
      try {
        fs.unlinkSync(path.join(process.cwd(), f));
        deletedTempCount++;
      } catch (_) {}
    }
  }
} catch (_) {}

console.log(`[Vercel Build] ✓ Cleaned ${deletedTempCount} temporary/stale file(s).`);

// -------------------------------------------------------------
// STEP 2: Configure Environment
// -------------------------------------------------------------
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

// Ensure NODE_OPTIONS leaves headroom for container OS (8GB limit) without triggering cgroup OOM SIGKILL
let rawNodeOptions = (process.env.NODE_OPTIONS || '')
  .replace(/--max[-_]old[-_]space[-_]size=\d+/g, '')
  .trim();
const nodeOptions = `${rawNodeOptions} --max-old-space-size=6144`.trim();

const env = {
  ...saFallback,
  ...smtpFallback,
  ...envFromDot,
  ...envFromLocal,
  ...process.env,
  NODE_ENV: 'production',
  NEXT_TELEMETRY_DISABLED: '1',
  NODE_OPTIONS: nodeOptions,
  VERCEL: '1'
};

delete env.NEXT_EXPORT;

console.log('[Vercel Build] Environment configured:');
console.log(' - GMAIL_USER:', env.GMAIL_USER ? '✓ present' : '✗ missing');
console.log(' - GMAIL_APP_PASSWORD:', env.GMAIL_APP_PASSWORD ? '✓ present' : '✗ missing');
console.log(' - FIREBASE_PROJECT_ID:', env.FIREBASE_PROJECT_ID ? '✓ present' : '✗ missing');
console.log(' - FIREBASE_CLIENT_EMAIL:', env.FIREBASE_CLIENT_EMAIL ? '✓ present' : '✗ missing');
console.log(' - FIREBASE_PRIVATE_KEY:', env.FIREBASE_PRIVATE_KEY ? '✓ present' : '✗ missing');
console.log(' - NEXT_TELEMETRY_DISABLED:', env.NEXT_TELEMETRY_DISABLED);
console.log(' - NODE_OPTIONS:', env.NODE_OPTIONS);

// -------------------------------------------------------------
// STEP 2.5: Mirror OTA patch archive and manifest to public/ for CDN delivery
// -------------------------------------------------------------
try {
  const otaSrc = path.resolve(process.cwd(), 'assets', 'sgpc-ledger-ota-update.zip');
  const otaDestDir = path.resolve(process.cwd(), 'public', 'assets');
  if (fs.existsSync(otaSrc)) {
    if (!fs.existsSync(otaDestDir)) fs.mkdirSync(otaDestDir, { recursive: true });
    const otaDest = path.join(otaDestDir, 'sgpc-ledger-ota-update.zip');
    fs.copyFileSync(otaSrc, otaDest);
    console.log(`[Vercel Build] ✓ Mirrored OTA patch (${(fs.statSync(otaDest).size / (1024 * 1024)).toFixed(2)} MB) to public/assets/`);
  }
  const manifestSrc = path.resolve(process.cwd(), 'files-manifest.json');
  const manifestDest = path.resolve(process.cwd(), 'public', 'files-manifest.json');
  if (fs.existsSync(manifestSrc)) {
    fs.copyFileSync(manifestSrc, manifestDest);
    console.log('[Vercel Build] ✓ Mirrored files-manifest.json to public/');
  }
} catch (err) {
  console.warn('[Vercel Build] ⚠️ Warning while mirroring OTA assets:', err.message);
}

// -------------------------------------------------------------
// STEP 3: Execute Next.js Optimized Build
// -------------------------------------------------------------
const startTime = Date.now();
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

// -------------------------------------------------------------
// STEP 4: Post-build cleanup of intermediate trace & cache artifacts
// -------------------------------------------------------------
if (result.status === 0) {
  const durationSec = Math.round((Date.now() - startTime) / 1000);
  console.log(`[Vercel Build] 🚀 Build completed successfully in ${durationSec}s!`);
  
  // Clean up transient trace files if created to reduce serverless package size
  try {
    const traceDir = path.resolve(process.cwd(), '.next/trace');
    if (fs.existsSync(traceDir)) {
      fs.rmSync(traceDir, { recursive: true, force: true });
    }
  } catch (_) {}
}

process.exitCode = result.status;
