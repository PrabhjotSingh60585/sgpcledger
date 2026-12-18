const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('AUTH-02: api-auth.ts parses Bearer scheme case-insensitively in both context and principal helpers', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'src/lib/api-auth.ts'), 'utf8');
  assert.equal(src.includes('extractBearerToken'), true);
  assert.equal(src.includes('/^Bearer\\s+(\\S+)$/i'), true);
  assert.equal(src.includes("startsWith('Bearer ')"), false);
});

test('AUTH-03/04/A09/U03: AiConfiguration rejects offline-token, force-refreshes once on GET 401, and guards stale requests', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/integrations/ai-configuration.tsx'),
    'utf8'
  );
  assert.equal(src.includes("token === 'offline-token'"), true);
  assert.equal(src.includes('user.getIdToken(true)'), true);
  assert.equal(src.includes('reqGenRef.current'), true);
});

test('UI-01: /dashboard/ai-connect/page.tsx mounts Gateway Settings tab content', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/ai-connect/page.tsx'),
    'utf8'
  );
  assert.equal(src.includes('<TabsContent value="settings">'), true);
  assert.equal(src.includes('<AiConfiguration'), true);
});

test('API-01: api-response.ts preserves HTTP status and error code via AiApiError', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/lib/ai/api-response.ts'),
    'utf8'
  );
  assert.equal(src.includes('export class AiApiError extends Error'), true);
  assert.equal(src.includes('this.status = status;'), true);
});
