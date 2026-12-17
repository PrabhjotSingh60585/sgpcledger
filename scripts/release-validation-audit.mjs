import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import ts from 'typescript';

function loadTypeScriptModule(relPath) {
  const fullPath = path.join(process.cwd(), relPath);
  const compiled = ts.transpileModule(fs.readFileSync(fullPath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const releaseValidation = loadTypeScriptModule('src/lib/release-validation.ts');

const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
const ota = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'version.json'), 'utf8'));

const versions = Array.from(new Set([pkg.version, ota.version].filter(Boolean)));
const msiCandidates = versions.flatMap((v) => [
  path.join(process.cwd(), 'assets', `SGPC-Ledger-${v}-x64.msi`),
  path.join(process.cwd(), 'dist', `SGPC Ledger-${v}-x64.msi`),
  path.join(process.cwd(), 'dist', `SGPC-Ledger-${v}-x64.msi`),
  path.join(process.cwd(), 'dist', 'installer', `SGPC-Ledger-${v}-x64.msi`),
]);
const msiPath = msiCandidates.find((candidate) => fs.existsSync(candidate)) || null;
let msiSizeBytes = 0;
let msiSha256 = null;
if (msiPath) {
  const buffer = fs.readFileSync(msiPath);
  msiSizeBytes = buffer.length;
  msiSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
}

const automatedEvidence = process.argv.includes('--verified-automated');
const gates = releaseValidation.validateRelease({
  packageVersion: pkg.version,
  otaVersion: ota.version,
  otaBuildNumber: ota.buildNumber,
  packageName: pkg.name,
  msiPath,
  msiExists: Boolean(msiPath),
  msiSizeBytes,
  msiSha256,
  typecheckPassed: automatedEvidence || process.env.RELEASE_TYPECHECK_PASSED === '1',
  regressionTestsPassed: automatedEvidence || process.env.RELEASE_REGRESSION_PASSED === '1',
  securityTestsPassed: automatedEvidence || process.env.RELEASE_SECURITY_PASSED === '1',
  developerCannotApprove: automatedEvidence || process.env.RELEASE_DEVELOPER_BOUNDARY_PASSED === '1',
  windowsCleanInstallTested: process.env.RELEASE_WINDOWS_CLEAN_INSTALL === '1',
  windowsUpgradeTested: process.env.RELEASE_WINDOWS_UPGRADE === '1',
  pilotInstitutionTested: process.env.RELEASE_PILOT_PASSED === '1',
});

const summary = releaseValidation.releaseValidationSummary(gates);
console.log(JSON.stringify({ packageVersion: pkg.version, otaVersion: ota.version, msiPath, msiSizeBytes, msiSha256, summary, gates }, null, 2));

if (summary.blocked) process.exitCode = 1;
