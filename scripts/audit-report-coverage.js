#!/usr/bin/env node
/**
 * Source-level report coverage audit.
 *
 * It deliberately does not execute report pages or pretend that registry sample data is live.
 * The output distinguishes registry definitions from route-level export implementations.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = process.cwd();
const routeRoot = path.join(root, 'src/app/dashboard');
const registryPath = path.join(root, 'src/lib/report-designer/report-registry.ts');
const feeDatasetPath = path.join(root, 'src/lib/fee-reports-dataset.ts');

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && !['node_modules', '.next', 'api'].includes(entry.name)) return walk(full);
    return entry.isFile() && /page\.(tsx|ts|jsx|js)$/.test(entry.name) ? [full] : [];
  });
}
function read(file) { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } }
function routeFor(file) {
  return '/' + path.relative(path.join(root, 'src/app'), file).replace(/\\/g, '/').replace(/\/page\.(tsx|ts|jsx|js)$/, '').replace(/\/\(.*?\)/g, '');
}
function countMatches(text, regex) { return (text.match(regex) || []).length; }

const registry = read(registryPath);
const feeDataset = read(feeDatasetPath);
const pages = walk(routeRoot);
const routeRows = pages.map((file) => {
  const source = read(file);
  const relative = path.relative(root, file).replace(/\\/g, '/');
  const pdf = /handleExportPdf|downloadCustomPdfFile|generateCustomPdf|downloadPdfReport|\.save\(/i.test(source) || /export\w+WithDesigner\('pdf'\)/i.test(source);
  const excel = /handleExportExcel|downloadCustomExcelFile|generateCustomExcel|downloadExcelReport|writeFile\(/i.test(source) || /export\w+WithDesigner\('excel'\)/i.test(source);
  const sharedDesigner = /getReportTemplate|getReportDefinition|downloadCustomPdfFile|downloadCustomExcelFile|generateCustomPdf|generateCustomExcel|exportLiveReportWithDesigner/.test(source);
  const usesSampleData = /reportDef\.sampleData|sampleData/.test(source);
  const usesLiveContext = /useData\(|useCollection\(|getDocs\(|collection\(|fetch\(|onSnapshot\(|useQuery\(/.test(source);
  const operational = pdf || excel;
  let status = 'page-without-detected-export';
  if (operational && sharedDesigner && usesLiveContext) status = 'candidate-live-and-customized-review-required';
  else if (operational && sharedDesigner) status = usesSampleData ? 'designer-preview-or-sample-data-review-required' : 'shared-designer-export-live-data-unverified';
  else if (operational && usesLiveContext) status = 'live-data-export-without-shared-designer-detected';
  else if (operational) status = 'export-detected-data-source-and-customization-unverified';
  return { route: routeFor(file), file: relative, pdf, excel, sharedDesigner, usesLiveContext, usesSampleData, status };
}).sort((a,b) => a.route.localeCompare(b.route));

const registeredReports = countMatches(registry, /^\s*id:\s*['"`][^'"`]+['"`],/gm);
const feeReportIds = countMatches(feeDataset, /^\s*id:\s*['"`][^'"`]+['"`],/gm);
const outputDir = path.join(root, 'reports');
fs.mkdirSync(outputDir, { recursive: true });
const headers = ['route','file','pdf','excel','sharedDesigner','usesLiveContext','usesSampleData','status'];
const csv = [headers.join(','), ...routeRows.map(row => headers.map(key => {
  const value = String(row[key] ?? '');
  return /[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}).join(','))].join('\n') + '\n';
fs.writeFileSync(path.join(outputDir, 'report-export-coverage.csv'), csv);
const summary = {
  generatedAt: new Date().toISOString(),
  scope: 'Static source scan only; not runtime proof and not a guarantee that an export contains correct live data.',
  registryIdLiteralCount: registeredReports,
  feeDatasetIdLiteralCount: feeReportIds,
  dashboardReportPagesScanned: routeRows.length,
  pagesWithPdfExportDetected: routeRows.filter(r => r.pdf).length,
  pagesWithExcelExportDetected: routeRows.filter(r => r.excel).length,
  pagesWithBothFormatsDetected: routeRows.filter(r => r.pdf && r.excel).length,
  pagesUsingSharedDesignerDetected: routeRows.filter(r => r.sharedDesigner).length,
  pagesWithLiveDataPatternDetected: routeRows.filter(r => r.usesLiveContext).length,
  pagesWithSampleDataPatternDetected: routeRows.filter(r => r.usesSampleData).length,
  statusCounts: routeRows.reduce((acc, row) => (acc[row.status] = (acc[row.status] || 0) + 1, acc), {}),
  routes: routeRows
};
fs.writeFileSync(path.join(outputDir, 'report-export-coverage.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('SGPC Ledger report export coverage audit');
console.log(JSON.stringify({
  registryIdLiteralCount: summary.registryIdLiteralCount,
  feeDatasetIdLiteralCount: summary.feeDatasetIdLiteralCount,
  dashboardReportPagesScanned: summary.dashboardReportPagesScanned,
  pagesWithPdfExportDetected: summary.pagesWithPdfExportDetected,
  pagesWithExcelExportDetected: summary.pagesWithExcelExportDetected,
  pagesUsingSharedDesignerDetected: summary.pagesUsingSharedDesignerDetected,
  csv: 'reports/report-export-coverage.csv',
  json: 'reports/report-export-coverage.json'
}, null, 2));
