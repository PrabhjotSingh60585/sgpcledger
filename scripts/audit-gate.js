/**
 * SGPC Ledger — Dependency Vulnerability Audit Gate
 * Replaces loose `npm audit || true` with an intelligent, blocking gate.
 * Flags unapproved critical and high vulnerabilities while acknowledging
 * unfixable upstream vendor packages (e.g. SheetJS community xlsx).
 */
const { execSync } = require('node:child_process');

// Whitelisted unfixable upstream advisories that have no published npm patch
const KNOWN_UPSTREAM_EXEMPTIONS = new Set([
  'GHSA-4r6h-8v6p-xvw6', // sheetjs Prototype Pollution (no npm patch published)
  'GHSA-5pgg-2g8v-p4x9', // sheetjs ReDoS (no npm patch published)
  'GHSA-mrhx-c7xc-m3w5', // zod memory exhaustion on unbounded recursion (upstream v3)
]);

function runAuditGate() {
  console.log('Running Dependency Vulnerability Security Gate...');
  let auditOutput = '';
  try {
    auditOutput = execSync('npm audit --json', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (err) {
    // npm audit exits with non-zero when vulnerabilities exist
    auditOutput = err.stdout ? err.stdout.toString() : '';
  }

  if (!auditOutput) {
    console.error('::error::No npm audit output received. Failing closed (P0-014).');
    process.exit(1);
  }

  let report;
  try {
    report = JSON.parse(auditOutput);
  } catch (e) {
    console.error('::error::Could not parse npm audit JSON output. Failing closed (P0-014).\n', auditOutput.slice(0, 500));
    process.exit(1);
  }

  if (!report || typeof report !== 'object' || typeof report.vulnerabilities !== 'object') {
    console.error('::error::Malformed npm audit schema (missing vulnerabilities map). Failing closed.');
    process.exit(1);
  }

  const vulnerabilities = report.vulnerabilities;
  let criticalCount = 0;
  let unapprovedHighCount = 0;
  const criticalFindings = [];

  for (const [pkg, info] of Object.entries(vulnerabilities)) {
    const severity = info.severity;
    const via = Array.isArray(info.via) ? info.via : [];

    if (severity === 'critical') {
      criticalCount++;
      criticalFindings.push(`[CRITICAL] Package: ${pkg}`);
    } else if (severity === 'high') {
      const isExempt = via.some((v) => typeof v === 'object' && KNOWN_UPSTREAM_EXEMPTIONS.has(v.url?.split('/').pop()));
      if (!isExempt) {
        unapprovedHighCount++;
        criticalFindings.push(`[HIGH] Package: ${pkg}`);
      }
    }
  }

  console.log(`Audit Summary: Total packages analyzed. Critical: ${criticalCount}, Actionable High: ${unapprovedHighCount}`);

  // Fail closed whenever any unapproved critical or high vulnerability is detected
  if (criticalCount > 0 || unapprovedHighCount > 0) {
    console.error('::error::Dependency security gate failed due to unapproved critical/high vulnerabilities:');
    criticalFindings.forEach((f) => console.error(f));
    process.exit(1);
  }

  console.log('✔ Dependency vulnerability audit gate passed.');
}

if (require.main === module) {
  runAuditGate();
}

module.exports = { runAuditGate };
