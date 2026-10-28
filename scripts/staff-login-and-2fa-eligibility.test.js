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

// -------------------------------------------------------------
// Test 1: Account Eligibility Verification
// -------------------------------------------------------------
test('checkAccountEligibilityForEmail rejects invalid and empty emails', async () => {
  const { checkAccountEligibilityForEmail } = loadTypeScriptModule('src/lib/account-eligibility.ts', {
    'firebase-admin': { getAdminAuth: () => null, getAdminDb: () => null },
  });

  const resEmpty = await checkAccountEligibilityForEmail('');
  assert.equal(resEmpty.eligible, false);
  assert.match(resEmpty.reason, /valid email address is required/i);

  const resInvalid = await checkAccountEligibilityForEmail('not-an-email');
  assert.equal(resInvalid.eligible, false);
});

test('checkAccountEligibilityForEmail bypasses check when isDiagnosticTest is true', async () => {
  const { checkAccountEligibilityForEmail } = loadTypeScriptModule('src/lib/account-eligibility.ts', {
    'firebase-admin': { getAdminAuth: () => null, getAdminDb: () => null },
  });

  const res = await checkAccountEligibilityForEmail('admin-test@sgpc.org', { isDiagnosticTest: true });
  assert.equal(res.eligible, true);
  assert.equal(res.user?.email, 'admin-test@sgpc.org');
});

test('checkAccountEligibilityForEmail rejects disabled Firebase Auth user', async () => {
  const mockAuth = {
    getUserByEmail: async (email) => ({
      uid: 'uid-disabled',
      email,
      disabled: true,
    }),
  };

  const { checkAccountEligibilityForEmail } = loadTypeScriptModule('src/lib/account-eligibility.ts', {
    'firebase-admin': { getAdminAuth: () => mockAuth, getAdminDb: () => null },
  });

  const res = await checkAccountEligibilityForEmail('disabled-staff@sgpc.org');
  assert.equal(res.eligible, false);
  assert.match(res.reason, /disabled or suspended/i);
});

test('checkAccountEligibilityForEmail rejects unregistered email not found in Auth or User Directory', async () => {
  const mockAuth = {
    getUserByEmail: async () => {
      const err = new Error('User not found');
      err.code = 'auth/user-not-found';
      throw err;
    },
  };

  const mockDb = {
    collection: (col) => ({
      where: () => ({
        limit: () => ({
          get: async () => ({ empty: true, docs: [] }),
        }),
      }),
      doc: () => ({
        get: async () => ({ exists: false }),
      }),
    }),
  };

  const { checkAccountEligibilityForEmail } = loadTypeScriptModule('src/lib/account-eligibility.ts', {
    'firebase-admin': { getAdminAuth: () => mockAuth, getAdminDb: () => mockDb },
  });

  const res = await checkAccountEligibilityForEmail('unregistered-user@gmail.com');
  assert.equal(res.eligible, false);
  assert.match(res.reason, /No registered SGPC account is linked to this email address/i);
});

test('checkAccountEligibilityForEmail rejects user marked deleted or suspended in Firestore users', async () => {
  const mockAuth = {
    getUserByEmail: async (email) => ({ uid: 'user-del', email, disabled: false }),
  };

  const mockDb = {
    collection: (col) => {
      if (col === 'users') {
        return {
          where: () => ({
            limit: () => ({
              get: async () => ({
                empty: false,
                docs: [{ data: () => ({ email: 'deleted@sgpc.org', status: 'deleted' }) }],
              }),
            }),
          }),
          doc: () => ({
            get: async () => ({ exists: true, data: () => ({ email: 'deleted@sgpc.org', status: 'deleted' }) }),
          }),
        };
      }
      return {
        where: () => ({ limit: () => ({ get: async () => ({ empty: true, docs: [] }) }) }),
        doc: () => ({ get: async () => ({ exists: false }) }),
      };
    },
  };

  const { checkAccountEligibilityForEmail } = loadTypeScriptModule('src/lib/account-eligibility.ts', {
    'firebase-admin': { getAdminAuth: () => mockAuth, getAdminDb: () => mockDb },
  });

  const res = await checkAccountEligibilityForEmail('deleted@sgpc.org');
  assert.equal(res.eligible, false);
  assert.match(res.reason, /deactivated or suspended/i);
});

