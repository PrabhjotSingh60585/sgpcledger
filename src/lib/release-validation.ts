export type ReleaseGateStatus = 'PASS' | 'PASS_AUTOMATED' | 'NOT_RUN' | 'BLOCKER';

export interface ReleaseGate {
  id: string;
  title: string;
  status: ReleaseGateStatus;
  detail: string;
  evidence?: string[];
}

export interface ReleaseValidationInput {
  packageVersion: string;
  otaVersion?: string | null;
  otaBuildNumber?: string | null;
  packageName?: string | null;
  msiPath?: string | null;
  msiExists?: boolean;
  msiSizeBytes?: number;
  msiSha256?: string | null;
  typecheckPassed: boolean;
  regressionTestsPassed: boolean;
  securityTestsPassed: boolean;
  developerCannotApprove: boolean;
  windowsCleanInstallTested: boolean;
  windowsUpgradeTested: boolean;
  pilotInstitutionTested: boolean;
}

export function validateRelease(input: ReleaseValidationInput): ReleaseGate[] {
  const gates: ReleaseGate[] = [];
  gates.push({
    id: 'G10-version',
    title: 'Public/internal release identity',
    status: input.otaVersion === input.packageVersion ? 'PASS' : 'BLOCKER',
    detail: input.otaVersion === input.packageVersion
      ? `OTA and package versions match (${input.packageVersion}).`
      : `OTA/package mismatch: OTA=${input.otaVersion || 'missing'}, package=${input.packageVersion}.`,
  });
  gates.push({
    id: 'G10-typecheck',
    title: 'TypeScript release build',
    status: input.typecheckPassed ? 'PASS' : 'BLOCKER',
    detail: input.typecheckPassed ? 'TypeScript no-emit check passed.' : 'TypeScript no-emit check failed.',
  });
  gates.push({
    id: 'G10-regression',
    title: 'Regression suite',
    status: input.regressionTestsPassed ? 'PASS_AUTOMATED' : 'BLOCKER',
    detail: input.regressionTestsPassed ? 'Automated regression suite passed.' : 'Automated regression suite not passing.',
  });
  gates.push({
    id: 'G10-security',
    title: 'Branch, RBAC and approval boundaries',
    status: input.securityTestsPassed && input.developerCannotApprove ? 'PASS' : 'BLOCKER',
    detail: input.securityTestsPassed && input.developerCannotApprove
      ? 'Security tests pass and developer operational approval is isolated.'
      : 'Security or developer approval boundary validation failed.',
  });
  gates.push({
    id: 'G11-msi-artifact',
    title: 'Windows MSI artifact',
    status: input.msiExists && input.msiSizeBytes && input.msiSizeBytes > 1000000 && input.msiSha256
      ? 'PASS_AUTOMATED'
      : 'NOT_RUN',
    detail: input.msiExists
      ? `MSI present (${input.msiSizeBytes?.toLocaleString('en-IN')} bytes) at ${input.msiPath || 'unknown path'}; hash=${input.msiSha256 || 'missing'}.`
      : 'No current MSI artifact was found. A clean rebuild/validation is required.',
  });
  gates.push({
    id: 'G11-windows-runtime',
    title: 'Windows clean install and upgrade',
    status: input.windowsCleanInstallTested && input.windowsUpgradeTested ? 'PASS' : 'NOT_RUN',
    detail: input.windowsCleanInstallTested && input.windowsUpgradeTested
      ? 'Windows clean-install and upgrade runtime checks passed.'
      : 'Interactive Windows clean-install/upgrade runtime evidence is pending.',
  });
  gates.push({
    id: 'G12-pilot',
    title: 'Institutional pilot validation',
    status: input.pilotInstitutionTested ? 'PASS' : 'NOT_RUN',
    detail: input.pilotInstitutionTested
      ? 'Institutional pilot validation passed.'
      : 'Live institutional pilot, export-file parity and role walkthrough evidence remain pending.',
  });
  return gates;
}

export function releaseValidationSummary(gates: ReleaseGate[]): {
  blocked: boolean;
  automatedPasses: number;
  blockers: ReleaseGate[];
  notRun: ReleaseGate[];
} {
  const blockers = gates.filter((gate) => gate.status === 'BLOCKER');
  const notRun = gates.filter((gate) => gate.status === 'NOT_RUN');
  const automatedPasses = gates.filter((gate) => gate.status === 'PASS' || gate.status === 'PASS_AUTOMATED').length;
  return { blocked: blockers.length > 0, automatedPasses, blockers, notRun };
}
