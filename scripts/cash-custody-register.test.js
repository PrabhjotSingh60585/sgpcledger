const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const absolutePath = path.resolve(__dirname, '../src/lib/cash-custody-register.ts');
const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// The Firestore module is only needed for FieldPath.documentId() in these
// mocked query paths; no real Firebase credentials are used in this test.
const loaded = new Module(absolutePath, module);
loaded.filename = absolutePath;
loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
loaded._compile(compiled, absolutePath);
const { readBranchCashCustody, isFirestoreIndexError } = loaded.exports;

function fakeDb(items, { indexFailure = false, error = null } = {}) {
  const hits = { indexed: 0, fallback: 0 };
  function query(filter, after = '', size = null) {
    return {
      where(field, op, value) {
        assert.equal(field, 'branchId');
        assert.equal(op, '==');
        return query(value, after, size);
      },
      orderBy() { return query(filter, after, size); },
      startAfter(lastDoc) { return query(filter, lastDoc.id, size); },
      limit(n) { return query(filter, after, n); },
      async get() {
        if (filter !== null) {
          hits.indexed++;
          if (error) throw error;
          if (indexFailure) throw Object.assign(new Error('The query requires an index'), { code: 9 });
          return { docs: items.filter(doc => doc.data().branchId === filter) };
        }
        hits.fallback++;
        const docs = items.filter(doc => doc.id > after).slice(0, size);
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    };
  }
  return { hits, collection(name) {
    assert.equal(name, 'cash_in_hand_handovers');
    return query(null);
  } };
}

const rows = Array.from({ length: 905 }, (_, i) => ({
  id: String(i).padStart(4, '0'),
  data: () => ({ branchId: i % 2 ? 'school-B' : 'school-A', amount: i + 1 }),
}));

test('indexed custody query reads all records, not only the first 500', async () => {
  const db = fakeDb(rows);
  const docs = await readBranchCashCustody(db, 'school-A');
  assert.equal(docs.length, 453);
  assert.equal(db.hits.fallback, 0);
});

test('missing branch index safely pages full register and filters by branch', async () => {
  const db = fakeDb(rows, { indexFailure: true });
  const docs = await readBranchCashCustody(db, 'school-B');
  assert.equal(docs.length, 452);
  assert.ok(db.hits.fallback >= 3);
  assert.ok(docs.every(doc => doc.data().branchId === 'school-B'));
});

test('permission errors are not bypassed or displayed as an empty register', async () => {
  const db = fakeDb(rows, { error: Object.assign(new Error('Permission denied'), { code: 7 }) });
  await assert.rejects(() => readBranchCashCustody(db, 'school-A'), /Permission denied/);
  assert.equal(db.hits.fallback, 0);
});

test('only missing-index preconditions permit the scoped scan', () => {
  assert.equal(isFirestoreIndexError({ code: 9, message: 'The query requires an index' }), true);
  assert.equal(isFirestoreIndexError({ code: 9, message: 'Database is not ready' }), false);
  assert.equal(isFirestoreIndexError({ code: 7, message: 'Index unavailable' }), false);
});
