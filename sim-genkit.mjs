// Simulate loading src/ai/genkit.ts without any Gemini API key
import { readFileSync } from 'node:fs';
import { Module } from 'node:module';
import { pathToFileURL } from 'node:url';

const code = readFileSync('c:/sgpcledger-main/sgpcledger/src/ai/genkit.ts', 'utf8');
const m = new Module('', { id: 'genkit-test', filename: 'genkit-test.js' });
m.paths = ['/no/such/path'];
m._load = function (request, parent, isMain) {
  // resolve request relative to the genkit.ts directory
  const resolved = new URL('file://' + 'c:/sgpcledger-main/sgpcledger/src/ai/genkit.ts');
  return m._compile ? undefined : undefined;
};
try {
  const fn = new Function('module', 'exports', code);
  fn(m, m.exports);
  console.log('GENKITT LOADED OK (no key set)');
} catch (e) {
  console.log('GENKITT LOAD FAIL: ' + e.message);
  console.log((e.stack || '').split('\n').slice(0, 6).join('\n'));
}
