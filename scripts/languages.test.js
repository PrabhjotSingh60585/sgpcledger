import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  isSupportedLanguage,
  toLocalizedDigitsForLanguage,
} from '../src/lib/i18n/languages.ts';

test('supports strictly English and Punjabi only', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 2);
  assert.equal(isSupportedLanguage('en'), true);
  assert.equal(isSupportedLanguage('pa'), true);
  assert.equal(isSupportedLanguage('hi'), false);
  assert.equal(isSupportedLanguage('ur'), false);
  assert.equal(isSupportedLanguage('mr'), false);
  assert.equal(getLanguageMeta('pa').dir, 'ltr');
  assert.equal(getLanguageMeta('hi').code, 'en');
});

test('localizes digits to Gurmukhi only for Punjabi', () => {
  assert.equal(toLocalizedDigitsForLanguage('2026', 'pa'), '੨੦੨੬');
  assert.equal(toLocalizedDigitsForLanguage('2026', 'en'), '2026');
});
