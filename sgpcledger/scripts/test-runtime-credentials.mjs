/**
 * Runtime verification for src/lib/runtime-credentials.ts.
 *
 * The desktop app boots the Next.js standalone engine after process.chdir(), so
 * process.cwd() is NOT the application root. This test reproduces that exact
 * situation and asserts that SMTP, Firebase and biometric credentials still
 * resolve - and that writes never land in the install directory or the repo.
 *
 * Run:  node --experimental-strip-types scripts/test-runtime-credentials.mjs
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { pathToFileURL } from 'url';

const appRoot = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'), '..');
const outDir = path.join(os.tmpdir(), 'sgpc-rc-test-' + Date.now());
fs.mkdirSync(outDir, { recursive: true });

const mod = await import(pathToFileURL(path.join(appRoot, 'src/lib/runtime-credentials.ts')).href);
const { getEnvValue, setEnvValues, writableRoot, discoverEnvFiles, resolveAppFile } = mod;

const results = [];
const check = (name, cond, extra) => {
  results.push((cond ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  [' + String(extra).slice(0, 60) + ']' : ''));
};

// --- Reproduce the desktop bootstrap: cwd is the standalone build output. -----
const fakeCwd = path.join(outDir, 'standalone-sim');
fs.mkdirSync(fakeCwd, { recursive: true });
process.env.SGPC_USER_DATA_DIR = path.join(outDir, 'userdata');
process.env.SGPC_APP_ROOT = appRoot;
fs.mkdirSync(process.env.SGPC_USER_DATA_DIR, { recursive: true });
process.chdir(fakeCwd);

check('cwd is NOT the app root (desktop bug reproduced)', process.cwd() !== appRoot, process.cwd());
const files = discoverEnvFiles();
check('finds bundled .env.local via SGPC_APP_ROOT',
  files.includes(path.join(appRoot, '.env.local')), files.map(f => path.basename(path.dirname(f))).join(','));

// --- SMTP ---
const guser = getEnvValue('GMAIL_USER');
check('SMTP: GMAIL_USER resolves', !!guser, guser);
const gpass = getEnvValue('GMAIL_APP_PASSWORD');
check('SMTP: GMAIL_APP_PASSWORD resolves', !!gpass, gpass ? 'len=' + gpass.length : 'MISSING');
check('SMTP: GMAIL_APP_PASSWORD has no spaces/quotes', gpass && !/[\s"']/.test(gpass));

// --- Firebase ---
check('Firebase: FIREBASE_PROJECT_ID resolves', !!getEnvValue('FIREBASE_PROJECT_ID'), getEnvValue('FIREBASE_PROJECT_ID'));
const pk = String(getEnvValue('FIREBASE_PRIVATE_KEY') || '');
check('Firebase: PRIVATE_KEY newlines unescaped', pk.includes('-----BEGIN'), 'len=' + pk.length);

// --- Biometric ---
const bkey = getEnvValue('BIOMETRIC_API_KEY');
check('Biometric: BIOMETRIC_API_KEY resolves', !!bkey, bkey ? 'len=' + bkey.length : 'MISSING');
check('Biometric: MYSQL + device config resolves',
  !!getEnvValue('BIOMETRIC_MYSQL_HOST') && !!getEnvValue('BIOMETRIC_DEVICE_IP'));

check('resolveAppFile locates smtp-config.json', !!resolveAppFile('src', 'lib', 'smtp-config.json'));

// --- Writes must never touch the install dir or the repo ---
const target = setEnvValues({ GMAIL_USER: 'probe@example.com', PROBE_KEY: 'has space' });
check('write targets SGPC_USER_DATA_DIR', target === path.join(process.env.SGPC_USER_DATA_DIR, '.env.local'), path.basename(path.dirname(target)));
check('writableRoot() is userData', writableRoot() === process.env.SGPC_USER_DATA_DIR);
check('value applied to process.env immediately', process.env.GMAIL_USER === 'probe@example.com');
const written = fs.readFileSync(target, 'utf8');
check('values containing spaces are quoted', written.includes('PROBE_KEY="has space"'));
check('app-root .env.local NOT modified',
  !fs.readFileSync(path.join(appRoot, '.env.local'), 'utf8').includes('probe@example.com'));

// --- Secret hygiene ---
const src = fs.readFileSync(path.join(appRoot, 'src/lib/runtime-credentials.ts'), 'utf8');
check('module hardcodes no credential', !/wnibrxpulzqwfbnw|babaajapalsingh@gmail/.test(src));

const failed = results.filter(r => r.startsWith('FAIL'));
const report = results.join('\n') +
  '\n\n' + (failed.length ? 'RESULT: ' + failed.length + ' FAILURE(S)' : 'RESULT: ALL ' + results.length + ' CHECKS PASS') + '\n';

fs.writeFileSync(path.join(os.tmpdir(), 'sgpc-rc-report.txt'), report, 'utf8');
process.stdout.write(report);
// Leave the scratch directory before deleting it: the test chdir'd into it above,
// and Windows refuses to remove a directory that is the current working dir.
process.chdir(appRoot);
try {
  fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
} catch (_) {
  // Leftover scratch data in TEMP is harmless; never fail the run over cleanup.
}
process.exit(failed.length ? 1 : 0);
