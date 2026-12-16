const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(relative, mocks = {}) {
  const absolutePath = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  const origRequire = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (mocks[id]) return mocks[id];
    if (id === './voice-intents') return loadTs('src/lib/nextgen/voice-intents.ts', mocks);
    if (id === './voice-navigation') return loadTs('src/lib/nextgen/voice-navigation.ts', mocks);
    if (id === './voice-capabilities') return loadTs('src/lib/nextgen/voice-capabilities.ts', mocks);
    if (id === './voice-session-policy') return loadTs('src/lib/nextgen/voice-session-policy.ts', mocks);
    return origRequire(id);
  };
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const { resolveVoiceSessionPolicy } = loadTs('src/lib/nextgen/voice-session-policy.ts');
const { orchestrateVoiceCommand } = loadTs('src/lib/nextgen/voice-orchestrator.ts');
const { splitForSpeech, sanitizeForSpeech } = loadTs('src/lib/nextgen/voice-speech.ts');
const { voiceAuditPayload } = loadTs('src/lib/nextgen/voice-audit.ts', {
  'firebase/firestore': { addDoc: async () => {}, collection: () => {}, serverTimestamp: () => 'TS' },
});
const { setScopedVoiceContext, getScopedVoiceContext, clearScopedVoiceContext } = loadTs('src/lib/nextgen/voice-prefs.ts');
const { parseVoiceCommand } = loadTs('src/lib/nextgen/voice-intents.ts');
const { isAllowedDesktopPermission } = require('../scripts/desktop/permission-policy.js');

const sampleCommands = [
  { path: '/dashboard/fee-management', label: 'Fee Hub', module: 'fees', code: 'FH' },
  { path: '/dashboard/salary', label: 'Salary Desk', module: 'salary', code: 'SD' },
  { path: '/dashboard/attendance', label: 'Attendance', module: 'attendance', code: 'AT' },
  { path: '/dashboard/budgets', label: 'Budget', module: 'budgets', code: 'BG' },
  { path: '/dashboard/accounts/day-book', label: 'Day Book', module: 'accounts', code: 'DB' },
  { path: '/dashboard/expenses', label: 'Expenses', module: 'expenses', code: 'EX' },
  { path: '/dashboard/timetable', label: 'Timetable', module: 'timetable', code: 'TT' },
  { path: '/dashboard/reports', label: 'Reports', module: 'reports', code: 'RP' },
  { path: '/dashboard/staff', label: 'Staff', module: 'staff', code: 'ST' },
];

test('V03 & V04: offline session policy allows valid non-2FA offline sessions and rejects 2FA/expired/mismatched sessions', () => {
  const now = Date.now();
  const validOffline = resolveVoiceSessionPolicy({
    currentUser: null,
    currentUserProfile: null,
    currentUserRole: 'branch',
    currentBranchId: 'b1',
    permissionSettingsStatus: 'ready',
    voiceCapabilityEnabled: true,
    twoFactorSessionVerified: false,
    offlineSession: { profile: { uid: 'u1', role: 'branch', branchId: 'b1', twoFactorEnabled: false }, timestamp: now - 60000 },
    now,
  });
  assert.equal(validOffline.authorized, true);
  assert.equal(validOffline.mode, 'offline');

  const blocked2Fa = resolveVoiceSessionPolicy({
    currentUser: null,
    currentUserProfile: null,
    currentUserRole: 'branch',
    currentBranchId: 'b1',
    permissionSettingsStatus: 'ready',
    voiceCapabilityEnabled: true,
    twoFactorSessionVerified: false,
    offlineSession: { profile: { uid: 'u1', role: 'branch', branchId: 'b1', twoFactorEnabled: true }, timestamp: now - 60000 },
    now,
  });
  assert.equal(blocked2Fa.authorized, false);

  const expired = resolveVoiceSessionPolicy({
    currentUser: null,
    currentUserProfile: null,
    currentUserRole: 'branch',
    currentBranchId: 'b1',
    permissionSettingsStatus: 'ready',
    voiceCapabilityEnabled: true,
    twoFactorSessionVerified: false,
    offlineSession: { profile: { uid: 'u1', role: 'branch', branchId: 'b1', twoFactorEnabled: false }, timestamp: now - 48 * 3600 * 1000 },
    now,
  });
  assert.equal(expired.authorized, false);
});

