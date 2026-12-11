/**
 * SGPC Ledger — Dependency Vulnerability Audit Gate
 * Blocks critical and unapproved high vulnerabilities and fails closed when
 * the npm audit report cannot be retrieved or parsed.
 */
const { execSync } = require('node:child_process');

const KNOWN_UPSTREAM_EXEMPTIONS = new Set([
  'GHSA-4r6h-8v6p-xvw6',
  'GHSA-5pgg-2g8v-p4x9',
  'GHSA-mrhx-c7xc-m3w5',
]);

function parseAuditOutput(output) {
  if (!output.trim()) {
    throw new Error('npm audit returned no output.');
  }

  let report;
  try {
    report = JSON.parse(output);
  } catch {
    throw new Error('npm audit returned invalid JSON.');
  }

  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    throw new Error('npm audit returned an invalid report.');
  }
  if (report.error) {
    const message = report.error.summary || report.error.message || 'npm audit reported an error.';
    throw new Error(message);
  }
  if (!report.vulnerabilities || typeof report.vulnerabilities !== 'object' || Array.isArray(report.vulnerabilities)) {
    throw new Error('npm audit report is missing its vulnerabilities object.');
  }

  return report;
}

function executeNpmAudit() {
  const env = { ...process.env };
  delete env.npm_config_allow_scripts;
  delete env.NPM_CONFIG_ALLOW_SCRIPTS;

  return execSync(
    `${process.platform === 'win32' ? 'npm.cmd' : 'npm'} audit --json --ignore-scripts`,
    { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env }
  );
}

function runAuditGate({ execute = executeNpmAudit, logger = console } = {}) {
  logger.log('Running Dependency Vulnerability Security Gate...');

  let auditOutput;
  try {
    auditOutput = execute();
  } catch (error) {
    auditOutput = error && typeof error === 'object' && 'stdout' in error
      ? String(error.stdout || '')
      : '';
    if (!auditOutput) {
      const message = error instanceof Error ? error.message : 'Unknown command error.';
      throw new Error(`npm audit failed before returning a report: ${message}`);
    }
  }

  const report = parseAuditOutput(String(auditOutput));
  let criticalCount = 0;
  let unapprovedHighCount = 0;
  const findings = [];

  for (const [packageName, vulnerability] of Object.entries(report.vulnerabilities)) {
    if (!vulnerability || typeof vulnerability !== 'object') {
      throw new Error(`npm audit returned invalid vulnerability data for ${packageName}.`);
    }

    if (vulnerability.severity === 'critical') {
      criticalCount++;
      findings.push(`[CRITICAL] Package: ${packageName}`);
    } else if (vulnerability.severity === 'high') {
      const advisories = Array.isArray(vulnerability.via)
        ? vulnerability.via.filter((entry) => entry && typeof entry === 'object')
        : [];
      const allAdvisoriesExempt = advisories.length > 0 && advisories.every((advisory) => {
        const advisoryId = typeof advisory.url === 'string' ? advisory.url.split('/').pop() : '';
        return KNOWN_UPSTREAM_EXEMPTIONS.has(advisoryId);
      });

      if (!allAdvisoriesExempt) {
        unapprovedHighCount++;
        findings.push(`[HIGH] Package: ${packageName}`);
      }
    }
  }

  logger.log(`Audit Summary: Critical: ${criticalCount}, Actionable High: ${unapprovedHighCount}`);
  if (findings.length > 0) {
    throw new Error(`Dependency audit failed:\n${findings.join('\n')}`);
  }

  logger.log('Dependency vulnerability audit gate passed.');
  return { criticalCount, unapprovedHighCount };
}

if (require.main === module) {
  try {
    runAuditGate();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown audit gate error.';
    console.error(`::error::${message}`);
    process.exitCode = 1;
  }
}

module.exports = { parseAuditOutput, runAuditGate };