test('checkAccountEligibilityForEmail approves active user registered in Firestore users', async () => {
  const mockAuth = {
    getUserByEmail: async (email) => ({ uid: 'user-valid-1', email, disabled: false }),
  };

  const mockDb = {
    collection: (col) => {
      if (col === 'users') {
        return {
          where: () => ({
            limit: () => ({
              get: async () => ({
                empty: false,
                docs: [{ data: () => ({ uid: 'user-valid-1', email: 'active-staff@sgpc.org', name: 'Bhai Gurdas', role: 'user', status: 'active' }) }],
              }),
            }),
          }),
          doc: () => ({
            get: async () => ({ exists: true, data: () => ({ uid: 'user-valid-1', email: 'active-staff@sgpc.org', name: 'Bhai Gurdas', role: 'user', status: 'active' }) }),
          }),
        };
      }
      return {
        where: () => ({ limit: () => ({ get: async () => ({ empty: true, docs: [] }) }) }),
        doc: () => ({ get: async () => ({ exists: false }) }),
      };
    },
  };

  const { checkAccountEligibilityForEmail } = loadTypeScriptModule('src/lib/account-eligibility.ts', {
    'firebase-admin': { getAdminAuth: () => mockAuth, getAdminDb: () => mockDb },
  });

  const res = await checkAccountEligibilityForEmail('active-staff@sgpc.org');
  assert.equal(res.eligible, true);
  assert.equal(res.user?.email, 'active-staff@sgpc.org');
  assert.equal(res.user?.displayName, 'Bhai Gurdas');
});

// -------------------------------------------------------------
// Test 2: Staff Lookup API Route (Staff ID -> Email resolution)
// -------------------------------------------------------------
test('POST /api/auth/staff-lookup returns email immediately when identifier contains @', async () => {
  const { POST } = loadTypeScriptModule('src/app/api/auth/staff-lookup/route.ts', {
    'firebase-admin': { getAdminDb: () => null },
  });

  const req = new Request('http://localhost:3000/api/auth/staff-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'STAFF.MEMBER@SGPC.ORG' }),
  });

  const res = await POST(req);
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.email, 'staff.member@sgpc.org');
});

test('POST /api/auth/staff-lookup returns 400 when identifier is empty', async () => {
  const { POST } = loadTypeScriptModule('src/app/api/auth/staff-lookup/route.ts', {
    'firebase-admin': { getAdminDb: () => null },
  });

  const req = new Request('http://localhost:3000/api/auth/staff-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '   ' }),
  });

  const res = await POST(req);
  assert.equal(res.status, 400);
});

test('POST /api/auth/staff-lookup resolves Staff ID BAS01 to registered email', async () => {
  const mockDb = {
    collection: (col) => ({
      where: (field, op, val) => ({
        limit: () => ({
          get: async () => {
            if (col === 'employees' && (field === 'signupCode' || field === 'employeeId') && (val === 'BAS01' || val === 'bas01')) {
              return {
                docs: [{
                  data: () => ({
                    userEmail: 'teacher.gurpreet@sgpc.org',
                    name: 'Gurpreet Singh',
                    designation: 'Senior Faculty',
                    signupCode: 'BAS01',
                    status: 'Active',
                  }),
                }],
              };
            }
            return { docs: [] };
          },
        }),
      }),
      doc: () => ({
        get: async () => ({ exists: false }),
      }),
    }),
  };

  const { POST } = loadTypeScriptModule('src/app/api/auth/staff-lookup/route.ts', {
    'firebase-admin': { getAdminDb: () => mockDb },
  });

  const req = new Request('http://localhost:3000/api/auth/staff-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'BAS01' }),
  });

  const res = await POST(req);
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.email, 'teacher.gurpreet@sgpc.org');
  assert.equal(data.name, 'Gurpreet Singh');
});

test('POST /api/auth/staff-lookup returns 403 when staff record is inactive', async () => {
  const mockDb = {
    collection: (col) => ({
      where: (field, op, val) => ({
        limit: () => ({
          get: async () => {
            if (col === 'employees' && field === 'signupCode' && val === 'INACTIVE01') {
              return {
                docs: [{
                  data: () => ({
                    userEmail: 'inactive.user@sgpc.org',
                    name: 'Ex Staff',
                    status: 'inactive',
                  }),
                }],
              };
            }
            return { docs: [] };
          },
        }),
      }),
      doc: () => ({
        get: async () => ({ exists: false }),
      }),
    }),
  };

  const { POST } = loadTypeScriptModule('src/app/api/auth/staff-lookup/route.ts', {
    'firebase-admin': { getAdminDb: () => mockDb },
  });

  const req = new Request('http://localhost:3000/api/auth/staff-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'INACTIVE01' }),
  });

  const res = await POST(req);
  assert.equal(res.status, 403);
  const data = await res.json();
  assert.match(data.error, /inactive/i);
});