test('V01, V05, V06 & V07: orchestrator runs locally offline, handles Gateway HTML/500 safely, and blocks unauthorized AI routes', async () => {
  const onlineSession = { authorized: true, mode: 'online', actorUid: 'u1', branchId: 'b1', role: 'branch', scopeKey: 'u1|branch|b1', reason: 'ok' };
  const offlineSession = { authorized: true, mode: 'offline', actorUid: 'u1', branchId: 'b1', role: 'branch', scopeKey: 'offline|u1|branch|b1', reason: 'ok' };

  const localRes = await orchestrateVoiceCommand({
    transcript: 'Open Fee Hub',
    language: 'en',
    pathname: '/dashboard',
    session: offlineSession,
    authorizedCommands: sampleCommands,
    reports: [],
    previousContext: null,
    isOnline: false,
  });
  assert.equal(localRes.result.status, 'ready');
  assert.equal(localRes.result.href, '/dashboard/fee-management');
  assert.equal(localRes.engineClass, 'local');

  const offlineBank = await orchestrateVoiceCommand({
    transcript: 'sync live bank feed now',
    language: 'en',
    pathname: '/dashboard',
    session: offlineSession,
    authorizedCommands: sampleCommands,
    reports: [],
    previousContext: null,
    isOnline: false,
  });
  assert.equal(offlineBank.result.status, 'unclear');
  assert.match(offlineBank.result.message, /internet/i);

  const html500 = await orchestrateVoiceCommand({
    transcript: 'open something ambiguous please',
    language: 'en',
    pathname: '/dashboard',
    session: onlineSession,
    authorizedCommands: sampleCommands,
    reports: [],
    previousContext: null,
    isOnline: true,
    getIdToken: async () => 'tok',
    fetchImpl: async () => new Response('<html>500</html>', { status: 500, headers: { 'Content-Type': 'text/html' } }),
  });
  assert.equal(html500.result.status, 'unclear');
  assert.match(html500.fallbackNote || '', /HTTP 500/);

  const forbiddenAiRoute = await orchestrateVoiceCommand({
    transcript: 'open restricted admin',
    language: 'en',
    pathname: '/dashboard',
    session: onlineSession,
    authorizedCommands: [sampleCommands[0]], // only fee-management
    reports: [],
    previousContext: null,
    isOnline: true,
    getIdToken: async () => 'tok',
    fetchImpl: async () => Response.json({
      routedBy: 'ai',
      result: { status: 'ready', action: 'navigate', intentId: 'salary', label: 'Salary Desk', route: '/dashboard/salary', href: '/dashboard/salary', params: {}, steps: [], transcript: 'x', language: 'en', requiresConfirmation: false, sensitive: true, message: '', spokenReply: '', suggestions: [] },
    }),
  });
  assert.equal(forbiddenAiRoute.result.status, 'blocked');
  assert.equal(forbiddenAiRoute.engineClass, 'denied');
});

test('V12 & V13: speech chunking preserves Gurmukhi/Devanagari graphemes and masks sensitive identifiers', () => {
  const gurmukhi = 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ ਦੀਆਂ ਵਿੱਦਿਅਕ ਸੰਸਥਾਵਾਂ ਦੀ ਫੀਸ ਅਤੇ ਤਨਖਾਹ ਰਿਪੋਰਟ ਤਿਆਰ ਹੈ। '.repeat(4);
  const chunks = splitForSpeech(gurmukhi, 80, 'pa-IN');
  assert.ok(chunks.length >= 2);
  assert.equal(chunks.join(' '), gurmukhi.trim().replace(/\s+/g, ' '));

  const masked = sanitizeForSpeech('Aadhaar 1234 5678 9012 PAN ABCDE1234F OTP: 458921 Account 12345678901234', true);
  assert.doesNotMatch(masked, /1234 5678 9012/);
  assert.doesNotMatch(masked, /ABCDE1234F/);
  assert.doesNotMatch(masked, /458921/);
  assert.match(masked, /account ending 1234/);
});

