const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const projectRoot = path.resolve(__dirname, '..');

// Load project TypeScript files directly, including their own imports.
function compileTs(loadedModule, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  loadedModule._compile(output, filename);
}

require.extensions['.ts'] = compileTs;
require.extensions['.tsx'] = compileTs;

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolveWithAlias(request, parent, isMain, options) {
  if (typeof request === 'string' && request.startsWith('@/')) {
    return originalResolve.call(this, path.join(projectRoot, 'src', request.slice(2)), parent, isMain, options);
  }
  return originalResolve.call(this, request, parent, isMain, options);
};

const { parseVoiceCommand, VOICE_INTENTS } = require(path.join(projectRoot, 'src/lib/nextgen/voice-intents.ts'));
const { pickVoiceIntent, routedCommandText, voiceIntentMenu } = require(path.join(projectRoot, 'src/lib/ai/voice-router.ts'));
const { splitForSpeech, readAloudText } = require(path.join(projectRoot, 'src/lib/nextgen/voice-speech.ts'));

test('export command carries the file type the person asked for', () => {
  const pdf = parseVoiceCommand('generate this report in pdf', 'en', { pathname: '/dashboard/reports' });
  assert.equal(pdf.action, 'export');
  assert.equal(pdf.exportFormat, 'pdf');
  assert.equal(pdf.href, '/dashboard/reports?export=pdf');

  const excel = parseVoiceCommand('export this report in excel', 'en', { pathname: '/dashboard/reports' });
  assert.equal(excel.action, 'export');
  assert.equal(excel.exportFormat, 'excel');
  assert.equal(excel.href, '/dashboard/reports?export=excel');

  const punjabi = parseVoiceCommand('ਇਹ ਰਿਪੋਰਟ ਐਕਸਲ ਵਿੱਚ', 'pa', { pathname: '/dashboard/reports' });
  assert.equal(punjabi.action, 'export');
  assert.equal(punjabi.exportFormat, 'excel');
});

test('the AI router menu lists every allowlisted screen id', () => {
  const menu = voiceIntentMenu();
  for (const intent of VOICE_INTENTS) {
    assert.ok(menu.includes(`${intent.id}: ${intent.label}`), intent.id);
  }
});

test('the AI router accepts only an id from the allowlist', () => {
  assert.equal(pickVoiceIntent('{"intent":"fees"}'), 'fees');
  assert.equal(pickVoiceIntent('{"intent":"salary"}'), 'salary');
  assert.equal(pickVoiceIntent('intent: budgets'), 'budgets');
  assert.equal(pickVoiceIntent('open fee'), null, 'an unknown word is not an id');
  assert.equal(pickVoiceIntent('{"intent":"delete_all"}'), null);
  assert.equal(pickVoiceIntent('{"intent":"/api/payments"}'), null);
  assert.equal(pickVoiceIntent('{"intent":null}'), null);
  assert.equal(pickVoiceIntent(''), null);
  assert.equal(pickVoiceIntent(null), null);
  assert.equal(pickVoiceIntent({ intent: 'fees' }), null, 'only text replies are read');
});

test('a routed id rebuilds a phrase in the spoken language', () => {
  assert.ok(routedCommandText('fees', 'en').toLowerCase().includes('fee'));
  assert.ok(routedCommandText('fees', 'pa').includes('ਫੀਸ'));
  assert.ok(routedCommandText('salary', 'hi').includes('वेतन'));
  assert.equal(routedCommandText('missing', 'en'), null);
});

test('speech is split into short pieces', () => {
  const long = 'This is one sentence. '.repeat(40);
  const chunks = splitForSpeech(long, 120);
  assert.ok(chunks.length > 1);
  for (const chunk of chunks) assert.ok(chunk.length <= 120, chunk);
  assert.equal(splitForSpeech('   ').length, 0);
  assert.deepEqual(splitForSpeech('Read this.'), ['Read this.']);
});

test('read aloud text is trimmed and capped', () => {
  assert.equal(readAloudText('  hello   world  '), 'hello world');
  assert.equal(readAloudText('x'.repeat(50), 10).length, 10);
  assert.equal(readAloudText(null), '');
});
