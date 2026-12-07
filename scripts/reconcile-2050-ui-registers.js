const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const scratchDir = 'C:\\Users\\dell\\.gemini\\antigravity\\brain\\bbc140fd-143d-4636-b983-1b70b9052534\\scratch\\sgpc_6_0';
const discoveryPath = path.join(rootDir, 'artifacts', 'ui-2050-discovery.jsonl');
const routeCsvPath = path.join(scratchDir, 'SGPC_Ledger_2050_All_141_Route_Register.csv');
const surfaceCsvPath = path.join(scratchDir, 'SGPC_Ledger_2050_All_2048_Surface_Upgrade_Register.csv');
const microCsvPath = path.join(scratchDir, 'SGPC_Ledger_2050_Micro_Control_Register.csv');
const tabCsvPath = path.join(scratchDir, 'SGPC_Ledger_2050_Inspected_Tab_Trigger_Register.csv');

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
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
}

const discoveryLines = fs.readFileSync(discoveryPath, 'utf8').split(/\r?\n/).filter(Boolean);
const discoveredFiles = new Set();
const candidatesByFile = new Map();
for (const line of discoveryLines) {
  try {
    const item = JSON.parse(line);
    const rel = String(item.source || item.file || '').replace(/\\/g, '/').split('#')[0];
    if (rel) {
      discoveredFiles.add(rel);
      candidatesByFile.set(rel, (candidatesByFile.get(rel) || 0) + 1);
    }
  } catch {}
}

const routeRows = readCsv(routeCsvPath);
const surfaceRows = readCsv(surfaceCsvPath);
const microRows = readCsv(microCsvPath);
const tabRows = readCsv(tabCsvPath);

function stripLine(src) {
  return String(src || '').replace(/\\/g, '/').split('#')[0].trim();
}

let routesExisting = 0;
let routesMissing = [];
for (const r of routeRows) {
  const src = stripLine(r.source || r.source_path || r.file);
  if (src && fs.existsSync(path.join(rootDir, src))) {
    routesExisting++;
  } else {
    routesMissing.push({ route: r.route || r.route_path, src });
  }
}

let surfacesExisting = 0;
let surfacesMissing = [];
const dispositionCounts = {};
for (const s of surfaceRows) {
  const disp = s.disposition || s.original_disposition || 'UNKNOWN';
  dispositionCounts[disp] = (dispositionCounts[disp] || 0) + 1;
  const src = stripLine(s.baseline_source || s.source || s.source_path || s.file);
  if (src && fs.existsSync(path.join(rootDir, src))) {
    surfacesExisting++;
  } else {
    surfacesMissing.push({ id: s.surface_id || s.id, src });
  }
}

let tabsExisting = 0;
for (const t of tabRows) {
  const src = stripLine(t.baseline_source || t.source || t.source_path || t.file);
  if (src && fs.existsSync(path.join(rootDir, src))) tabsExisting++;
}

const summary = {
  generatedAt: new Date().toISOString(),
  discovery: {
    uniqueFiles: discoveredFiles.size,
    totalCandidates: discoveryLines.length,
  },
  routes: {
    total: routeRows.length,
    existingInCheckout: routesExisting,
    missing: routesMissing.length,
    missingList: routesMissing.slice(0, 20),
  },
  surfaces2048: {
    total: surfaceRows.length,
    existingInCheckout: surfacesExisting,
    missing: surfacesMissing.length,
    dispositionCounts,
  },
  microControls: {
    total: microRows.length,
  },
  inspectedTabTriggers: {
    total: tabRows.length,
    existingInCheckout: tabsExisting,
  },
};

fs.writeFileSync(
  path.join(rootDir, 'docs', 'sgpc-ledger-6.0-2050-reconciliation.json'),
  JSON.stringify(summary, null, 2),
  'utf8'
);

const md = `# SGPC Ledger 6.0 — 2050 UI Reconciliation Report (Wave A)

Generated: ${summary.generatedAt}

## 1. Full Checkout AST Discovery
- **Discovered files:** ${summary.discovery.uniqueFiles}
- **AST candidate nodes:** ${summary.discovery.totalCandidates} (stored in \`artifacts/ui-2050-discovery.jsonl\`; candidate occurrences, not unique rendered screens)

## 2. Register Reconciliation
| Register | Total Rows | Verified in Checkout | Missing | Notes |
|---|---:|---:|---:|---|
| All 141 Route Register | ${summary.routes.total} | ${summary.routes.existingInCheckout} | ${summary.routes.missing} | Next.js App Router pages |
| All 2048 Surface Upgrade Register | ${summary.surfaces2048.total} | ${summary.surfaces2048.existingInCheckout} | ${summary.surfaces2048.missing} | Historical IDs preserved |
| Micro Control Register | ${summary.microControls.total} | — | — | Baseline JSX control candidates |
| Inspected Tab Trigger Register | ${summary.inspectedTabTriggers.total} | ${summary.inspectedTabTriggers.existingInCheckout} | ${summary.inspectedTabTriggers.total - summary.inspectedTabTriggers.existingInCheckout} | Exact tab triggers |

## 3. Baseline Surface Dispositions (from 2048 Register)
${Object.entries(dispositionCounts).map(([k, v]) => `- **${k}:** ${v}`).join('\n')}
`;

fs.writeFileSync(
  path.join(rootDir, 'docs', 'sgpc-ledger-6.0-2050-reconciliation.md'),
  md,
  'utf8'
);

console.log(JSON.stringify(summary, null, 2));
