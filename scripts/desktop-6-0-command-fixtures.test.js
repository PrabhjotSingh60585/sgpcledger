const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const cache = new Map();
function loadTs(relPath) {
  const full = path.resolve(root, relPath);
  if (cache.has(full)) return cache.get(full).exports;
  const compiled = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  cache.set(full, mod);
  new Function('require', 'module', 'exports', '__dirname', '__filename', compiled)(
    (id) => {
      if (id.startsWith('@/') || id.startsWith('.')) {
        const base = id.startsWith('@/') ? path.join(root, 'src', id.slice(2)) : path.resolve(path.dirname(full), id);
        for (const ext of ['.ts', '.tsx', '.js', '/index.ts']) {
          const cand = base + ext;
          if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            return ext.startsWith('.ts') || ext === '/index.ts' ? loadTs(path.relative(root, cand)) : require(cand);
          }
        }
      }
      return require(id);
    },
    mod,
    mod.exports,
    path.dirname(full),
    full
  );
  return mod.exports;
}

function parseCsvLine(line) {
  const out = []; let cur = ''; let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
    else if (ch === ',' && !inQ) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const rawLines = read('docs/sgpc-ledger-6-0-acceptance-register.csv').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
const hdr = parseCsvLine(rawLines[0]);
const csvRows = rawLines.slice(1).map((l) => {
  const cols = parseCsvLine(l); const o = {}; hdr.forEach((h, i) => { o[h] = cols[i] ?? ''; }); return o;
});

test('104 command_test fixtures: command registry parity, unique codes/paths & portal authorization isolation', () => {
  const cmdTests = csvRows.filter((r) => r.kind === 'command_test');
  assert.equal(cmdTests.length, 104);

  const {
    SGPC_GATEWAY_COMMANDS,
    generateCommandCoverageReport,
    isCommandAuthorizedForPortal,
    searchGatewayCommands,
  } = loadTs('src/lib/desktop-command-registry.ts');

  const cov = generateCommandCoverageReport();
  assert.equal(cov.duplicateCodes.length, 0, `Duplicate command codes: ${cov.duplicateCodes.join(', ')}`);

  for (const row of cmdTests) {
    const code = (row['2050_work_id'] || row.id).replace(/^TEST-/, '').replace(/^CMD-/, '');
    const cmd = SGPC_GATEWAY_COMMANDS.find((c) => c.code === code);
    assert.ok(cmd, `Missing GatewayCommand for fixture row ${row.id} (${code})`);
    assert.equal(isCommandAuthorizedForPortal(cmd, 'unknown'), false, `Unknown role must be denied for ${cmd.code}`);
    if (cmd.category === 'finance' || cmd.category === 'planning' || cmd.category === 'integration' || cmd.category === 'governance' || (cmd.allowedPortals && !cmd.allowedPortals.includes('student'))) {
      assert.equal(isCommandAuthorizedForPortal(cmd, 'student'), false, `Student portal must never authorize ${cmd.code}`);
    }
    if (cmd.allowedPortals && cmd.allowedPortals.length > 0) {
      const samplePortal = cmd.allowedPortals[0];
      const hits = searchGatewayCommands(cmd.code, samplePortal);
      assert.ok(hits.some((h) => h.code === cmd.code), `Search for ${cmd.code} must find command for ${samplePortal}`);
    }
  }
});

test('2,048 ui_surface baseline records: every source file exists and baseline disposition tracks 3 refactored dialog lines', () => {
  const surfaces = csvRows.filter((r) => r.kind === 'ui_surface');
  assert.equal(surfaces.length, 2048);

  const lineCountCache = new Map();
  let missingFiles = 0;
  const shiftedLines = [];
  for (const s of surfaces) {
    const [filePath, linePart] = String(s.source || '').split('#L');
    if (!filePath || !fs.existsSync(path.join(root, filePath))) {
      missingFiles++;
      continue;
    }
    if (linePart) {
      if (!lineCountCache.has(filePath)) {
        lineCountCache.set(filePath, fs.readFileSync(path.join(root, filePath), 'utf8').split(/\r?\n/).length);
      }
      const lineNum = Number(linePart);
      if (!Number.isFinite(lineNum) || lineNum < 1 || lineNum > lineCountCache.get(filePath)) {
        shiftedLines.push(s.id);
      }
    }
  }
  assert.equal(missingFiles, 0, `Missing ui_surface source files: ${missingFiles}`);
  assert.deepEqual(shiftedLines.sort(), ['SURF-0605-50c1abae', 'SURF-0606-c060f4e3', 'SURF-0607-b4090be9']);
});
