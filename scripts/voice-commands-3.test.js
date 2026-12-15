const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(relative) {
  const absolutePath = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  VOICE_INTENTS,
  VOICE_LANGUAGES,
  VOICE_COMMAND_EXAMPLES,
  parseVoiceCommand,
  extractVoiceParams,
  voiceExample,
} = loadTs('src/lib/nextgen/voice-intents.ts');

test('every intent is read-only and opens an allowlisted dashboard screen', () => {
  assert.equal(new Set(VOICE_INTENTS.map((intent) => intent.id)).size, VOICE_INTENTS.length);
  for (const intent of VOICE_INTENTS) {
    assert.ok(intent.route.startsWith('/dashboard/'), intent.id);
    assert.equal(intent.readOnly, true, intent.id);
    for (const language of ['en', 'hi', 'pa']) {
      assert.ok(intent.keywords[language].length > 0, `${intent.id} needs ${language} keywords`);
      assert.ok(intent.keywords[language].every((word) => word.trim().length > 0), intent.id);
    }
  }
  assert.equal(VOICE_LANGUAGES.length, 3);
});

test('the twelve briefed commands map to existing screens and filters', () => {
  const cases = [
    ['Open Fee Hub', 'en', { intentId: 'fees', href: '/dashboard/fee-management' }],
    ["Show today's fee collection", 'en', { intentId: 'fee-collection', href: '/dashboard/fee-management?tab=reports&report=daily-collection&date=today' }],
    ['Show pending fees of Class 5', 'en', { intentId: 'fee-outstanding', href: '/dashboard/fee-management?tab=reports&report=paid-unpaid&class=5' }],
    ['Generate salary draft', 'en', { intentId: 'salary', href: '/dashboard/salary?tab=drafts' }],
    ['Show budget balance', 'en', { intentId: 'budgets', href: '/dashboard/budgets?view=balance' }],
    ['Find voucher number 125', 'en', { intentId: 'vouchers', href: '/dashboard/accounts/day-book?voucher=125' }],
    ["Compare this month's expenses", 'en', { intentId: 'expenses', href: '/dashboard/expenses?compare=month' }],
    ['Show absent teachers', 'en', { intentId: 'attendance', href: '/dashboard/attendance?status=absent' }],
    ["Prepare today's substitution", 'en', { intentId: 'timetable', href: '/dashboard/timetable?tab=substitution' }],
  ];
  for (const [command, language, expected] of cases) {
    const result = parseVoiceCommand(command, language);
    assert.equal(result.status, 'ready', command);
    assert.equal(result.intentId, expected.intentId, command);
    assert.equal(result.href, expected.href, command);
    assert.equal(result.requiresConfirmation, false, command);
    assert.ok(result.spokenReply.length > 0, command);
  }
});

test('context commands act on the open screen only', () => {
  const exportResult = parseVoiceCommand('generate this report in pdf', 'en', { pathname: '/dashboard/reports/class-fee-summary' });
  assert.equal(exportResult.status, 'ready');
  assert.equal(exportResult.action, 'export');
  assert.equal(exportResult.href, '/dashboard/reports/class-fee-summary?export=pdf');

  const noScreen = parseVoiceCommand('generate this report in pdf', 'en');
  assert.equal(noScreen.status, 'unclear');
  assert.equal(noScreen.href, null);

  const read = parseVoiceCommand('read this document', 'en', { pathname: '/dashboard/dispatch' });
  assert.equal(read.status, 'ready');
  assert.equal(read.action, 'read-aloud');
  assert.equal(read.route, '/dashboard/dispatch');
});

test('language switch is an explicit, confirmed action', () => {
  const toPunjabi = parseVoiceCommand('change language to Punjabi', 'en');
  assert.equal(toPunjabi.status, 'ready');
  assert.equal(toPunjabi.action, 'language');
  assert.equal(toPunjabi.params.appLanguage, 'pa');
  assert.equal(toPunjabi.sensitive, true);

  const toHindi = parseVoiceCommand('switch language to hindi', 'en');
  assert.equal(toHindi.action, 'language');
  assert.equal(toHindi.params.appLanguage, null, 'Hindi is speech input only, not an interface language');

  const toEnglish = parseVoiceCommand('ਭਾਸ਼ਾ ਅੰਗਰੇਜ਼ੀ ਬਦਲੋ', 'pa');
  assert.equal(toEnglish.action, 'language');
  assert.equal(toEnglish.params.appLanguage, 'en');
});

test('multilingual screen names work in all three languages', () => {
  assert.equal(parseVoiceCommand('ਫੀਸ ਖੋਲ੍ਹੋ', 'pa').route, '/dashboard/fee-management');
  assert.equal(parseVoiceCommand('वेतन खोलो', 'hi').route, '/dashboard/salary');
  assert.equal(parseVoiceCommand('ਹਾਜ਼ਰੀ ਖੋਲ੍ਹੋ', 'pa').route, '/dashboard/attendance');
  assert.equal(parseVoiceCommand('ਬਜਟ ਖੋਲ੍ਹੋ', 'pa').route, '/dashboard/budgets');
  assert.equal(parseVoiceCommand('रिपोर्ट खोलो', 'hi').route, '/dashboard/reports');
});

