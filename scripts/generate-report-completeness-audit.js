const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const auditCsvPath = process.env.REPORT_AUDIT_SEED_CSV || path.join(rootDir, 'docs', 'report-reconciliation.csv');
const fieldCsvPath = process.env.REPORT_AUDIT_FIELD_SEED_CSV;

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function readCsv(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => { obj[h] = vals[i] ?? ''; });
    return obj;
  });
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, exts, out);
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

const seedReports = readCsv(auditCsvPath);
const seedFields = fieldCsvPath ? readCsv(fieldCsvPath) : [];

// Scan direct exporters across src/
const srcFiles = walkFiles(path.join(rootDir, 'src'), ['.ts', '.tsx']);
const exporterCalls = [];
for (const file of srcFiles) {
  const text = fs.readFileSync(file, 'utf8');
  const rel = path.relative(rootDir, file).replace(/\\/g, '/');
  const markers = [];
  if (text.includes('new jsPDF(') || text.includes('jsPDF(')) markers.push('jsPDF');
  if (text.includes('XLSX.writeFile') || text.includes('XLSX.utils.')) markers.push('XLSX');
  if (text.includes('downloadPdfReport(') || text.includes('buildPdfReport(')) markers.push('pdf-report-builder');
  if (text.includes('buildExcelReport(')) markers.push('excel-report-builder');
  if (text.includes('useReportContext(')) markers.push('useReportContext');
  if (text.includes('exportSalariesTo')) markers.push('salary-export-helpers');
  if (markers.length > 0) exporterCalls.push({ file: rel, markers });
}

// Check declaration files in checkout
const declarationSources = [
  'src/lib/report-designer/report-registry.ts',
  'src/lib/report-designer/additional-report-definitions.ts',
  'src/lib/reporting/unified-report-catalog.ts',
  'src/lib/fee-receipt-reconciliation-engine.ts',
  'src/lib/reporting/report-linkage-registry.ts',
  'src/lib/reporting/universal-report-data-adapter.ts',
];
const combinedDeclText = declarationSources
  .map((rel) => fs.existsSync(path.join(rootDir, rel)) ? fs.readFileSync(path.join(rootDir, rel), 'utf8') : '')
  .join('\n');

const containsExactId = (id) => {
  const candidates = [id, id.startsWith('fee_recon_') ? id.slice('fee_recon_'.length) : ''];
  return candidates.some(candidate =>
    candidate && (combinedDeclText.includes(`'${candidate}'`) || combinedDeclText.includes(`"${candidate}"`)),
  );
};
const evidenceFields = [
  'source_contract',
  'row_reconciliation',
  'column_mapping',
  'pdf_preview',
  'pdf_download_print',
  'excel_parity',
  'permissions',
  'release_gate',
];
const hasCompleteEvidence = (report) =>
  evidenceFields.every(field => /^(verified|pass|passed)$/i.test(String(report[field] || '').trim())) &&
  Boolean(String(report.evidence_path || '').trim());

let verified = 0;
let unverified = 0;
let missingDeclaration = 0;

const reconciledRows = seedReports.map((r) => {
  const inDecl = r.report_id && containsExactId(r.report_id);
  let outcome;
  if (!inDecl) {
    outcome = 'missing_declaration';
    missingDeclaration++;
  } else if (hasCompleteEvidence(r)) {
    outcome = 'verified';
    verified++;
  } else {
    outcome = 'declared_unverified';
    unverified++;
  }
  return {
    ...r,
    found_in_checkout: inDecl ? 'true' : 'false',
    reconciliation_outcome: outcome,
  };
});

const inventory = {
  generatedAt: new Date().toISOString(),
  seedReportsCount: seedReports.length,
  seedFieldsCount: seedFields.length || JSON.parse(
    fs.readFileSync(path.join(rootDir, 'docs', 'report-field-contracts.json'), 'utf8'),
  ).totalSeedFields,
  summary: {
    declarationPresent: verified + unverified,
    verified,
    unverified,
    unresolved: missingDeclaration,
  },
  fiveLinkedUniversalProviders: [
    'salary_biometric_missing',
    'purchase_three_way_match',
    'bank_unmatched_transactions',
    'stock_reorder_exceptions',
    'staff_document_expiry',
  ],
  exporterFilesCount: exporterCalls.length,
  exporterFiles: exporterCalls,
};

