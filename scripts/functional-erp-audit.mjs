/**
 * Read-only source audit for operational ERP surfaces.
 *
 * This deliberately reports candidates for review; it never edits source,
 * touches Firebase, or treats a string match as proof that a function is
 * broken. Run with: node scripts/functional-erp-audit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoots = ['src/app', 'src/components', 'src/lib'];
const extensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return extensions.has(path.extname(entry.name)) ? [full] : [];
  });
}

const files = sourceRoots.flatMap((relative) => walk(path.join(root, relative)));
const findings = [];
const counters = {
  sourceFiles: files.length,
  routePages: 0,
  apiRoutes: 0,
  forms: 0,
  buttons: 0,
  eventHandlers: 0,
  suspiciousNoOpHandlers: 0,
  reviewCandidates: 0,
};

for (const file of files) {
  const relative = path.relative(root, file).replaceAll(path.sep, '/');
  if (/(?:^|\/)(?:__tests__|fixtures|mocks?)(?:\/|$)|\.(?:test|spec)\.[^.]+$/.test(relative)) continue;
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  if (relative.startsWith('src/app/') && /(?:^|\/)page\.(tsx|ts)$/.test(relative)) counters.routePages += 1;
  if (relative.includes('/api/') && /route\.(ts|js)$/.test(relative)) counters.apiRoutes += 1;
  counters.forms += (content.match(/<form\b/gi) || []).length;
  counters.buttons += (content.match(/<Button\b|<button\b/gi) || []).length;
  counters.eventHandlers += (content.match(/on(?:Click|Submit|Change|Select|ValueChange)=/g) || []).length;

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (/onClick=\{\s*\(?.*?\)?\s*=>\s*\{\s*\}\s*\}/.test(trimmed)) {
      counters.suspiciousNoOpHandlers += 1;
      findings.push({ severity: 'high', type: 'no-op-handler', file: relative, line: index + 1, evidence: trimmed.slice(0, 180) });
    }
    if (/(?:coming soon|under construction|not implemented|dummy data|hard-coded)/i.test(trimmed)) {
      counters.reviewCandidates += 1;
      findings.push({ severity: 'medium', type: 'placeholder-or-warning', file: relative, line: index + 1, evidence: trimmed.slice(0, 180) });
    }
    if (/sampleData|sampleRows|mock|fixture/i.test(trimmed) && !/placeholder|template|designer|example|test/i.test(trimmed)) {
      counters.reviewCandidates += 1;
      findings.push({ severity: 'low', type: 'sample-or-mock-reference', file: relative, line: index + 1, evidence: trimmed.slice(0, 180) });
    }
  });
}

const report = {
  generatedAt: new Date().toISOString(),
  scope: sourceRoots,
  counters,
  findings,
  interpretation: 'Findings are review candidates. Confirm runtime behavior, permissions, persistence, and branch scope before changing operational code.',
};

console.log(JSON.stringify(report, null, 2));
