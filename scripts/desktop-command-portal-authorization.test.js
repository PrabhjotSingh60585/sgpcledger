const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const sourcePath = path.join(__dirname, '..', 'src', 'lib', 'desktop-command-registry.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleShim = { exports: {} };
const mocks = {
  './sgpc-search': { indexSearchText: (value) => value, searchScore: () => 0 },
  './central-permission-registry': { CENTRAL_SLIDE_REGISTRY: [] },
  './desktop-entry': { getDesktopEntryRedirect: () => null },
};
vm.runInNewContext(compiled, {
  module: moduleShim,
  exports: moduleShim.exports,
  require: (specifier) => mocks[specifier] ?? {},
  Set,
  Map,
});

const {
  SGPC_GATEWAY_COMMANDS,
  getAuthorizedCategories,
  getModulesForCategory,
  isCommandAuthorizedForPortal,
} = moduleShim.exports;

const categoryIds = (portal) => Array.from(getAuthorizedCategories(portal), (category) => category.id);
const command = (code) => SGPC_GATEWAY_COMMANDS.find((item) => item.code === code);

test('student portal exposes only its explicitly allowed desktop categories', () => {
  assert.deepEqual(categoryIds('student'), ['home', 'academics', 'system']);
  assert.equal(getModulesForCategory('finance', 'student').length, 0);
  assert.ok(getModulesForCategory('academics', 'student').some((item) => item.path === '/dashboard/e-learning'));
  assert.equal(isCommandAuthorizedForPortal(command('SRK'), 'student'), false);
});

test('developer portal stays within home, infrastructure, governance, and system categories', () => {
  assert.deepEqual(categoryIds('developer'), ['home', 'infrastructure', 'governance', 'system']);
  assert.equal(getModulesForCategory('finance', 'developer').length, 0);
  assert.equal(isCommandAuthorizedForPortal(command('DEV'), 'developer'), true);
  assert.equal(isCommandAuthorizedForPortal(command('DEV'), 'branch'), false);
});

test('branch portal retains permitted finance commands and excludes developer-only commands', () => {
  assert.ok(getModulesForCategory('finance', 'branch').some((item) => item.path === '/dashboard/accounts?tab=day_book'));
  assert.equal(isCommandAuthorizedForPortal(command('DEV'), 'branch'), false);
});
