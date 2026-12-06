const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function loadRegisterCsv() {
  const raw = read('docs/sgpc-ledger-6-0-acceptance-register.csv').replace(/^\uFEFF/, '').trim();
  const lines = raw.split(/\r?\n/);
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((l) => {
    const cols = parseCsvLine(l);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
    return obj;
  });
}

function resolveAppPage(routePath) {
  const clean = String(routePath || '').split('?')[0].replace(/^\//, '');
  if (!clean) return path.join(root, 'src', 'app', 'page.tsx');
  const candidate = path.join(root, 'src', 'app', ...clean.split('/'), 'page.tsx');
  if (fs.existsSync(candidate)) return candidate;
  // Support dynamic segments like [role], [studentId], [userId]
  const parts = clean.split('/');
  let dir = path.join(root, 'src', 'app');
  for (const part of parts) {
    const direct = path.join(dir, part);
    if (fs.existsSync(direct)) {
      dir = direct;
    } else {
      const entries = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [];
      const dyn = entries.find((e) => e.isDirectory() && /^\[.*\]$/.test(e.name));
      if (!dyn) return null;
      dir = path.join(dir, dyn.name);
    }
  }
  const dynPage = path.join(dir, 'page.tsx');
  return fs.existsSync(dynPage) ? dynPage : null;
}

const rows = loadRegisterCsv();

test('Coverage 1: All 104 commands in register exist in desktop-command-registry with valid App Router pages', () => {
  const commands = rows.filter((r) => r.kind === 'command');
  assert.equal(commands.length, 104);
  const reg = read('src/lib/desktop-command-registry.ts');
  for (const cmd of commands) {
    const shortCode = cmd.id.replace(/^CMD-/, '');
    assert.ok(reg.includes(`code: '${shortCode}'`), `Missing command code '${shortCode}' in desktop-command-registry.ts`);
    assert.ok(resolveAppPage(cmd.route), `Missing page.tsx for command ${cmd.id} -> ${cmd.route}`);
  }
});

test('Coverage 2: All 141 route rows resolve to concrete or dynamic App Router page.tsx files', () => {
  const routeRows = rows.filter((r) => r.kind === 'route');
  assert.equal(routeRows.length, 141);
  for (const r of routeRows) {
    assert.ok(resolveAppPage(r.route), `Missing page.tsx for route ${r.id} (${r.route})`);
  }
});

test('Coverage 3: All 68 registered_feature rows exist in feature/command registries with valid App Router paths', () => {
  const featureRows = rows.filter((r) => r.kind === 'registered_feature');
  assert.equal(featureRows.length, 68);
  const featSrc = read('src/lib/desktop-feature-registry.ts') + '\n' + read('src/lib/desktop-command-registry.ts');
  for (const f of featureRows) {
    const routeClean = f.route.split('?')[0];
    assert.ok(featSrc.includes(routeClean), `Missing route '${routeClean}' in feature/command registries`);
    assert.ok(resolveAppPage(f.route), `Missing page.tsx for feature ${f.id} -> ${f.route}`);
  }
});

test('Coverage 4: All 31 inventory (18) and transport (13) registers exist in service and workspace modules', () => {
  const regs = rows.filter((r) => r.kind === 'register');
  assert.equal(regs.length, 31);
  const invService = read('src/lib/inventory/inventory-register-service.ts');
  const invWorkspace = read('src/app/dashboard/inventory/components/inventory-registers-workspace.tsx');
  const trnService = read('src/lib/transport/transport-register-service.ts');
  const trnWorkspace = read('src/app/dashboard/fleet/components/vehicle-logbook-workspace.tsx');

  for (const reg of regs) {
    const m = reg.label.match(/\(([^)]+)\)$/);
    assert.ok(m, `Expected register key in label: ${reg.label}`);
    const key = m[1];
    if (reg.id.startsWith('REG-INVENTORY-')) {
      assert.ok(invService.includes(`'${key}'`), `Missing inventory register '${key}' in inventory-register-service.ts`);
      assert.ok(invWorkspace.includes(key) || invService.includes(`id: '${key}'`), `Missing '${key}' wiring`);
    } else if (reg.id.startsWith('REG-TRANSPORT-')) {
      assert.ok(trnService.includes(`'${key}'`), `Missing transport register '${key}' in transport-register-service.ts`);
      assert.ok(trnWorkspace.includes(key) || trnService.includes(`id: '${key}'`), `Missing transport register '${key}' in vehicle-logbook-workspace.tsx`);
    }
  }
});
