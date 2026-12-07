const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = relativePath => fs.readFileSync(path.resolve(__dirname, '..', relativePath), 'utf8');

test('NVIDIA gateway is server-only, fail-closed, and requires explicit fallback consent', () => {
  const gateway = read('src/lib/ai/gateway.server.ts');
  const provider = read('src/lib/ai/providers/nvidia.ts');
  assert.match(gateway, /^import 'server-only';/);
  assert.match(gateway, /process\.env\.AI_ENABLED !== 'true'/);
  assert.match(gateway, /allowFallback && !confidential/);
  assert.match(gateway, /AI_FALLBACK_PROVIDERS/);
  assert.match(provider, /https:\/\/integrate\.api\.nvidia\.com\/v1/);
  assert.match(provider, /process\.env\.NVIDIA_API_KEY/);
  assert.match(provider, /process\.env\.NVIDIA_MODEL/);
});

test('document text scan verifies a management principal and its branch before gateway use', () => {
  const route = read('src/app/api/scan-bill/route.ts');
  assert.match(route, /getRequestPrincipal\(req\)/);
  assert.match(route, /!principal\.isManagement/);
  assert.match(route, /principal\.isBranch && requestedBranch/);
  assert.match(route, /createAICompletion\(/);
  assert.doesNotMatch(route, /pollinations\.ai|free-unlimited-fallback/i);
});

test('requisition OCR requires authentication and never fabricates signature evidence', () => {
  const route = read('src/app/api/requisition-ocr/route.ts');
  assert.match(route, /getRequestPrincipal\(req\)/);
  assert.match(route, /!principal\.isManagement/);
  assert.match(route, /createAICompletion\(/);
  assert.doesNotMatch(route, /Pollinations|HeuristicFallback|principalSigned:\s*true/i);
});

test('client document scanner sends a Firebase token and deterministic Copilot remains available', () => {
  const scanner = read('src/lib/ai/document-scan.ts');
  const copilot = read('src/app/api/desktop-copilot/route.ts');
  assert.match(scanner, /Authorization: `Bearer \$\{token\}`/);
  assert.match(copilot, /createAICompletion\(/);
  assert.match(copilot, /buildDeterministicCopilotReply/);
});
