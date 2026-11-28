const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const tally4 = loadTsModule('src/lib/accounting/tally-live-sync-4.ts');

test('1. Three-stage initial sync gate enforces Master -> Historical Vouchers -> Reconciliation order', () => {
  assert.equal(
    tally4.canActivateLiveSync({ mastersSynced: false, historicalVouchersSynced: false, reconciliationApproved: false }).allowed,
    false
  );
  assert.equal(
    tally4.canActivateLiveSync({ mastersSynced: true, historicalVouchersSynced: false, reconciliationApproved: false }).allowed,
    false
  );
  assert.equal(
    tally4.canActivateLiveSync({ mastersSynced: true, historicalVouchersSynced: true, reconciliationApproved: false }).allowed,
    false
  );
  assert.equal(
    tally4.canActivateLiveSync({ mastersSynced: true, historicalVouchersSynced: true, reconciliationApproved: true }).allowed,
    true
  );
});

test('2. Content hash is deterministic regardless of ledger line ordering', () => {
  const h1 = tally4.computeVoucherContentHash({
    branchId: 'BR-01',
    voucherType: 'Receipt',
    voucherNumber: 'REC-10',
    date: '2026-11-28',
    lines: [
      { tallyLedgerName: 'Cash A/c', amount: 10000, direction: 'Dr' },
      { tallyLedgerName: 'Fee Income A/c', amount: 10000, direction: 'Cr' },
    ],
  });
  const h2 = tally4.computeVoucherContentHash({
    branchId: 'BR-01',
    voucherType: 'Receipt',
    voucherNumber: 'REC-10',
    date: '2026-11-28',
    lines: [
      { tallyLedgerName: 'Fee Income A/c', amount: 10000, direction: 'Cr' },
      { tallyLedgerName: 'Cash A/c', amount: 10000, direction: 'Dr' },
    ],
  });
  assert.equal(h1, h2);
  assert.ok(h1.startsWith('SGPC-'));
});

test('3. XML builder escapes special characters and embeds idempotency GUID/Ref', () => {
  const xml = tally4.buildTallyVoucherImportXml({
    companyName: 'Baba Ajapal Singh & Co',
    item: {
      id: 'Q-1',
      branchId: 'BR-01',
      financialYear: '2026-2027',
      voucherType: 'Receipt',
      voucherNumber: 'REC-99',
      date: '2026-11-28',
      narration: 'Fee <Batch 1>',
      contentHash: 'SGPC-AABBCCDD',
      status: 'queued',
      retryCount: 0,
      createdAt: '2026-11-28T00:00:00Z',
      lines: [
        { tallyLedgerName: 'Cash A/c', amount: 5000, direction: 'Dr' },
        { tallyLedgerName: 'Tuition Fee', amount: 5000, direction: 'Cr' },
      ],
    },
  });
  assert.ok(xml.includes('Baba Ajapal Singh &amp; Co'));
  assert.ok(xml.includes('Fee &lt;Batch 1&gt; [Ref:SGPC-AABBCCDD]'));
  assert.ok(xml.includes('<GUID>SGPC-AABBCCDD</GUID>'));
});
