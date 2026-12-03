const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const relative = (file) => path.relative(root, file).split(path.sep).join('/');

function localModule(from, name) {
  const base = name.startsWith('@/') ? path.join(src, name.slice(2))
    : name.startsWith('.') ? path.resolve(path.dirname(from), name) : undefined;
  if (!base) return undefined;
  return [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]
    .find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
}

const modules = new Map();
function loadTs(filePath) {
  const file = path.resolve(root, filePath);
  if (modules.has(file)) return modules.get(file).exports;
  if (path.extname(file) === '.json') return require(file);
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText.replace(/\bimport\.meta\.url\b/g, JSON.stringify(require('node:url').pathToFileURL(file).href));
  const instance = { exports: {} };
  modules.set(file, instance);
  new Function('require', 'module', 'exports', '__filename', '__dirname', output)(
    (name) => {
      const target = localModule(file, name);
      // The inventory evaluates report metadata. Icon components are presentation-only.
      if (name === 'lucide-react') return {};
      return target ? loadTs(target) : require(name);
    }, instance, instance.exports, file, path.dirname(file),
  );
  return instance.exports;
}

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /(?<!\.d)\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

function routeForFile(file) {
  const match = relative(file).match(/^src\/app\/(.*)\/(?:page\.tsx|route\.ts)$/);
  if (!match) return undefined;
  return '/' + match[1].split('/').filter((part) => !part.startsWith('(')).join('/');
}

function enclosingAction(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionDeclaration(parent) || ts.isMethodDeclaration(parent)) {
      if (parent.name) return parent.name.getText();
    }
    if ((ts.isArrowFunction(parent) || ts.isFunctionExpression(parent)) && ts.isVariableDeclaration(parent.parent)) {
      return parent.parent.name.getText();
    }
  }
  return 'module';
}

function methodName(expression) {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
}

function exportFormat(expression, importedPdf) {
  const name = methodName(expression) || '';
  if (['print', 'printDocument', 'printPreview', 'printBlob', 'prepareSpreadsheetPrint'].includes(name)) return 'print';
  if (/^(?:export|download|generate|build|open|print|save|render)\w*pdf\w*$/i.test(name)) return 'pdf';
  if (name === 'save' && importedPdf && ts.isPropertyAccessExpression(expression) && /(?:doc|pdf)/i.test(expression.expression.getText())) return 'pdf';
  if (/^(?:export|download|generate|build|open|save)\w*(?:excel|xlsx|workbook)\w*$/i.test(name)) return 'excel';
  if (ts.isPropertyAccessExpression(expression) && /^(?:writeFile|write|writeBuffer)$/.test(name) && /(?:xlsx|workbook)/i.test(expression.expression.getText())) return 'excel';
  if (/^(?:export|download|generate|build|open|save)\w*(?:googlesheets|googlespreadsheet)\w*$/i.test(name)) return 'google-sheets';
  if (/^(?:show|open|launch)\w*(?:preview|documentworkspace)\w*$/i.test(name)) return 'preview';
}

function scanFile(file) {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const original = fs.readFileSync(file, 'utf8');
  const source = ts.createSourceFile(file, original, ts.ScriptTarget.Latest, true, kind);
  const imports = new Set();
  const actions = new Map();
  const collections = new Set();
  const dataKeys = new Set();
  const templateIds = new Set();
  const importedPdf = /from\s+['"](?:jspdf|pdf-lib)['"]/.test(original);

  function addImport(name) {
    const dependency = localModule(file, name);
    if (dependency) imports.add(dependency);
  }

  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!node.isTypeOnly && !node.importClause?.isTypeOnly) addImport(node.moduleSpecifier.text);
    }
    if (ts.isPropertyAssignment(node) && ['reportTemplateId', 'templateId'].includes(node.name.getText()) && ts.isStringLiteralLike(node.initializer)) {
      templateIds.add(node.initializer.text);
    }
    if (ts.isCallExpression(node)) {
      const name = methodName(node.expression);
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) addImport(node.arguments[0].text);
      if (name === 'collection' || name === 'collectionGroup') {
        const collection = [...node.arguments].reverse().find(ts.isStringLiteralLike);
        if (collection) collections.add(collection.text);
      }
      if (name === 'useData' && ts.isVariableDeclaration(node.parent) && ts.isObjectBindingPattern(node.parent.name)) {
        for (const binding of node.parent.name.elements) dataKeys.add(binding.propertyName?.getText() || binding.name.getText());
      }
      const format = exportFormat(node.expression, importedPdf);
      if (format) {
        const action = enclosingAction(node);
        const call = node.expression.getText();
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        const key = `${action}:${format}:${call}`;
        if (!actions.has(key)) actions.set(key, { action, format, call, line });
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
  return { file, route: routeForFile(file), imports, actions: Array.from(actions.values()), dataKeys: [...dataKeys].sort(), collections: [...collections].sort(), templateIds: [...templateIds].sort() };
}

