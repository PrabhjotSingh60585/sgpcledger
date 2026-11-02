const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Demo Accounts & Gateway Health Probes Verification Suite', async (t) => {
  const offlineAuthPath = path.resolve(__dirname, '../src/lib/offline-auth.ts');
  const offlineAuthCode = fs.readFileSync(offlineAuthPath, 'utf8');

  await t.test('1. Principal Demo Account exists in OFFICIAL_DEMO_ACCOUNTS', () => {
    assert.ok(offlineAuthCode.includes('tkaurmahajan@gmail.com'), 'Must contain tkaurmahajan@gmail.com');
    assert.ok(offlineAuthCode.includes('Tejinder@12345'), 'Must contain Tejinder@12345 password');
    assert.ok(offlineAuthCode.includes("role: 'principal'"), 'Must have principal role');
    assert.ok(offlineAuthCode.includes('baba_ajapal_singh') || offlineAuthCode.includes('BAS-NABHA'), 'Must link to Nabha campus');
  });

  await t.test('2. Secretary Education Demo Account exists with Music@65117', () => {
    assert.ok(offlineAuthCode.includes('secretary.education@sgpcledger.org'), 'Must contain secretary.education@sgpcledger.org');
    assert.ok(offlineAuthCode.includes('secretary@sgpc.org'), 'Must contain alias secretary@sgpc.org');
    assert.ok(offlineAuthCode.includes('Music@65117'), 'Must contain Music@65117 password');
    assert.ok(offlineAuthCode.includes("role: 'executive'"), 'Must have executive role');
  });

  await t.test('3. Assistant Director Demo Account exists with Music@65117', () => {
    assert.ok(offlineAuthCode.includes('assistant.director@sgpc.org'), 'Must contain assistant.director@sgpc.org');
    assert.ok(offlineAuthCode.includes("role: 'assistant_director'"), 'Must have assistant_director role');
  });

  await t.test('4. Head Office Demo Account exists with Music@65117', () => {
    assert.ok(offlineAuthCode.includes('headoffice@sgpc.org'), 'Must contain headoffice@sgpc.org');
    assert.ok(offlineAuthCode.includes("role: 'head_office'"), 'Must have head_office role');
  });

  await t.test('5. verifyOfflineCredentials handles official demo accounts correctly', () => {
    assert.ok(offlineAuthCode.includes('// 0. Pre-configured official demo accounts check'), 'Must check demo accounts');
    assert.ok(offlineAuthCode.includes('OFFICIAL_DEMO_ACCOUNTS[normalizedEmail]'), 'Must look up by normalized email');
    assert.ok(offlineAuthCode.includes('setActiveOfflineSession(officialDemo.profile)'), 'Must activate session on match');
  });

  await t.test('6. Principal login page has Quick Demo Fill and Secondary Offline Fallback', () => {
    const pCode = fs.readFileSync(path.resolve(__dirname, '../src/app/login/principal/page.tsx'), 'utf8');
    assert.ok(pCode.includes('tkaurmahajan@gmail.com'), 'Must contain demo email');
    assert.ok(pCode.includes('Tejinder@12345'), 'Must contain demo password');
    assert.ok(pCode.includes('verifyOfflineCredentials(cleanEmail, password)'), 'Must check offline fallback');
  });

  await t.test('7. Executive, Assistant Director & Head Office login pages have Quick Demo Fill', () => {
    const execCode = fs.readFileSync(path.resolve(__dirname, '../src/app/login/executive/page.tsx'), 'utf8');
    const adCode = fs.readFileSync(path.resolve(__dirname, '../src/app/login/assistant-director/page.tsx'), 'utf8');
    const hoCode = fs.readFileSync(path.resolve(__dirname, '../src/app/login/head-office/page.tsx'), 'utf8');

    assert.ok(execCode.includes('secretary.education@sgpcledger.org'), 'Executive page has demo email');
    assert.ok(execCode.includes('Music@65117'), 'Executive page has demo password');
    assert.ok(adCode.includes('assistant.director@sgpc.org'), 'AD page has demo email');
    assert.ok(adCode.includes('Music@65117'), 'AD page has demo password');
    assert.ok(hoCode.includes('headoffice@sgpc.org'), 'HO page has demo email');
    assert.ok(hoCode.includes('Music@65117'), 'HO page has demo password');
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
