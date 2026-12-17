const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function readRepo(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Sidebar removes standalone Branch Approvals and Procurement Market slides while keeping Dashboard approvals', () => {
  const sidebar = readRepo('src/components/layout/sidebar.tsx');
  assert.equal(sidebar.includes("label: isPunjabi ? 'ਮਨਜ਼ੂਰੀਆਂ' : 'APPROVALS'"), false);
  assert.equal(sidebar.includes("label: isPunjabi ? 'ਖਰੀਦ ਮੰਡੀ' : 'PROCUREMENT MARKET'"), false);

  const dashPage = readRepo('src/app/dashboard/page.tsx');
  assert.equal(dashPage.includes('approvals'), true);
});

test('Demand & Quotations (MarketClient) is embedded inside Purchase Management', () => {
  const billMgmt = readRepo('src/app/dashboard/bill-management/bill-management-client.tsx');
  assert.equal(billMgmt.includes('MarketClient'), true);
  assert.equal(billMgmt.includes('demand-quotations'), true);
  assert.equal(billMgmt.includes('Demand &amp; Quotations'), true);
});

test('Market & Price Firewall uses real PO/Bill orders instead of hardcoded demo rates', () => {
  const marketTab = readRepo('src/app/dashboard/bill-management/market-intelligence-tab.tsx');
  assert.equal(marketTab.includes('realOrderItems'), true);
  assert.equal(marketTab.includes('Load from Real Order (PO / Bill)'), true);
  assert.equal(marketTab.includes('useState(340)'), false);
  assert.equal(marketTab.includes('useState<number>(265)'), false);

  const marketApi = readRepo('src/app/api/procurement/market-rate/route.ts');
  assert.equal(marketApi.includes('fetchPublicOnlineShopOffers'), true);
  assert.equal(marketApi.includes('liveShopStatus'), true);
  assert.equal(marketApi.includes('SERPAPI_API_KEY'), true);
});
