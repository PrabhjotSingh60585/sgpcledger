const { spawnSync } = require('node:child_process');
const path = require('node:path');

// Always auto-sync src before building on Vercel
try {
  require('./sync-subfolder.js');
} catch (e) {
  console.warn('[build-vercel] Note: sync-subfolder skipped or unavailable:', e.message);
}

const env = { ...process.env, VERCEL: '1' };
delete env.NEXT_EXPORT;
delete env.CAPACITOR_STATIC_EXPORT;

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
