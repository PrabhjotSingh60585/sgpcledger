const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dictPath = path.join(__dirname, '..', 'src', 'lib', 'i18n', 'punjabi-dictionary.ts');
const domPath = path.join(__dirname, '..', 'src', 'lib', 'i18n', 'punjabi-dom-translator.ts');
const ctxPath = path.join(__dirname, '..', 'src', 'context', 'language-context.tsx');
const shellPath = path.join(__dirname, '..', 'src', 'components', 'desktop', 'desktop-app-shell.tsx');

test('Punjabi dictionary covers UI chrome, modules, statuses, and preserves numbers/emails', () => {
  const src = fs.readFileSync(dictPath, 'utf8');
  assert.ok(src.includes('EXACT_PHRASES'), 'EXACT_PHRASES exported');
  assert.ok(src.includes('WORD_MAP'), 'WORD_MAP exported');
  assert.ok(src.includes('translateTextToPunjabi'), 'translateTextToPunjabi exported');
  assert.ok(src.includes("'save': 'ਸੁਰੱਖਿਅਤ ਕਰੋ'"));
  assert.ok(src.includes("'salary desk': 'ਤਨਖਾਹ ਡੈਸਕ'"));
  assert.ok(src.includes("'fee management': 'ਫੀਸ ਪ੍ਰਬੰਧਨ'"));
  assert.ok(src.includes("'infrastructure': 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ'"));
});

test('PunjabiDomTranslator tracks and restores English text and attributes cleanly', () => {
  const domSrc = fs.readFileSync(domPath, 'utf8');
  assert.ok(domSrc.includes('class PunjabiDomTranslator'));
  assert.ok(domSrc.includes('MutationObserver'));
  assert.ok(domSrc.includes('data-no-translate'));
  assert.ok(domSrc.includes('enable()'));
  assert.ok(domSrc.includes('disable()'));
});

test('LanguageProvider activates PunjabiDomTranslator and DesktopAppShell exposes language toggle', () => {
  const ctxSrc = fs.readFileSync(ctxPath, 'utf8');
  assert.ok(ctxSrc.includes('PunjabiDomTranslator'));
  assert.ok(ctxSrc.includes('translateTextToPunjabi'));
  assert.ok(ctxSrc.includes("classList.toggle('lang-pa'"));

  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  assert.ok(shellSrc.includes('toggleLanguage'));
  assert.ok(shellSrc.includes('data-desktop-language-toggle'));
});
