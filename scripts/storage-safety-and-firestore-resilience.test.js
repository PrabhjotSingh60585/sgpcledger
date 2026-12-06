const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScriptModule(relativePath, mocks = {}) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));

  const origRequire = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (Object.prototype.hasOwnProperty.call(mocks, id)) {
      return mocks[id];
    }
    for (const [key, val] of Object.entries(mocks)) {
      if (id.endsWith(key) || id.includes(key)) {
        return val;
      }
    }
    return origRequire(id);
  };

  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

// Mock localStorage for Node environment
function createMockLocalStorage() {
  let store = {};
  return {
    getItem(key) {
      return store[key] !== undefined ? store[key] : null;
    },
    setItem(key, val) {
      store[key] = String(val);
    },
    removeItem(key) {
      delete store[key];
    },
    clear() {
      store = {};
    },
    key(i) {
      return Object.keys(store)[i] || null;
    },
    get length() {
      return Object.keys(store).length;
    },
    _getStore() {
      return store;
    },
  };
}

global.window = {
  location: { hostname: 'sgpcledger.org' },
};
global.localStorage = createMockLocalStorage();
global.window.localStorage = global.localStorage;

const storageSafety = loadTypeScriptModule('src/lib/storage-safety.ts');
const authError = loadTypeScriptModule('src/lib/auth-error.ts', {
  '@/lib/storage-safety': storageSafety,
  './storage-safety': storageSafety,
});

test('pruneBloatedLocalStorageKeys removes dead L2 query caches (sgpc_l2_q_*)', () => {
  localStorage.clear();
  localStorage.setItem('sgpc_l2_q_students', JSON.stringify([{ id: '1' }]));
  localStorage.setItem('sgpc_l2_q_fee_receipts', JSON.stringify([{ id: '2' }]));
  localStorage.setItem('sgpc_l2_q_vouchers', JSON.stringify([{ id: '3' }]));
  localStorage.setItem('unrelated_key', 'safe_data');

  assert.equal(localStorage.length, 4);

  const removed = storageSafety.pruneBloatedLocalStorageKeys(false);
  assert.equal(removed, 3);
  assert.equal(localStorage.getItem('sgpc_l2_q_students'), null);
  assert.equal(localStorage.getItem('sgpc_l2_q_fee_receipts'), null);
  assert.equal(localStorage.getItem('sgpc_l2_q_vouchers'), null);
  assert.equal(localStorage.getItem('unrelated_key'), 'safe_data');
});

test('pruneBloatedLocalStorageKeys removes stale firestore_clients coordinator entries', () => {
  localStorage.clear();
  localStorage.setItem('firestore_clients_firestore/[DEFAULT]/studio-2642813347-1f8c4/_tab1', '{"hb":12345}');
  localStorage.setItem('firestore_clients_firestore/[DEFAULT]/studio-2642813347-1f8c4/_tab2', '{"hb":67890}');

  assert.equal(localStorage.length, 2);

  const removed = storageSafety.pruneBloatedLocalStorageKeys(false);
  assert.equal(removed, 2);
  assert.equal(localStorage.length, 0);
});

test('Protected user credentials and sessions are never wiped even under aggressive pruning', () => {
  localStorage.clear();
  localStorage.setItem('rememberedEmail', 'branch@sgpc.org');
  localStorage.setItem('sgpc_device_token', 'device-sec-xyz-123');
  localStorage.setItem('sgpc_offline_credentials', '{"hash":"abc"}');
  localStorage.setItem('sgpc_active_offline_session', '{"session":true}');
  localStorage.setItem('sgpc_2fa_passed_branch@sgpc.org', 'true');
  localStorage.setItem('firebase:authUser:apiKey:app', '{"uid":"123"}');
  localStorage.setItem('theme', 'dark');

  // Also add bloated non-essential keys
  localStorage.setItem('sgpc_biometric_data_branch1', '["big_array"]');
  localStorage.setItem('tally_batches', '["batch1"]');
  localStorage.setItem('sgpc_cached_vouchers', '["vouchers"]');

  storageSafety.pruneBloatedLocalStorageKeys(true);

  // Critical items MUST remain intact
  assert.equal(localStorage.getItem('rememberedEmail'), 'branch@sgpc.org');
  assert.equal(localStorage.getItem('sgpc_device_token'), 'device-sec-xyz-123');
  assert.equal(localStorage.getItem('sgpc_offline_credentials'), '{"hash":"abc"}');
  assert.equal(localStorage.getItem('sgpc_active_offline_session'), '{"session":true}');
  assert.equal(localStorage.getItem('sgpc_2fa_passed_branch@sgpc.org'), 'true');
  assert.equal(localStorage.getItem('firebase:authUser:apiKey:app'), '{"uid":"123"}');
  assert.equal(localStorage.getItem('theme'), 'dark');

  // Bloated non-essential caches must be cleaned
  assert.equal(localStorage.getItem('sgpc_biometric_data_branch1'), null);
  assert.equal(localStorage.getItem('tally_batches'), null);
  assert.equal(localStorage.getItem('sgpc_cached_vouchers'), null);
});

