const fs = require('fs');
const ts = require('typescript');

const files = [
  'src/lib/staff-signup-codes.ts',
  'src/app/api/auth/staff-signup/route.ts',
  'src/components/staff-documents/download-signup-codes-dialog.tsx'
];

console.log('Validating TypeScript files:', files);

const configFile = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
const parsedConfig = ts.parseJsonConfigFileContent(
  configFile.config,
  ts.sys,
  '.'
);

const program = ts.createProgram(files, {
  ...parsedConfig.options,
  noEmit: true
});

const diagnostics = ts.getPreEmitDiagnostics(program).filter(d => {
  if (!d.file) return false;
  return files.some(f => d.file.fileName.replace(/\\/g, '/').includes(f));
});

if (diagnostics.length === 0) {
  console.log('✅ ALL VERIFIED FILES PASSED TYPE CHECK WITH 0 ERRORS!');
} else {
  console.log(`❌ Found ${diagnostics.length} errors:`);
  diagnostics.forEach(d => {
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
    const message = ts.flattenDiagnosticMessageText(d.messageText, '\n');
    console.log(`${d.file.fileName} (${line + 1},${character + 1}): ${message}`);
  });
  process.exit(1);
}
