const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      results = results.concat(walk(fullPath));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

// 1. Audit Routes
const allAppFiles = walk(path.join(rootDir, 'src', 'app'));
const pageRoutes = allAppFiles
  .filter((f) => f.endsWith('page.tsx'))
  .map((f) => path.relative(path.join(rootDir, 'src', 'app'), f).replace(/\\/g, '/').replace(/\/page\.tsx$/, ''));
const apiRoutes = allAppFiles
  .filter((f) => f.endsWith('route.ts'))
  .map((f) => path.relative(path.join(rootDir, 'src', 'app'), f).replace(/\\/g, '/').replace(/\/route\.ts$/, ''));

// 2. Audit Existing Reports in report-registry.ts
const registryFile = path.join(rootDir, 'src', 'lib', 'report-designer', 'report-registry.ts');
let registeredReports = [];
if (fs.existsSync(registryFile)) {
  const content = fs.readFileSync(registryFile, 'utf8');
  const regex = /id:\s*['"]([a-zA-Z0-9_-]+)['"],\s*moduleId:\s*['"]([a-zA-Z0-9_-]+)['"]/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    registeredReports.push({ id: match[1], moduleId: match[2] });
  }
}

// 3. Audit Existing /dashboard/reports subdirectories
const reportsDir = path.join(rootDir, 'src', 'app', 'dashboard', 'reports');
const existingReportPages = fs.existsSync(reportsDir)
  ? fs
      .readdirSync(reportsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  : [];

// 4. Audit Firestore Collections in Data Context and Types
const dataContextFile = path.join(rootDir, 'src', 'context', 'data-context.tsx');
let collections = new Set();
if (fs.existsSync(dataContextFile)) {
  const content = fs.readFileSync(dataContextFile, 'utf8');
  const colMatches = content.match(/collection\(['"]([a-zA-Z0-9_-]+)['"]\)/g) || [];
  for (const m of colMatches) {
    const name = m.replace(/collection\(['"]/, '').replace(/['"]\)/, '');
    collections.add(name);
  }
}

const auditSummary = {
  totalPageRoutes: pageRoutes.length,
  totalApiRoutes: apiRoutes.length,
  totalCombinedRoutes: pageRoutes.length + apiRoutes.length,
  pageRoutesSample: pageRoutes.slice(0, 20),
  registeredReportsCount: registeredReports.length,
  registeredReports,
  existingReportPagesCount: existingReportPages.length,
  existingReportPages,
  firestoreCollections: Array.from(collections).sort(),
};

fs.writeFileSync(
  path.join(__dirname, 'reports-audit-summary.json'),
  JSON.stringify(auditSummary, null, 2),
  'utf8'
);

console.log('=== SGPC LEDGER REPOSITORY REPORT AUDIT SUMMARY ===');
console.log('Total Page Routes:', pageRoutes.length);
console.log('Total API Routes:', apiRoutes.length);
console.log('Total Combined Routes:', pageRoutes.length + apiRoutes.length);
console.log('Currently Registered Reports in report-registry.ts:', registeredReports.length);
console.log('Currently Implemented Subpages in /dashboard/reports:', existingReportPages.length);
console.log('Discovered Firestore Collections in Data Context:', collections.size);