test('isQuotaOrAssertionError correctly identifies Quota and b815 assertion errors', () => {
  const quotaErr1 = new Error('Failed to execute setItem: Setting the value exceeded the quota.');
  quotaErr1.name = 'QuotaExceededError';
  assert.equal(storageSafety.isQuotaOrAssertionError(quotaErr1), true);

  const b815Err = new Error(
    'FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815) CONTEXT: {"cc":"QuotaExceededError: Failed to execute \'setItem\' on \'Storage\': Setting the value of \'firestore_clients_firestore/[DEFAULT]/studio-2642813347-1f8c4/_QzLu4BQAwrpQzijG3mGN\' exceeded the quota."'
  );
  assert.equal(storageSafety.isQuotaOrAssertionError(b815Err), true);

  const ca9Err = new Error('FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815) CONTEXT: {"cc":"Error: FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: ca9) CONTEXT: {\"Fe\":-1}"}');
  assert.equal(storageSafety.isQuotaOrAssertionError(ca9Err), true);

  const code22Err = { code: 22, message: 'DOM exception 22' };
  assert.equal(storageSafety.isQuotaOrAssertionError(code22Err), true);

  const credErr = { code: 'auth/wrong-password', message: 'Wrong password' };
  assert.equal(storageSafety.isQuotaOrAssertionError(credErr), false);

  const notFoundErr = { code: 'auth/user-not-found', message: 'User not found' };
  assert.equal(storageSafety.isQuotaOrAssertionError(notFoundErr), false);
});

test('getAuthErrorMessage returns isStorageError: true and informative message for b815 errors', () => {
  localStorage.clear();
  localStorage.setItem('sgpc_l2_q_test', 'junk');

  const b815Err = new Error(
    'FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815) CONTEXT: {"cc":"QuotaExceededError: ... exceeded the quota."}'
  );

  const info = authError.getAuthErrorMessage(b815Err, 10, false);
  assert.equal(info.isStorageError, true);
  assert.equal(info.title, 'Browser Storage Cache Cleared');
  assert.ok(info.message.includes('purged'));
  // Verifies that dead keys were purged automatically by getAuthErrorMessage
  assert.equal(localStorage.getItem('sgpc_l2_q_test'), null);
});

test('installLocalStorageSafetyGuard suppresses non-critical firestore client coordinator heartbeat quota failures', () => {
  const customStore = createMockLocalStorage();
  const realSetItem = customStore.setItem;

  let simulatedQuotaFull = true;
  customStore.setItem = function (key, val) {
    if (simulatedQuotaFull && key.startsWith('firestore_clients_')) {
      const err = new Error('Setting the value exceeded the quota.');
      err.name = 'QuotaExceededError';
      throw err;
    }
    realSetItem.call(customStore, key, val);
  };

  global.localStorage = customStore;
  global.window.localStorage = customStore;
  window.__sgpc_storage_guard_installed = false;

  storageSafety.installLocalStorageSafetyGuard();

  // Writing a heartbeat under quota should NOT throw or crash!
  assert.doesNotThrow(() => {
    window.localStorage.setItem('firestore_clients_firestore/[DEFAULT]/tab_heartbeat', '{"state":"active"}');
  });
});

test('patch-firestore-assert ensures target-change assertion 3241 (ca9) is clamped', () => {
  const esmPath = 'node_modules/@firebase/firestore/dist/index.esm2017.js';
  if (fs.existsSync(esmPath)) {
    const content = fs.readFileSync(esmPath, 'utf8');
    assert.equal(content.includes('3241'), false);
    assert.equal(/this\.(?:Fe|ve) = Math\.max\(0, this\.(?:Fe|ve) - 1\)/.test(content), true);
  }
});
