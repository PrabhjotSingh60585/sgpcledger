const ts = require('typescript');
const path = require('path');

const targetFiles = [
  'src/lib/types.ts',
  'src/lib/granular-permissions.ts',
  'src/lib/executive-audit.ts',
  'src/lib/workflow-role-matrix.ts',
  'src/lib/api-auth.ts',
  'src/app/api/user-permissions/route.ts',
  'src/app/dashboard/user-management/permissions/[userId]/page.tsx',
  'src/app/dashboard/user-management/permissions/[userId]/permission-editor-client.tsx',
  'src/app/dashboard/user-management/columns.tsx',
  'src/app/dashboard/user-management/permissions-tab.tsx',
  'src/app/dashboard/salary/employees-tab.tsx',
  'src/components/verification/staff-verification-dashboard.tsx'
];

console.log('Validating full-screen permissions files:');

const configPath = ts.findConfigFile('./', ts.sys.fileExists, 'tsconfig.json');
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
const parsedCommandLine = ts.parseJsonConfigFileContent(
  configFile.config,
  ts.sys,
  path.dirname(configPath)
);

parsedCommandLine.options.noEmit = true;
parsedCommandLine.options.skipLibCheck = true;

const program = ts.createProgram(targetFiles, parsedCommandLine.options);
const diagnostics = ts.getPreEmitDiagnostics(program);

const filteredDiagnostics = diagnostics.filter(d => {
  if (!d.file) return false;
  const normalized = d.file.fileName.replace(/\\/g, '/');
  return targetFiles.some(tf => normalized.endsWith(tf));
});

if (filteredDiagnostics.length === 0) {
  console.log('✅ ALL 7 PERMISSION FILES COMPILED CLEANLY WITH 0 ERRORS!');
  process.exit(0);
} else {
  console.error(`❌ Found ${filteredDiagnostics.length} error(s) in targeted permission files:`);
  filteredDiagnostics.forEach(d => {
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
    const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
    console.error(`  ${d.file.fileName}:${line + 1}:${character + 1} - ${msg}`);
  });
  process.exit(1);
}
