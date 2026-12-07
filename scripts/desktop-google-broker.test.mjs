import assert from 'node:assert/strict';
import test from 'node:test';
import { forwardDesktopGoogleRequest } from '../src/lib/desktop-google-broker.ts';

test('desktop cloud broker: opt-in, fixed origin, auth, request/response safety and offline failure', async () => {
  const priorFetch = globalThis.fetch;
  const oldFlag = process.env.SGPC_DESKTOP_GOOGLE_BROKER;
  const oldDir = process.env.SGPC_USER_DATA_DIR;
  const goodUrl = 'http://127.0.0.1:34567/api/gmail/accounts?branchId=test';
  try {
    delete process.env.SGPC_DESKTOP_GOOGLE_BROKER;
    assert.equal(await forwardDesktopGoogleRequest(new Request(goodUrl)), null);
    process.env.SGPC_DESKTOP_GOOGLE_BROKER = '1';
    process.env.SGPC_USER_DATA_DIR = '/test-desktop';
    assert.equal((await forwardDesktopGoogleRequest(new Request(goodUrl))).status, 401);
    assert.equal((await forwardDesktopGoogleRequest(new Request(goodUrl, { headers: { host: '192.168.1.1:34567' } }))).status, 403);
    assert.equal((await forwardDesktopGoogleRequest(new Request('http://localhost:34567/api/unrelated', { headers: { Authorization: 'Bearer fake' } }))).status, 404);

    let calls = 0;
    globalThis.fetch = async (url, init) => {
      calls++;
      assert.equal(String(url), 'https://www.sgpcledger.org/api/gmail/accounts?branchId=test');
      assert.equal(init.method, 'POST');
      assert.equal(init.headers.get('authorization'), 'Bearer fake-token');
      assert.equal(init.headers.get('cookie'), null);
      assert.equal(init.headers.get('x-forwarded-host'), null);
      assert.equal(init.headers.get('x-sgpc-desktop-oauth'), '1');
      assert.equal(init.redirect, 'manual');
      assert.equal(await new Response(init.body).text(), '{"action":"test"}');
      return new Response('{"success":true}', { status: 200, headers: { 'content-type': 'application/json', 'set-cookie': 'secret=1' } });
    };
    const result = await forwardDesktopGoogleRequest(new Request(goodUrl, { method: 'POST', body: '{"action":"test"}', headers: { authorization: 'Bearer fake-token', cookie: 'private=1', 'x-forwarded-host': 'evil.example', 'content-type': 'application/json' } }));
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('set-cookie'), null);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await result.json(), { success: true });
    assert.equal(calls, 1);
    globalThis.fetch = async () => new Response(null, { status: 307, headers: { location: 'https://attacker.invalid' } });
    assert.equal((await forwardDesktopGoogleRequest(new Request(goodUrl, { headers: { authorization: 'Bearer fake-token' } }))).status, 502);
    globalThis.fetch = async () => { throw new Error('offline'); };
    const offline = await forwardDesktopGoogleRequest(new Request(goodUrl, { headers: { authorization: 'Bearer fake-token' } }));
    assert.equal(offline.status, 503);
    assert.equal((await offline.json()).success, false);
  } finally {
    globalThis.fetch = priorFetch;
    if (oldFlag === undefined) delete process.env.SGPC_DESKTOP_GOOGLE_BROKER; else process.env.SGPC_DESKTOP_GOOGLE_BROKER = oldFlag;
    if (oldDir === undefined) delete process.env.SGPC_USER_DATA_DIR; else process.env.SGPC_USER_DATA_DIR = oldDir;
  }
});

test('OAuth link guard permits only Google authorization with the SGPC callback', async () => {
  const { readFileSync } = await import('node:fs');
  const { runInNewContext } = await import('node:vm');
  const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  const start = source.indexOf('function isApprovedGoogleOAuthUrl(');
  const end = source.indexOf('\n}', start) + 2;
  assert.ok(start >= 0 && end > start);
  const guard = runInNewContext(source.slice(start, end) + '\nisApprovedGoogleOAuthUrl;', { URL, APPROVED_PUBLIC_URLS: new Set(['https://sgpcledger.org', 'https://www.sgpcledger.org']) });
  const query = new URLSearchParams({ redirect_uri: 'https://www.sgpcledger.org/api/gmail/oauth/callback', response_type: 'code', state: 'signed' });
  assert.equal(guard('https://accounts.google.com/o/oauth2/v2/auth?' + query), true);
  assert.equal(guard('https://accounts.google.com.evil.example/o/oauth2/v2/auth?' + query), false);
  query.set('redirect_uri', 'https://evil.example/api/gmail/oauth/callback');
  assert.equal(guard('https://accounts.google.com/o/oauth2/v2/auth?' + query), false);
  assert.equal(guard('https://accounts.google.com/AccountChooser'), false);
});
