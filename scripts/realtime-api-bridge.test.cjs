const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
test('RealTime bridge files exist and preserve separate vendor and SGPC credentials', () => {
 const bridge = fs.readFileSync(path.join(__dirname,'realtime-api-local-bridge.cjs'),'utf8');
 assert.match(bridge,/REALTIME_API_KEY/);
 assert.match(bridge,/SGPC_API_KEY/);
 assert.match(bridge,/queue.json/);
 assert.match(bridge, /\/api\/biometric\/sync/);
});
