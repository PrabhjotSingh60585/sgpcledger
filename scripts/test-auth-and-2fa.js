const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const totpTsCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/totp.ts'), 'utf8');
const totpJsCode = ts.transpileModule(totpTsCode, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const customRequire = (id) => {
  if (id.startsWith('@/')) {
    const rel = path.resolve(__dirname, '../src', id.slice(2));
    if (fs.existsSync(rel + '.ts')) {
      const code = fs.readFileSync(rel + '.ts', 'utf8');
      const transpiled = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
      const m = { exports: {} };
      new Function('module', 'exports', 'require', transpiled)(m, m.exports, customRequire);
      return m.exports;
    }
  }
  return require(id);
};
const totpModule = { exports: {} };
const totpFn = new Function('module', 'exports', 'require', totpJsCode);
totpFn(totpModule, totpModule.exports, customRequire);
const { generateTotpSecret, generateTotpToken, verifyTotpToken } = totpModule.exports;

console.log('--- Testing 2FA & Authenticator Security ---');

// 1. Test TOTP Generation & Verification with ±60s clock drift
const secret = generateTotpSecret();
assert.ok(secret && secret.length >= 26, 'Secret should be generated properly in Base32');

// Current token (offset 0)
const token0 = generateTotpToken(secret, 30, 0);
assert.strictEqual(verifyTotpToken(secret, token0), true, 'Current token must verify');

// Token with spaces or hyphens
assert.strictEqual(verifyTotpToken(secret, token0.slice(0, 3) + ' ' + token0.slice(3)), true, 'Token with spaces must verify');
assert.strictEqual(verifyTotpToken(secret, token0.slice(0, 3) + '-' + token0.slice(3)), true, 'Token with hyphens must verify');

// Token with -1 step (30 seconds in past)
const tokenMinus1 = generateTotpToken(secret, 30, -1);
assert.strictEqual(verifyTotpToken(secret, tokenMinus1), true, 'Token from -30s must verify with drift tolerance');

// Token with +1 step (30 seconds in future)
const tokenPlus1 = generateTotpToken(secret, 30, 1);
assert.strictEqual(verifyTotpToken(secret, tokenPlus1), true, 'Token from +30s must verify with drift tolerance');

// Token with -2 steps (60 seconds in past)
const tokenMinus2 = generateTotpToken(secret, 30, -2);
assert.strictEqual(verifyTotpToken(secret, tokenMinus2), true, 'Token from -60s must verify with drift tolerance');

// Token with +2 steps (60 seconds in future)
const tokenPlus2 = generateTotpToken(secret, 30, 2);
assert.strictEqual(verifyTotpToken(secret, tokenPlus2), true, 'Token from +60s must verify with drift tolerance');

// Invalid token should fail
assert.strictEqual(verifyTotpToken(secret, '000000' === token0 ? '111111' : '000000'), false, 'Bogus token must fail');

console.log('✅ TOTP clock drift tolerance and format sanitization tests passed.');

// 2. Verify inactivity guard configuration
const inactivityGuardPath = path.resolve(__dirname, '../src/components/auth/inactivity-guard.tsx');
const inactivityCode = fs.readFileSync(inactivityGuardPath, 'utf8');
assert.ok(inactivityCode.includes('12 * 60 * 60 * 1000'), 'Inactivity timeout must be 12 hours');
assert.ok(inactivityCode.includes('visibilitychange'), 'Inactivity guard must listen to visibilitychange');
assert.ok(inactivityCode.includes('focus'), 'Inactivity guard must listen to window focus');
assert.ok(inactivityCode.includes('heartbeat'), 'Inactivity guard must maintain keep-alive heartbeat');
console.log('✅ InactivityGuard full workday (12 hours) and keep-alive tests passed.');

// 3. Verify session 2FA guard in dashboard layout
const layoutPath = path.resolve(__dirname, '../src/app/dashboard/layout.tsx');
const layoutCode = fs.readFileSync(layoutPath, 'utf8');
assert.ok(layoutCode.includes('isSession2FaVerified'), 'Dashboard layout must import isSession2FaVerified');
assert.ok(layoutCode.includes('session2FaChallengeOpen'), 'Dashboard layout must manage session2FaChallengeOpen');
assert.ok(layoutCode.includes('TwoFactorLoginDialog'), 'Dashboard layout must mount TwoFactorLoginDialog for unverified sessions');
console.log('✅ Dashboard layout session-level 2FA protection verified.');

// 4. Verify login portals check session 2FA before auto-redirecting
const portals = [
  'src/app/login/admin/page.tsx',
  'src/app/login/branch/page.tsx',
  'src/app/login/head-office/page.tsx',
  'src/app/login/principal/page.tsx',
  'src/app/login/assistant-director/page.tsx',
  'src/app/login/executive/page.tsx',
];

portals.forEach((p) => {
  const code = fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');
  assert.ok(code.includes('isSession2FaVerified'), `${p} must check isSession2FaVerified`);
  assert.ok(code.includes('twoFactorEnabled'), `${p} must check twoFactorEnabled before routing`);
});
console.log('✅ All login portals prevent auto-login bypassing 2FA.');

// 5. Verify settings unified 2FA & Google Authenticator center
const settingsPath = path.resolve(__dirname, '../src/app/dashboard/settings/page.tsx');
const settingsCode = fs.readFileSync(settingsPath, 'utf8');
assert.ok(settingsCode.includes('Two-Factor Authentication (2FA) Security Hub'), 'Settings must feature Unified 2FA Security Hub');
assert.ok(settingsCode.includes('Google Authenticator (App)'), 'Settings must feature Google Authenticator tab');
assert.ok(settingsCode.includes('Institutional Gmail OTP'), 'Settings must feature Institutional Gmail OTP tab');
assert.ok(settingsCode.includes('handleTestTotp'), 'Settings must feature Google Authenticator test verification');
assert.ok(!settingsCode.includes('function BranchExecutiveOverrideCard() {\n  const { currentUserProfile, updateUserProfile } = useData();\n  const db = useFirestore();\n  const auth = useAuth();\n  const { toast } = useToast();\n  const [totpSetup'), 'BranchExecutiveOverrideCard must NOT contain misplaced Google Authenticator');
console.log('✅ Settings page unified 2FA & Google Authenticator configuration verified.');

console.log('🎉 ALL TESTS PASSED SUCCESSFULLY!');