function getActionRoutes(file, scans, importers) {
  const seen = new Set([file]);
  const queue = [file];
  const routes = new Set();
  for (const current of queue) {
    const route = scans.get(current)?.route;
    if (route) {
      routes.add(route);
      continue;
    }
    for (const importer of importers.get(current) || []) {
      if (!seen.has(importer)) {
        seen.add(importer);
        queue.push(importer);
      }
    }
  }
  return [...routes].sort();
}

const PROVIDER_CALCULATIONS = {
  salary_biometric_missing: 'Report recorded staff punches missing a check-in or check-out. Match employee identities to the selected institution and reporting period.',
  purchase_three_way_match: 'Compare purchase order estimates, invoiced item values, and received quantities at recorded invoice rates. Missing references or quantities stay incomplete.',
  bank_unmatched_transactions: 'Show scoped statement transactions without a confirmed match. Use the original statement transaction amounts and date.',
  stock_reorder_exceptions: 'Compare recorded stock quantities with each item’s explicit minimum threshold. Exclude unverified replacement-cost estimates.',
  staff_document_expiry: 'Use each stored document expiry date and qualifying fixed-term contract end date as recorded, with current days remaining.',
};

const FIRESTORE_PROVIDER_SOURCES = {
  salary_biometric_missing: ['biometricData/{institutionId}', 'employees/{employeeId}'],
  purchase_three_way_match: ['purchase_orders/{orderId}'],
  bank_unmatched_transactions: ['users/{institutionId}/bankStatementTransactions/{transactionId}', 'users/{institutionId}/bankStatementUploads/{uploadId}', 'users/{institutionId}/bank_details/{accountId}'],
  stock_reorder_exceptions: ['users/{institutionId}/stock_items/{stockId}', 'users/{institutionId}/stock_categories/{categoryId}'],
  staff_document_expiry: ['staff_documents/{documentId}', 'employees/{employeeId}'],
};

const DEDICATED_REMOVAL_REASONS = {
  '/dashboard/reports/variance-forecast': 'Prior display repeated loaded payroll totals across future months and mixed periods in budget variance.',
  '/dashboard/reports/internal-audit-hub': 'Prior report used fixed vehicle distances, fuel and mileage, assumed zero remittances, treated bank openings as balances and limited the expenses reviewed.',
};

