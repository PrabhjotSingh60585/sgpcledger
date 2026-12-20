import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('Vercel AI Gateway core modules exist with clean separation', () => {
  for (const rel of [
    'src/lib/ai/gateway-client.ts',
    'src/lib/ai/gateway-policy.ts',
    'src/lib/ai/gateway-desktop.ts',
    'src/app/api/ai/gateway/route.ts',
    'src/app/dashboard/ai-connect/page.tsx',
  ]) {
    assert.ok(fs.existsSync(path.join(root, rel)), `Missing ${rel}`);
  }
});

test('gateway-client supports AI_GATEWAY_API_KEY, OIDC, PII redaction, and HTTP hints', () => {
  const src = fs.readFileSync(path.join(root, 'src/lib/ai/gateway-client.ts'), 'utf8');
  assert.match(src, /https:\/\/ai-gateway\.vercel\.sh\/v1/);
  assert.match(src, /AI_GATEWAY_API_KEY/);
  assert.match(src, /VERCEL_OIDC_TOKEN/);
  assert.match(src, /redactSensitiveText/);
  assert.match(src, /Insufficient Vercel AI Gateway credits/);
  assert.match(src, /Invalid or expired AI_GATEWAY_API_KEY/);
});

test('AI Connect Centre page uses unified /api/ai/gateway and Branch UI tabs', () => {
  const page = fs.readFileSync(path.join(root, 'src/app/dashboard/ai-connect/page.tsx'), 'utf8');
  assert.match(page, /\/api\/ai\/gateway/);
  assert.match(page, /Firebase Session/);
  assert.match(page, /Firestore Policy/);
  assert.match(page, /Vercel AI Gateway/);
  assert.match(page, /bg-muted p-1/);
});
