const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Demo Accounts & Gateway Health Probes Verification Suite', async (t) => {
  const offlineAuthPath = path.resolve(__dirname, '../src/lib/offline-auth.ts');
  const offlineAuthCode = fs.readFileSync(offlineAuthPath, 'utf8');

  await t.test('1. Official demo login bypass is disabled', () => {
    assert.ok(!offlineAuthCode.includes('OFFICIAL_DEMO_ACCOUNTS'), 'Must not expose official demo credential map');
    assert.ok(!offlineAuthCode.includes('passwordPlainText'), 'Must not contain plaintext demo passwords');
    assert.ok(!offlineAuthCode.includes('Pre-configured official demo accounts check'), 'Must not bypass Firebase auth with demo accounts');
    assert.ok(offlineAuthCode.includes('Offline login is unavailable for this account'), 'Unknown offline users must be rejected');
  });

  await t.test('2. Every supervisory portal login is free of demo autofill', () => {
    const loginPaths = [
      '../src/app/login/principal/page.tsx',
      '../src/app/login/executive/page.tsx',
      '../src/app/login/assistant-director/page.tsx',
      '../src/app/login/head-office/page.tsx',
    ];
    for (const relativePath of loginPaths) {
      const code = fs.readFileSync(path.resolve(__dirname, relativePath), 'utf8');
      assert.ok(!code.includes('Quick Demo Credentials Pill'), relativePath + ' must not render demo credential panel');
      assert.ok(!code.includes('Quick Fill'), relativePath + ' must not expose demo quick-fill action');
      assert.ok(!code.includes('Music@65117'), relativePath + ' must not expose demo password');
      assert.ok(!code.includes('Tejinder@12345'), relativePath + ' must not expose demo password');
    }
  });

  await t.test('3. Normal cached offline authentication remains available', () => {
    assert.ok(offlineAuthCode.includes('cacheOfflineUserCredentials'), 'Must retain caching for genuine users');
    assert.ok(offlineAuthCode.includes('hashPasswordWithSalt'), 'Must retain hashed offline credential verification');
    assert.ok(offlineAuthCode.includes('const userRecord = usersMap[normalizedEmail]'), 'Must verify only cached genuine users');
  });

  await t.test('8. Payment Gateway Self-Healing (No more 404 connection dropouts)', () => {
    const coupiServerCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/coupi-server.ts'), 'utf8');
    const configRouteCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/coupi/config/route.ts'), 'utf8');
    const portalCode = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/online-payment-portal.tsx'), 'utf8');

    // coupiServer must not default to dead port 34567
    assert.ok(!coupiServerCode.includes('http://127.0.0.1:34567'), 'Must not default to dead port 34567');

    // config route recognizes all cloud/internal domains
    assert.ok(configRouteCode.includes('firebaseapp.com'), 'Must recognize firebaseapp.com as internal');
    assert.ok(configRouteCode.includes('run.app'), 'Must recognize run.app as internal');

    // portal has built-in fallback recommendation
    assert.ok(portalCode.includes('Built-in Mode (Clear)'), 'Portal must support clearing to built-in mode');
  });

  await t.test('9. Sidebar supports Directorate Command Deck for all supervisory roles', () => {
    const sidebarCode = fs.readFileSync(path.resolve(__dirname, '../src/components/layout/sidebar.tsx'), 'utf8');
    assert.ok(sidebarCode.includes("tab: 'directorate'"), 'Executive menu must have directorate tab');
    assert.ok(sidebarCode.includes("tab=directorate"), 'Head office menu must have directorate tab');
    assert.ok(sidebarCode.includes("ASSISTANT DIRECTOR"), 'Must have dynamic role title for Assistant Director');
    assert.ok(sidebarCode.includes("SECRETARY EDUCATION"), 'Must have role title for Secretary Education');
  });
});
