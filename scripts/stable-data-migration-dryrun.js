/**
 * SGPC Ledger — Non-Destructive Legacy Workflow Migration Dry-Run & Verifier
 * Classifies `workflow_submissions` vs `approval_requests` without mutating live data.
 */
const { createHash } = require('node:crypto');

function computeRecordDigest(rec) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        id: rec.id || rec.submissionId || '',
        branchId: rec.branchId || '',
        module: rec.module || '',
        amountPaise: Math.round(Number(rec.amount || 0) * 100),
        status: String(rec.status || '').toLowerCase(),
      })
    )
    .digest('hex');
}

function classifyMigrationDryRun(canonicalDocs = [], legacyDocs = []) {
  const canonicalById = new Map(canonicalDocs.map((d) => [d.id || d.submissionId, d]));
  const legacyById = new Map(legacyDocs.map((d) => [d.id || d.submissionId, d]));

  const summary = {
    canonical_only: [],
    legacy_only: [],
    exact_duplicate: [],
    conflicting_duplicate: [],
    totalCanonicalPaise: 0,
    totalLegacyOnlyPaise: 0,
  };

  for (const [id, cDoc] of canonicalById.entries()) {
    summary.totalCanonicalPaise += Math.round(Number(cDoc.amount || 0) * 100);
    if (!legacyById.has(id)) {
      summary.canonical_only.push(id);
    }
  }

  for (const [id, lDoc] of legacyById.entries()) {
    const cDoc = canonicalById.get(id);
    if (!cDoc) {
      summary.legacy_only.push(id);
      summary.totalLegacyOnlyPaise += Math.round(Number(lDoc.amount || 0) * 100);
    } else if (computeRecordDigest(cDoc) === computeRecordDigest(lDoc)) {
      summary.exact_duplicate.push(id);
    } else {
      summary.conflicting_duplicate.push({
        id,
        canonicalStatus: cDoc.status,
        legacyStatus: lDoc.status,
        canonicalPaise: Math.round(Number(cDoc.amount || 0) * 100),
        legacyPaise: Math.round(Number(lDoc.amount || 0) * 100),
      });
    }
  }

  return summary;
}

if (require.main === module) {
  const sampleCanonical = [
    { id: 'sub-1', branchId: 'br-1', module: 'Procurement', amount: 5000, status: 'pending_auditor' },
  ];
  const sampleLegacy = [
    { id: 'sub-1', branchId: 'br-1', module: 'Procurement', amount: 5000, status: 'pending_auditor' },
    { id: 'sub-2', branchId: 'br-1', module: 'Advance', amount: 2500, status: 'pending_branch_review' },
  ];
  console.log(JSON.stringify(classifyMigrationDryRun(sampleCanonical, sampleLegacy), null, 2));
}

module.exports = { classifyMigrationDryRun, computeRecordDigest };
