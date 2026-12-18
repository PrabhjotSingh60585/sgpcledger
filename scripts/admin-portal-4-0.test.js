import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('AD34 & AD35: Branch unlock key fails closed without Firestore and never trusts localStorage or static master passkeys', () => {
  const unlockSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/branch-unlock-key.ts'), 'utf8');
  const directFn = unlockSrc.slice(
    unlockSrc.indexOf('export async function isBranchDirectlyUnlocked'),
    unlockSrc.indexOf('export function getLocalBranchUnlockKey')
  );
  assert.doesNotMatch(directFn, /localStorage\.getItem/);
  assert.match(directFn, /!cleanBranchId \|\| !db/);

  const verifyFn = unlockSrc.slice(
    unlockSrc.indexOf('export async function verifyBranchUnlockKey'),
    unlockSrc.indexOf('export function generateSuggestedBranchKey')
  );
  assert.doesNotMatch(verifyFn, /MASTER_FALLBACK_PASSKEYS/);
  assert.match(verifyFn, /!cleanBranchId \|\| !db/);
});

test('AD08, AD09 & AD13: Multi-branch approvals enforce exclusive Admin stage and reject synthesized orphan records', async () => {
  const approvalsSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/admin-multi-branch-approvals.tsx'), 'utf8');
  const myQueueBlock = approvalsSrc.slice(
    approvalsSrc.indexOf('const myQueueRequests'),
    approvalsSrc.indexOf('const pendingInstitutionRequests')
  );
  assert.doesNotMatch(myQueueBlock, /status === 'submitted'/);
  assert.match(myQueueBlock, /isAdminPending/);
  const { isAdminPending, reviewCategory, isReturned } = await import('../src/lib/admin-review-queue.ts');
  const request = { id: '1', branchId: 'a', status: 'Pending', requestedBy: 'maker' };
  for (const approvalStage of ['principal','secretary_education','rejected',undefined]) {
    assert.equal(isAdminPending({ ...request, approvalStage }, 'reviewer'), false);
  }
  assert.equal(isAdminPending({ ...request, approvalStage: 'admin' }, 'maker'), false);
  assert.equal(isAdminPending({ ...request, approvalStage: 'admin' }, 'reviewer'), true);
  assert.equal(isAdminPending({ ...request, approvalStage: 'principal', status: 'pending_auditor' }, 'reviewer'), false);
  assert.equal(isReturned({ status: 'Sent Back' }), true);
  for (const [module, expected] of Object.entries({ Salary: 'salary', Advance: 'advances', Budget: 'other', Procurement: 'bills', Expenditure: 'bills' })) {
    assert.equal(reviewCategory({ module }), expected);
  }

  const execBlock = approvalsSrc.slice(
    approvalsSrc.indexOf('const handleExecuteAction'),
    approvalsSrc.indexOf('const handleExecuteAction') + 700
  );
  assert.match(execBlock, /Source record has no registered approval workflow/);
  assert.doesNotMatch(execBlock, /updateSalaryStatus\(/);
  assert.doesNotMatch(execBlock, /updateAdvance\(/);

  const unpaidBlock = approvalsSrc.slice(
    approvalsSrc.indexOf('const approvedUnpaidRequests'),
    approvalsSrc.indexOf('const disbursementRequests')
  );
  assert.doesNotMatch(unpaidBlock, /!disb \|\|/);
});

test('AD02, AD05, AD25 & AD26: Auditor centre scopes listeners, avoids zero=Healthy, and internal-audit-engine blocks unearned BRS scores', () => {
  const auditorSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/auditor-control-centre-view.tsx'), 'utf8');
  assert.match(auditorSrc, /where\(branchField, '==', selectedBranchFilter\)/);
  assert.doesNotMatch(auditorSrc, /babaajapalsingh@gmail\.com/);
  assert.match(auditorSrc, /totalSourceRecords === 0 \? 0/);
  assert.match(auditorSrc, /totalSourceRecords === 0 \? 'Attention'/);

  const auditEngine = fs.readFileSync(path.join(process.cwd(), 'src/lib/internal-audit-engine.ts'), 'utf8');
  assert.doesNotMatch(auditEngine, /bankReconPct = 50/);
  assert.doesNotMatch(auditEngine, /bankScore = 7/);
  assert.match(auditEngine, /statement import missing/);
});

test('AD23 & AD24: Audit objections use append-only arrayUnion, require remarks before resolution, and preserve certificate history on reopen', () => {
  const objSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/audit/audit-objections-desk.tsx'), 'utf8');
  assert.match(objSrc, /arrayUnion\(newResponse\)/);
  assert.match(objSrc, /resolutionCertificateHistory = arrayUnion/);
  assert.doesNotMatch(objSrc, /Satisfactory documentary compliance verified and accepted\./);
});