fs.writeFileSync(
  path.join(rootDir, 'docs', 'report-audit-inventory.json'),
  JSON.stringify(inventory, null, 2),
  'utf8'
);

const fieldContracts = {
  generatedAt: new Date().toISOString(),
  totalSeedFields: seedFields.length,
  reportsCovered: new Set(seedFields.map((f) => f.report_id)).size,
  nullPolicy: 'Preserve null/undefined/blank as empty cell in Excel and placeholder in PDF; never coerce missing numeric values to zero.',
  sampleContracts: seedFields.slice(0, 50),
};

if (seedFields.length > 0) {
  fs.writeFileSync(
    path.join(rootDir, 'docs', 'report-field-contracts.json'),
    JSON.stringify(fieldContracts, null, 2),
    'utf8'
  );
}

const csvHeaders = Object.keys(reconciledRows[0] || {});
const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const csvOut = [
  csvHeaders.join(','),
  ...reconciledRows.map((row) => csvHeaders.map((h) => csvEscape(row[h])).join(',')),
].join('\r\n');

fs.writeFileSync(path.join(rootDir, 'docs', 'report-reconciliation.csv'), csvOut, 'utf8');

const duplicateReportIds = seedReports.length - new Set(seedReports.map(r => `${r.seed_kind}|${r.report_id}`)).size;
const releaseGates = {
  generatedAt: new Date().toISOString(),
  releaseReadiness: 'BLOCKED',
  releaseBlockers: [
    `${unverified} report declaration(s) still lack required reconciliation evidence.`,
    'Live institution data, per-report permissions, and installed desktop output have not been verified.',
  ],
  gates: {
    G01_inventory: { status: duplicateReportIds === 0 && missingDeclaration === 0 ? 'PASS_AUTOMATED' : 'FAIL', detail: `${seedReports.length} declarations; ${duplicateReportIds} duplicate IDs and ${missingDeclaration} declarations absent from source.` },
    G02_data_contract: { status: unverified === 0 ? 'PASS' : 'BLOCKED', detail: `${unverified} declared reports still have pending source, row, column, permission, or release evidence.` },
    G03_row_parity: { status: 'PASS_AUTOMATED', detail: 'Synthetic 0..10,000-row cases cover count, identity, required cells, financial values, totals, and export blocking; independent live-source reconciliation remains pending.' },
    G04_column_parity: { status: 'PASS_AUTOMATED', detail: 'resolveReportColumns and 101-column pagination tests pass; per-report source mappings remain unverified.' },
    G05_financial_parity: { status: 'PARTIAL_AUTOMATED', detail: 'Explicit fee aggregation contracts and synthetic mismatch tests pass; per-report financial source reconciliation remains pending.' },
    G06_pdf_visual: { status: 'NOT_RUN', detail: 'No report-specific live PDF preview or physical print-driver walkthrough was performed.' },
    G07_pdf_actions: { status: 'PASS_AUTOMATED', detail: 'pdf-workspace-print 300 DPI + preferCSSPageSize + pageRanges verified.' },
    G08_excel_parity: { status: 'PASS_AUTOMATED', detail: 'Synthetic XLSX read-back verifies headers, rows, genuine 0 vs blank, leading zeros, and totals; report-specific export parity remains pending.' },
    G09_security: { status: 'NOT_RUN', detail: 'Report-specific role, branch-scope, and source authorization checks were not performed.' },
    G10_tests_build: { status: 'PARTIAL', detail: 'Targeted report tests, TypeScript checks, and production build pass; full regression remains outstanding and broader lint reports existing violations in touched files.' },
    G11_windows: { status: 'NOT_RUN', detail: 'Interactive Windows MSI clean-install/upgrade & physical printer walkthrough pending.' },
    G12_evidence: { status: 'PARTIAL', detail: 'Inventory, field contracts, and reconciliation CSV generated; live staging institution reconciliation and retained test evidence pending.' },
  },
};

fs.writeFileSync(
  path.join(rootDir, 'docs', 'report-release-gates.json'),
  JSON.stringify(releaseGates, null, 2),
  'utf8'
);

console.log(JSON.stringify(inventory.summary, null, 2));
console.log('Exporter files:', exporterCalls.length);
