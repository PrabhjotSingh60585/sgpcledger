/**
 * Vercel Environment Configuration & Sync Utility
 * 
 * Synchronizes all institutional environment variables from .env.local
 * into Vercel deployment environments (Production, Preview, Development).
 */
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

const envPath = path.resolve(process.cwd(), '.env.local');
const envVars = parseEnv(envPath);

console.log('=================================================================');
console.log('       SGPC LEDGER ERP - VERCEL ENVIRONMENT SYNC UTILITY        ');
console.log('=================================================================');
console.log(`Discovered ${Object.keys(envVars).length} environment variables in .env.local.\n`);

const criticalKeys = [
  'GMAIL_USER',
  'GMAIL_APP_PASSWORD',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_HOST',
  'SMTP_PORT',
  'SGPC_NOREPLY_EMAIL',
  'SGPC_FROM_NAME',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'NEXT_PUBLIC_APP_URL'
];

console.log('Core variables status:');
criticalKeys.forEach(k => {
  const has = !!envVars[k];
  console.log(`  ${has ? '✓' : '✗'} ${k}: ${has ? '(Configured)' : '(Missing)'}`);
});
console.log('');

// Check if Vercel project is linked
const isLinked = fs.existsSync(path.resolve(process.cwd(), '.vercel/project.json'));

if (isLinked) {
  console.log('Found linked Vercel project (.vercel/project.json)!');
  console.log('Pushing environment variables to Vercel via Vercel CLI...');
  
  for (const [key, val] of Object.entries(envVars)) {
    if (!val) continue;
    console.log(`Adding ${key} to Vercel (production, preview, development)...`);
    // Pass value via stdin
    spawnSync('npx', ['vercel', 'env', 'add', key, 'production,preview,development'], {
      input: val,
      encoding: 'utf-8',
      stdio: ['pipe', 'inherit', 'inherit']
    });
  }
  console.log('\n✓ All environment variables pushed to Vercel successfully!');
} else {
  console.log('To link your Vercel project and push all variables automatically:');
  console.log('  1. Run: npx vercel link');
  console.log('  2. Run: npm run vercel:env\n');
  console.log('Alternatively, you can copy the variables to Vercel Dashboard:');
  console.log('  Go to: https://vercel.com/dashboard -> Your Project -> Settings -> Environment Variables');
  console.log('  Select "Paste .env file contents" and paste the contents of .env.local');
}
