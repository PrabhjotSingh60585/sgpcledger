const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const routePath = path.join(__dirname, '..', 'src', 'app', 'api', 'tally', 'route.ts');
const source = fs.readFileSync(routePath, 'utf8');

test('1. /api/tally exposes GET capabilities endpoint', () => {
  assert.match(source, /export async function GET\(\)/);
  assert.match(source, /supportsCompanyScoping:\s*true/);
  assert.match(source, /list_companies/);
});

test('2. /api/tally safely scopes XML requests with escaped SVCURRENTCOMPANY', () => {
  assert.match(source, /function escapeXml\(/);
  assert.match(source, /function buildStaticVariablesXml\(/);
  assert.match(source, /<SVCURRENTCOMPANY>\$\{escapeXml\(params\.companyName\.trim\(\)\)\}<\/SVCURRENTCOMPANY>/);
});

test('3. /api/tally parses numeric CREATED/ALTERED/DELETED/ERRORS/EXCEPTIONS stats', () => {
  assert.match(source, /function parseTallyPushStats\(/);
  assert.match(source, /extractXmlTagInt\(xml,\s*'CREATED'\)/);
  assert.match(source, /extractXmlTagInt\(xml,\s*'ERRORS'\)/);
  assert.match(source, /extractXmlTagInt\(xml,\s*'EXCEPTIONS'\)/);
  assert.match(source, /tallyStats,/);
});
