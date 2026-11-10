const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadSettingsModule() {
  const absolutePath = path.resolve(__dirname, '..', 'src/lib/salary-pdf-settings.ts');
  const sourceCode = fs.readFileSync(absolutePath, 'utf8');
  const output = ts.transpileModule(sourceCode, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(output, absolutePath);
  return loaded.exports;
}

const {
  DEFAULT_SALARY_PDF_LAYOUT,
  getSalaryPdfDensityScale,
  normalizeSalaryPdfLayoutSettings,
} = loadSettingsModule();

test('salary PDF preferences accept only supported page sizes and density choices', () => {
  assert.deepEqual(normalizeSalaryPdfLayoutSettings({ pageSize: 'a4', density: 'large' }), {
    pageSize: 'a4',
    density: 'large',
  });
  assert.deepEqual(normalizeSalaryPdfLayoutSettings({ pageSize: 'letter', density: 'tiny' }), DEFAULT_SALARY_PDF_LAYOUT);
  assert.deepEqual(normalizeSalaryPdfLayoutSettings(null), DEFAULT_SALARY_PDF_LAYOUT);
});

test('salary PDF density options map to predictable table scaling', () => {
  assert.equal(getSalaryPdfDensityScale('compact'), 0.85);
  assert.equal(getSalaryPdfDensityScale('standard'), 1);
  assert.equal(getSalaryPdfDensityScale('large'), 1.15);
});

test('draft and consolidated salary PDFs use the shared saved page and density preferences', () => {
  const root = path.resolve(__dirname, '..');
  const draftTab = fs.readFileSync(path.join(root, 'src/app/dashboard/salary/drafts-tab.tsx'), 'utf8');
  const registerExporter = fs.readFileSync(path.join(root, 'src/lib/salary-export-helpers.ts'), 'utf8');

  assert.match(draftTab, /Salary PDF Formatting/);
  assert.match(draftTab, /saveSalaryPdfLayoutSettings\(pdfLayoutSettings\)/);
  assert.match(draftTab, /format: currentLayout\.pageSize/);
  assert.match(registerExporter, /format: layoutSettings\.pageSize/);
  assert.match(registerExporter, /const effectiveFontSize = userPdfSettings\?\.fontSize \|\| 7 \* densityScale/);
  assert.match(registerExporter, /fontSize: effectiveFontSize/);
  assert.match(registerExporter, /fontSize: 9 \* densityScale/);
});