test('POST /api/auth/staff-lookup resolves staff from users User Directory by username', async () => {
  const mockDb = {
    collection: (col) => ({
      where: (field, op, val) => ({
        limit: () => ({
          get: async () => {
            if (col === 'employees') {
              return { docs: [] };
            }
            if (col === 'users' && field === 'username' && val === 'jsingh') {
              return {
                docs: [{
                  data: () => ({
                    email: 'jagjit.singh@sgpc.org',
                    displayName: 'Jagjit Singh',
                    role: 'user',
                    status: 'active',
                  }),
                }],
              };
            }
            return { docs: [] };
          },
        }),
      }),
      doc: () => ({
        get: async () => ({ exists: false }),
      }),
    }),
  };

  const { POST } = loadTypeScriptModule('src/app/api/auth/staff-lookup/route.ts', {
    'firebase-admin': { getAdminDb: () => mockDb },
  });

  const req = new Request('http://localhost:3000/api/auth/staff-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'jsingh' }),
  });

  const res = await POST(req);
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.email, 'jagjit.singh@sgpc.org');
});

// -------------------------------------------------------------
// Test 3: Staff Repair API Route (User Directory Backfill)
// -------------------------------------------------------------
test('POST /api/auth/staff-repair backfills dossier when user exists in User Directory', async () => {
  let createdEmpDoc = null;
  const mockDb = {
    collection: (col) => ({
      where: () => ({
        limit: () => ({ get: async () => ({ empty: true, docs: [] }) }),
      }),
      doc: (id) => ({
        get: async () => {
          if (col === 'users' && id === 'uid-existing-user') {
            return {
              exists: true,
              data: () => ({
                uid: 'uid-existing-user',
                email: 'directory.user@sgpc.org',
                name: 'Directory User',
                role: 'user',
                status: 'active',
                branchId: 'branch-101',
                employeeId: 'EMP-101',
              }),
            };
          }
          return { exists: false };
        },
        set: async (data) => {
          if (col === 'employees') {
            createdEmpDoc = data;
          }
        },
      }),
      limit: () => ({
        get: async () => ({ docs: [] }),
      }),
    }),
  };

  const mockAdmin = {
    db: mockDb,
    auth: {
      getUser: async () => ({ uid: 'uid-existing-user', email: 'directory.user@sgpc.org' }),
    },
  };

  const { POST } = loadTypeScriptModule('src/app/api/auth/staff-repair/route.ts', {
    'firebase-admin': { initFirebaseAdmin: () => mockAdmin },
  });

  const req = new Request('http://localhost:3000/api/auth/staff-repair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: 'uid-existing-user', email: 'directory.user@sgpc.org' }),
  });

  const res = await POST(req);
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.profile.email, 'directory.user@sgpc.org');
  assert.ok(createdEmpDoc);
  assert.equal(createdEmpDoc.employeeId, 'EMP-101');
  assert.equal(createdEmpDoc.status, 'Active');
});

// -------------------------------------------------------------
// Test 4: OTP API Route Rejects Unregistered 2FA and Reset Requests
// -------------------------------------------------------------
test('POST /api/auth/otp rejects send_2fa_otp for unregistered email and returns 403', async () => {
  const { POST } = loadTypeScriptModule('src/app/api/auth/otp/route.ts', {
    '@/app/actions': {
      sendTwoFactorGmailOtpAction: async () => ({
        success: false,
        isLiveEmailSent: false,
        error: 'No registered SGPC account is linked to this email address. Verification code was not sent.',
      }),
      sendPasswordResetOtpAction: async () => ({
        success: false,
        error: 'No registered SGPC account is linked to this email address. Verification code was not sent.',
      }),
    },
  });

  const req = new Request('http://localhost:3000/api/auth/otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'send_2fa_otp', email: 'unregistered@unknown-domain.com' }),
  });

  const res = await POST(req);
  const data = await res.json();
  assert.equal(res.status, 403);
  assert.equal(data.success, false);
  assert.match(data.error, /registered/i);
});

test('POST /api/auth/otp rejects send_reset_otp for unregistered email and returns 403', async () => {
  const { POST } = loadTypeScriptModule('src/app/api/auth/otp/route.ts', {
    '@/app/actions': {
      sendPasswordResetOtpAction: async () => ({
        success: false,
        error: 'No registered SGPC account is linked to this email address. Verification code was not sent.',
      }),
    },
  });

  const req = new Request('http://localhost:3000/api/auth/otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'send_reset_otp', email: 'not-registered@domain.com' }),
  });

  const res = await POST(req);
  const data = await res.json();
  assert.equal(res.status, 403);
  assert.equal(data.success, false);
  assert.match(data.error, /registered/i);
});

console.log('✅ Staff Login and 2FA Account Eligibility test suite ready.');