test('filters are read in Latin, Gurmukhi and Devanagari digits', () => {
  assert.deepEqual(extractVoiceParams('pending fees of class 5'), { classNumber: 5 });
  assert.deepEqual(extractVoiceParams('ਕਲਾਸ ੫ ਦੀ ਫੀਸ'), { classNumber: 5 });
  assert.deepEqual(extractVoiceParams('कक्षा १२ की फीस'), { classNumber: 12 });
  assert.equal(extractVoiceParams('class 99').classNumber, undefined, 'out-of-range class is ignored');
  assert.deepEqual(extractVoiceParams("fee collection for December"), { month: '12' });
  assert.deepEqual(extractVoiceParams('ਅੱਜ ਦੀ ਵਸੂਲੀ'), { date: 'today' });
});

test('multiple destinations are not guessed', () => {
  assert.equal(parseVoiceCommand('open fee hub and show budget balance', 'en').status, 'unclear');
});

test('unsafe and unclear speech never guesses', () => {
  for (const [phrase, language] of [
    ['approve this salary', 'en'],
    ['pay now', 'en'],
    ['मंज़ूरी दो', 'hi'],
    ['ਭੁਗਤਾਨ ਕਰੋ', 'pa'],
  ]) {
    const result = parseVoiceCommand(phrase, language);
    assert.equal(result.status, 'blocked', phrase);
    assert.equal(result.route, null, phrase);
    assert.equal(result.href, null, phrase);
  }
  const unknown = parseVoiceCommand('purple elephant', 'en');
  assert.equal(unknown.status, 'unclear');
  assert.equal(unknown.route, null);
  const blank = parseVoiceCommand('   ', 'en');
  assert.equal(blank.status, 'unclear');
  const odd = parseVoiceCommand('open budget', 'klingon');
  assert.equal(odd.language, 'en');
  assert.equal(odd.status, 'ready');
});

test('no intent can reach a write or money route', () => {
  const forbidden = /(approve|disburse|payment|delete|\/api\/)/i;
  for (const intent of VOICE_INTENTS) {
    assert.ok(!forbidden.test(intent.route), intent.route);
  }
  const commands = VOICE_COMMAND_EXAMPLES.map((entry) => entry.command);
  assert.equal(commands.length, 12);
  for (const command of commands) {
    const result = parseVoiceCommand(command, 'en', { pathname: '/dashboard/reports' });
    assert.equal(result.status, 'ready', command);
    assert.ok(!forbidden.test(result.href || ''), command);
  }
});

test('examples are language specific', () => {
  assert.ok(voiceExample('pa', 'budgets').includes('ਬਜਟ'));
  assert.ok(voiceExample('hi', 'fees').includes('फीस'));
  assert.equal(voiceExample('en', 'missing-intent'), '');
});

const { resolveVoiceNavigation, isVoiceTargetAuthorized } = loadTs('src/lib/nextgen/voice-navigation.ts');
test('read-only examples execute without a second confirmation', () => {
  for (const [command, expected] of [
    ['Show December salary', '/dashboard/salary?tab=review&month=12'],
    ['Open voucher 105', '/dashboard/accounts/day-book?voucher=105'],
    ['Open payment voucher 105', '/dashboard/accounts/day-book?voucher=105&type=PAYMENT'],
    ['Show Class 7 outstanding fees', '/dashboard/fee-management?tab=reports&report=paid-unpaid&class=7'],
    ["Open today's Day Book", '/dashboard/accounts/day-book?date=today'],
    ['Print preview of Cash Book', '/dashboard/reports?reportId=accounting_cash_book&mode=preview'],
    ['ਕਲਾਸ ੭ ਦੀ ਬਕਾਇਆ ਫੀਸ ਦਿਖਾਓ', '/dashboard/fee-management?tab=reports&report=paid-unpaid&class=7'],
    ['वाउचर १०५ खोलो', '/dashboard/accounts/day-book?voucher=105'],
    ['Show employee Jaspreet Singh', '/dashboard/staff?tab=directory&search=jaspreet+singh'],
    ['Open student Manpreet Singh', '/dashboard/student-management?search=manpreet+singh'],
  ]) {
    const result = parseVoiceCommand(command, 'en');
    assert.equal(result.href, expected, command);
    assert.equal(result.requiresConfirmation, false, command);
  }
});
test('follow-up filters retain the last view without starting a new operation', () => {
  const previous = parseVoiceCommand('Show Class 7 outstanding fees', 'en');
  const result = parseVoiceCommand('class 8', 'en', { previous });
  assert.equal(result.href, '/dashboard/fee-management?tab=reports&report=paid-unpaid&class=8');
  assert.equal(parseVoiceCommand('class 8', 'en').status, 'unclear');
});
test('navigation is authorized against the exact registered destination', () => {
  const cmd = (path, label) => ({ path, label, code: 'X', module: label });
  const result = parseVoiceCommand('Show Class 7 outstanding fees', 'en');
  assert.equal(isVoiceTargetAuthorized(result, [cmd('/dashboard/fee-management?tab=collect','Fee counter')]), false);
  assert.equal(isVoiceTargetAuthorized(result, [cmd('/dashboard/fee-management','Fee Hub')]), false);
  assert.equal(isVoiceTargetAuthorized(result, [cmd('/dashboard/fee-management?tab=reports','Fee reports')]), true);
  const local = parseVoiceCommand('Open Transport Register', 'en');
  const mapped = resolveVoiceNavigation(local, 'Open Transport Register', [cmd('/dashboard/transport?tab=register','Transport Register')], []);
  assert.equal(mapped.href, '/dashboard/transport?tab=register');
  assert.equal(isVoiceTargetAuthorized(mapped, []), false);
  assert.equal(parseVoiceCommand('delete payment voucher 105', 'en').status, 'blocked');
  assert.equal(parseVoiceCommand('post journal voucher 105', 'en').status, 'blocked');
});
