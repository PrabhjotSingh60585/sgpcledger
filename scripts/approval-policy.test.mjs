import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync('src/lib/approval-policy.ts', 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const exports = {};
new Function('exports', compiled)(exports);

test('shared threshold policy routes 4,999 / 5,000 / 5,001 consistently', () => {
  assert.deepEqual(exports.getApprovalPolicy('purchase bill', 4999).requiredStages, ['principal', 'auditor']);
  assert.deepEqual(exports.getApprovalPolicy('purchase bill', 5000).requiredStages, ['principal', 'auditor', 'secretary_education']);
  assert.deepEqual(exports.getApprovalPolicy('expenditure permission', 5001).requiredStages, ['principal', 'auditor', 'secretary_education']);
  assert.deepEqual(exports.getApprovalPolicy('bill', 4999).requiredStages, ['principal', 'auditor']);
  assert.deepEqual(exports.getApprovalPolicy('bill', 5000).requiredStages, ['principal', 'auditor', 'secretary_education']);
  assert.deepEqual(exports.getApprovalPolicy('bills', 5001).requiredStages, ['principal', 'auditor', 'secretary_education']);
});

test('mandatory salary and budget policies do not depend on amount', () => {
  assert.deepEqual(exports.getApprovalPolicy('monthly salary', 4999).requiredStages, ['principal', 'auditor', 'secretary_education']);
  assert.deepEqual(exports.getApprovalPolicy('annual budget', 0).requiredStages, ['principal', 'auditor', 'secretary_education']);
});

test('unknown module defaults to the higher sanction path', () => {
  assert.deepEqual(exports.getApprovalPolicy('future module', 1).requiredStages, ['principal', 'auditor', 'secretary_education']);
});
