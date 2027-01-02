const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');

const ROOT = path.resolve(__dirname, '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function loadSanitizer() {
  const src = read('src/lib/safe-html.ts');
  const js = stripTypeScriptTypes(src);
  const mod = { exports: {} };
  const fn = new Function('exports', 'module', js.replace(/export\s+function\s+sanitizeHtmlForDisplay/, 'function sanitizeHtmlForDisplay') + '\nmodule.exports = { sanitizeHtmlForDisplay };');
  fn(mod.exports, mod);
  return mod.exports.sanitizeHtmlForDisplay;
}

test('sanitizeHtmlForDisplay neutralizes XSS vectors while preserving safe email formatting', () => {
  const sanitize = loadSanitizer();

  const payloads = [
    ['<p>Hello</p><script>alert(1)</script>', (out) => assert.ok(!/script|alert/i.test(out)) && assert.ok(out.includes('<p>Hello</p>'))],
    ['<img src="x" onerror="fetch(\'https://evil\')">', (out) => assert.ok(!/onerror/i.test(out))],
    ['<svg onload=alert(1)><circle/></svg>', (out) => assert.ok(!/<svg|onload/i.test(out))],
    ['<iframe src="https://evil.test"></iframe><b>Safe</b>', (out) => assert.ok(!/iframe/i.test(out)) && assert.ok(out.includes('<b>Safe</b>'))],
    ['<a href="javascript:alert(1)">Click</a>', (out) => assert.ok(!/javascript:/i.test(out)) && assert.ok(out.includes('href="#"'))],
    ['<a href="  JaVaScRiPt:alert(1)">Click</a>', (out) => assert.ok(!/javascript:/i.test(out))],
    ['<a href="data:text/html,<script>alert(1)</script>">Bad</a>', (out) => assert.ok(!/data:text\/html/i.test(out))],
    ['<div style="background:url(javascript:alert(1))">Hi</div>', (out) => assert.ok(!/javascript:/i.test(out))],
    ['<scr<script>ipt>alert(1)</scr</script>ipt>', (out) => assert.ok(!/script/i.test(out))],
    ['<!-- hidden --><p style="color:#0f2b5c">Valid Notice</p>', (out) => assert.ok(!/<!--/.test(out)) && assert.ok(out.includes('Valid Notice'))],
  ];

  for (const [input, check] of payloads) {
    const out = sanitize(input);
    check(out);
  }
});

test('All email and rich-text HTML sinks sanitize before DOM insertion', () => {
  for (const relPath of [
    'src/components/communication/email-attachment-desk.tsx',
    'src/components/gmail/gmail-communication-hub.tsx',
    'src/components/super-admin/workflow-smtp-control.tsx',
    'src/app/dashboard/dispatch/letter-editor.tsx',
  ]) {
    const src = read(relPath);
    assert.match(src, /sanitizeHtmlForDisplay\(/, `${relPath} must call sanitizeHtmlForDisplay`);
  }
});

test('OTPs, password salts, and POS API keys use cryptographic CSPRNG (zero Math.random)', () => {
  const actions = read('src/app/actions.ts');
  assert.doesNotMatch(actions, /Math\.random\(/);
  assert.match(actions, /crypto\.randomInt\(100000, 1000000\)/);
  assert.match(actions, /crypto\.randomBytes\(16\)\.toString\('hex'\)/);

  const otpFallback = read('src/app/api/auth/otp_fallback/route.ts');
  assert.doesNotMatch(otpFallback, /Math\.random\(\)/);
  assert.match(otpFallback, /crypto\.randomInt\(100000, 1000000\)/);

  const posDevices = read('src/app/api/pos/devices/route.ts');
  assert.doesNotMatch(posDevices, /Math\.random\(\)\.toString\(36\)\.slice\(2, 12\)/);
  assert.match(posDevices, /randomBytes\(24\)\.toString\('base64url'\)/);
});

test('Bank webhook uses constant-time secret comparison', () => {
  const webhook = read('src/app/api/coupi/bank-webhook/route.ts');
  assert.match(webhook, /timingSafeEqual/);
});

test('otp_fallback enforces 6-digit regex, attempt lockout, timingSafeEqual, and single-use consumption', () => {
  const otp = read('src/app/api/auth/otp_fallback/route.ts');
  assert.doesNotMatch(otp, /\/\^\\\\d\{6\}\$\//);
  assert.match(otp, /\/\^\\d\{6\}\$\//);
  assert.match(otp, /MAX_OTP_ATTEMPTS = 5/);
  assert.match(otp, /crypto\.timingSafeEqual/);
  assert.match(otp, /resetOtpStore\.delete\(cleanEmail\)/);
  assert.match(otp, /collection\('otps'\)\.doc\(cleanEmail\)\.delete\(\)/);
  assert.doesNotMatch(otp, /data\?\.verified === true/);
  assert.match(otp, /crypto\.randomBytes\(16\)\.toString\('hex'\)/);
});