function buildInventory() {
  const { getUnifiedReportCatalog, PRESERVED_ORIGINAL_REPORTS, MERGED_CATALOG_REPORTS, REMOVED_CATALOG_REPORT_IDS } = loadTs('src/lib/reporting/unified-report-catalog.ts');
  const { REPORT_LINKAGE_REGISTRY } = loadTs('src/lib/reporting/report-linkage-registry.ts');
  const { REPORT_REGISTRY } = loadTs('src/lib/report-designer/report-registry.ts');
  const scans = new Map(sourceFiles(src).sort().map((file) => [file, scanFile(file)]));
  const importers = new Map();
  for (const scan of scans.values()) {
    for (const dependency of scan.imports) {
      if (!importers.has(dependency)) importers.set(dependency, new Set());
      importers.get(dependency).add(scan.file);
    }
  }

  const catalog = getUnifiedReportCatalog();
  const catalogById = new Map(catalog.map((report) => [report.id, report]));
  const originalById = new Map(PRESERVED_ORIGINAL_REPORTS.map((report) => [report.id, report]));
  const catalogIds = new Set([...originalById.keys(), ...catalogById.keys()]);
  const routeScans = new Map([...scans.values()].filter((scan) => scan.route).map((scan) => [scan.route, scan]));
  const catalogReports = [...catalogIds].filter((id) => !Object.hasOwn(REPORT_LINKAGE_REGISTRY, id)).map((id) => {
    const active = catalogById.get(id);
    const legacy = originalById.get(id);
    const report = active || legacy;
    const target = report.href ? new URL(report.href, 'https://ledger.invalid') : undefined;
    const scan = routeScans.get(target?.pathname);
    const replacementId = MERGED_CATALOG_REPORTS[id];
    const removed = REMOVED_CATALOG_REPORT_IDS.has(id);
    const removedReason = DEDICATED_REMOVAL_REASONS[target?.pathname] || 'The originating workspace has no independently linked report action for this catalog entry.';
    const changed = legacy && active && (legacy.href !== active.href || legacy.format !== active.format || legacy.title !== active.title);
    return {
      id, title: report.title, category: report.category,
      disposition: replacementId ? 'merge' : removed ? 'remove' : changed ? 'repair' : 'retain',
      reason: replacementId ? `Use the operational report ${replacementId}.` : removed ? removedReason : changed ? 'Uses the actual operational route, title, and available formats.' : 'Dedicated report or operational register preserved.',
      replacementId: replacementId || null,
      href: active?.href || null,
      previousHref: legacy?.href || null,
      sourceHref: active?.sourceHref || null,
      sourceRoute: target?.pathname || null,
      sourceTab: target?.searchParams.get('tab') || null,
      sourceAction: target?.searchParams.get('report') || null,
      sourceFile: scan ? relative(scan.file) : null,
      permissions: active?.sourcePermission ? { report: 'read', source: active.sourcePermission, centralOnly: Boolean(report.adminOnly) } : null,
      calculationRules: null,
      dataProvider: null,
      sourceCollections: scan?.collections || [],
      sourceContextKeys: scan?.dataKeys || [],
      templateIds: scan?.templateIds || [],
      formats: active?.format || null,
      exportHandlers: scan?.actions || [],
      evidence: active ? 'operational-link-source-reviewed' : 'catalog-entry-reviewed',
      releaseCertification: 'pending',
    };
  });

  const dedicatedRoutes = [...routeScans.values()].filter((scan) =>
    scan.route.startsWith('/dashboard/reports/') || scan.actions.length && /\/(?:report|analytics|summary|register|audit)[^/]*$/.test(scan.route),
  ).map((scan) => ({
    route: scan.route, file: relative(scan.file),
    catalogIds: catalogReports.filter((report) => report.href && report.sourceRoute === scan.route).map((report) => report.id),
    sourceContextKeys: scan.dataKeys, sourceCollections: scan.collections, templateIds: scan.templateIds,
    exportHandlers: scan.actions,
    disposition: DEDICATED_REMOVAL_REASONS[scan.route] ? 'remove' : 'retain',
    reason: DEDICATED_REMOVAL_REASONS[scan.route] || 'Dedicated report surface discovered. Full source and artifact reconciliation remains pending.',
  }));

  const embeddedExportSites = [...scans.values()].filter((scan) => scan.actions.length > 0).map((scan) => ({
    file: relative(scan.file), routes: getActionRoutes(scan.file, scans, importers),
    actions: scan.actions, sourceContextKeys: scan.dataKeys, sourceCollections: scan.collections,
    templateIds: scan.templateIds, permissions: null, calculationRules: null, evidence: 'static-action-discovery',
  }));

  return {
    schemaVersion: 1,
    methodology: 'Catalog and provider registries are evaluated. TypeScript calls and import edges identify candidate export actions and reachable routes. A discovered action, collection literal or route edge needs independent runtime and source reconciliation before certification.',
    counts: {
      catalogDefinitions: catalogReports.length, activeCatalogReports: catalog.length,
      additionalDefinitions: Object.keys(REPORT_LINKAGE_REGISTRY).length,
      activeUniversalReports: Object.values(REPORT_LINKAGE_REGISTRY).filter((report) => report.status === 'active').length,
      dedicatedRoutes: dedicatedRoutes.length, embeddedExportSites: embeddedExportSites.length,
    },
    catalogReports,
    additionalDefinitions: Object.values(REPORT_LINKAGE_REGISTRY).map((report) => ({
      ...report,
      disposition: report.status === 'active' ? 'repair' : report.replacementId ? 'merge' : 'remove',
      calculationRules: PROVIDER_CALCULATIONS[report.id] || null,
      firestoreSources: FIRESTORE_PROVIDER_SOURCES[report.id] || [],
      releaseCertification: 'pending',
    })),
    designerTemplates: REPORT_REGISTRY.map((template) => ({
      id: template.id, title: template.title, moduleId: template.moduleId,
      supportedFormats: template.supportedFormats,
      presentationOnly: !catalogById.get(template.id)?.registryId,
      releaseCertification: 'pending',
    })),
    dedicatedRoutes,
    embeddedExportSites,
  };
}

if (require.main === module) {
  const inventory = buildInventory();
  fs.writeFileSync(path.join(root, 'docs', 'report-centre-6-inventory.json'), `${JSON.stringify(inventory, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(inventory.counts)}\n`);
}

module.exports = { buildInventory, loadTs, root };