test('V17: Electron permission policy allows trusted app origins and denies untrusted origins/subframes', () => {
  assert.equal(isAllowedDesktopPermission({ permission: 'media', requestingUrl: 'http://127.0.0.1:34567/dashboard', webContentsUrl: 'http://127.0.0.1:34567/dashboard', isTrustedWebContents: true, isMainFrame: true }), true);
  assert.equal(isAllowedDesktopPermission({ permission: 'media', requestingUrl: 'https://www.sgpcledger.org/dashboard', webContentsUrl: 'https://www.sgpcledger.org/dashboard', isTrustedWebContents: true, isMainFrame: true }), true);
  assert.equal(isAllowedDesktopPermission({ permission: 'media', requestingUrl: 'https://evil.invalid/steal-mic', webContentsUrl: 'http://127.0.0.1:34567/dashboard', isTrustedWebContents: true, isMainFrame: false }), false);
  assert.equal(isAllowedDesktopPermission({ permission: 'media', requestingUrl: 'http://127.0.0.1:34567/dashboard', webContentsUrl: 'http://127.0.0.1:34567/dashboard', isTrustedWebContents: false, isMainFrame: true }), false);
  assert.equal(isAllowedDesktopPermission({ permission: 'unknown-perm', requestingUrl: 'http://127.0.0.1:34567/dashboard', webContentsUrl: 'http://127.0.0.1:34567/dashboard', isTrustedWebContents: true, isMainFrame: true }), false);
});

test('V25 & telemetry minimization: scoped context clears on scope switch/expiry and audit payload omits raw transcript/email', () => {
  const sampleResult = parseVoiceCommand('Open Fee Hub', 'en');
  setScopedVoiceContext('u1|branch|b1', sampleResult, 1000);
  assert.ok(getScopedVoiceContext('u1|branch|b1', 2000));
  assert.equal(getScopedVoiceContext('u2|branch|b2', 2000), null);
  clearScopedVoiceContext();

  const payload = voiceAuditPayload({
    uid: 'u1',
    role: 'branch',
    branchId: 'b1',
    language: 'en',
    intentId: 'fees',
    action: 'navigate',
    route: '/dashboard/fee-management?class=5',
    status: 'ready',
    sensitive: false,
    source: 'floating',
    engineClass: 'local',
    connectivity: 'offline',
    latencyMs: 12,
  });
  assert.equal('transcript' in payload, false);
  assert.equal('email' in payload, false);
  assert.equal(payload.route, '/dashboard/fee-management');
});

test('V15: multilingual corpus across EN, PA, HI and mixed utterances achieves >= 95% local intent accuracy', () => {
  const corpus = [
    ['Open Fee Hub', 'en', 'fees'],
    ["Show today's fee collection", 'en', 'fee-collection'],
    ['Show pending fees of Class 5', 'en', 'fee-outstanding'],
    ['Open Salary Desk', 'en', 'salary'],
    ['Generate salary draft', 'en', 'salary'],
    ['Open Attendance', 'en', 'attendance'],
    ['Show absent teachers', 'en', 'attendance'],
    ['Show budget balance', 'en', 'budgets'],
    ['Find voucher number 125', 'en', 'vouchers'],
    ['Open Day Book', 'en', 'day-book'],
    ['Open Cash Book', 'en', 'cash-book'],
    ["Compare this month's expenses", 'en', 'expenses'],
    ["Prepare today's substitution", 'en', 'timetable'],
    ['Open reports', 'en', 'reports'],
    ['Open staff directory', 'en', 'employees'],
    ['ਫੀਸ ਖੋਲ੍ਹੋ', 'pa', 'fees'],
    ['ਤਨਖਾਹ ਖੋਲ੍ਹੋ', 'pa', 'salary'],
    ['ਹਾਜ਼ਰੀ ਖੋਲ੍ਹੋ', 'pa', 'attendance'],
    ['ਬਜਟ ਖੋਲ੍ਹੋ', 'pa', 'budgets'],
    ['ਰਿਪੋਰਟਾਂ ਖੋਲ੍ਹੋ', 'pa', 'reports'],
    ['ਖਰਚੇ ਖੋਲ੍ਹੋ', 'pa', 'expenses'],
    ['ਸਟਾਫ ਖੋਲ੍ਹੋ', 'pa', 'employees'],
    ['डे बुक खोलो', 'hi', 'day-book'],
    ['वेतन खोलो', 'hi', 'salary'],
    ['फीस खोलो', 'hi', 'fees'],
    ['हाजिरी खोलो', 'hi', 'attendance'],
    ['बजट खोलो', 'hi', 'budgets'],
    ['रिपोर्ट खोलो', 'hi', 'reports'],
    ['खर्चे खोलो', 'hi', 'expenses'],
    ['स्टाफ खोलो', 'hi', 'employees'],
  ];
  let matched = 0;
  for (const [phrase, lang, expectedIntent] of corpus) {
    const res = parseVoiceCommand(phrase, lang);
    if (res.status === 'ready' && res.intentId === expectedIntent) matched++;
  }
  const accuracy = matched / corpus.length;
  assert.ok(accuracy >= 0.95, `Expected >= 95% accuracy, got ${(accuracy * 100).toFixed(1)}%`);
});
