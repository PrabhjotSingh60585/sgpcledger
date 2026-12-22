import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_FUNCTION_REGISTRY,
  functionsForPortal,
} from '../src/lib/ai/function-registry.ts';
import { describeGatewayHttpError } from '../src/lib/ai/gateway-client.ts';

test('AI_FUNCTION_REGISTRY has 17 functions and no stale /dashboard/accounting-integration route', () => {
  assert.equal(AI_FUNCTION_REGISTRY.length, 17);
  assert.equal(
    AI_FUNCTION_REGISTRY.some((f) => f.targetRoute === '/dashboard/accounting-integration'),
    false
  );
  const tally = AI_FUNCTION_REGISTRY.find((f) => f.id === 'suggestLedgerMapping');
  assert.equal(tally?.targetRoute, '/dashboard/accounts?section=tally');
});

test('functionsForPortal strictly enforces Admin/Auditor-only AI functions', () => {
  const branchFns = functionsForPortal('branch').map((f) => f.id);
  assert.equal(branchFns.includes('compareBranches'), false);
  assert.equal(branchFns.includes('explainSecurityAnomalies'), false);
  assert.equal(branchFns.includes('analyseStudentAdmissions'), true);

  const studentFns = functionsForPortal('student');
  assert.equal(studentFns.length, 0);

  const adminFns = functionsForPortal('admin').map((f) => f.id);
  assert.equal(adminFns.includes('compareBranches'), true);
  assert.equal(adminFns.includes('explainSecurityAnomalies'), true);
});

test('describeGatewayHttpError includes redacted upstream error detail cleanly', () => {
  const msg = describeGatewayHttpError(
    403,
    'corr-123',
    'customer_verification_required: Please add credits for user@example.com'
  );
  assert.match(msg, /HTTP 403:/);
  assert.match(msg, /customer_verification_required/);
  assert.match(msg, /\[email removed\]/);
  assert.doesNotMatch(msg, /user@example\.com/);
  assert.match(msg, /\[corr-123\]/);
});
