const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('Branch Payment Gateway Setup in Setup Fee & 404 Health Check Fix', async (t) => {
  const feesHubCode = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/fees-hub.tsx'), 'utf8');
  const portalCode = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/online-payment-portal.tsx'), 'utf8');
  const configRouteCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/coupi/config/route.ts'), 'utf8');
  const coupiHealthCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/coupi/health/route.ts'), 'utf8');

  await t.test('1. fees-hub mounts OnlinePaymentPortal view="setup" in Stage 1 Setup Fee', () => {
    assert.ok(feesHubCode.includes('<OnlinePaymentPortal view="setup"'), 'Stage 1 setup must render OnlinePaymentPortal with view="setup"');
  });

  await t.test('2. fees-hub mounts OnlinePaymentPortal view="verification" in Stage 5 Payment Verification', () => {
    assert.ok(feesHubCode.includes('<OnlinePaymentPortal view="verification"'), 'Stage 5 verification must render OnlinePaymentPortal with view="verification"');
  });

  await t.test('3. OnlinePaymentPortal view-aware separation logic', () => {
    assert.ok(portalCode.includes('view === \'setup\''), 'Portal must contain view === setup conditional branch');
    assert.ok(portalCode.includes('view === \'verification\''), 'Portal must contain view === verification conditional branch');
    assert.ok(portalCode.includes('Stage 1: Branch Digital Payment Gateway'), 'Setup view must render Gateway Configuration');
    assert.ok(portalCode.includes('Digital Gateway Transactions &amp; Verification Desk'), 'Verification view must render Transactions Desk');
  });

  await t.test('4. coupi/config route handles health check without 404', () => {
    assert.ok(configRouteCode.includes('isInternalOrSelf'), 'Route must detect internal or self origin');
    assert.ok(configRouteCode.includes('probeEndpoints'), 'Route must probe valid health endpoints');
    assert.ok(configRouteCode.includes('/api/coupi/health'), 'Route must include /api/coupi/health in probe');
  });

  await t.test('5. /api/coupi/health endpoint exists and returns healthy status', () => {
    assert.ok(coupiHealthCode.includes('status: \'healthy\''), 'Coupi health route must return healthy');
    assert.ok(coupiHealthCode.includes('ok: true'), 'Coupi health route must return ok: true');
  });
});
