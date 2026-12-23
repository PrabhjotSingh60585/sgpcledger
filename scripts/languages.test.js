import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  isSupportedLanguage,
  toLocalizedDigitsForLanguage,
  translateText,
} from '../src/lib/i18n/languages.ts';

test('supports 8 languages including Hindi, Punjabi and RTL Urdu', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 8);
  assert.equal(isSupportedLanguage('hi'), true);
  assert.equal(isSupportedLanguage('pa'), true);
  assert.equal(isSupportedLanguage('mr'), true);
  assert.equal(isSupportedLanguage('gu'), true);
  assert.equal(isSupportedLanguage('bn'), true);
  assert.equal(isSupportedLanguage('ta'), true);
  assert.equal(isSupportedLanguage('ur'), true);
  assert.equal(isSupportedLanguage('xx'), false);
  assert.equal(getLanguageMeta('ur').dir, 'rtl');
  assert.equal(getLanguageMeta('hi').dir, 'ltr');
});

test('translates core ERP terms into Hindi and other languages without corrupting numbers', () => {
  assert.equal(translateText('Fee Management', 'hi'), 'शुल्क (फ़ीस) प्रबंधन');
  assert.equal(translateText('Financial Accounting Centre', 'hi'), 'वित्तीय लेखांकन केंद्र');
  assert.equal(translateText('Salary Approval', 'hi'), 'वेतन अनुमोदन');
  assert.equal(translateText('Dashboard', 'mr'), 'डॅशबोर्ड');
  assert.equal(translateText('Dashboard', 'gu'), 'ડેશબોર્ડ');
  assert.equal(translateText('Dashboard', 'bn'), 'ড্যাশবোর্ড');
  assert.equal(translateText('Dashboard', 'ta'), 'டாஷ்போர்டு');
  assert.equal(translateText('Dashboard', 'ur'), 'ڈیش بورڈ');
  assert.equal(translateText('₹2,67,912', 'hi'), '₹2,67,912');
  assert.equal(translateText('Fee Management', 'en'), 'Fee Management');
});

test('localizes digits properly per script', () => {
  assert.equal(toLocalizedDigitsForLanguage('2026', 'hi'), '२०२६');
  assert.equal(toLocalizedDigitsForLanguage('2026', 'pa'), '੨੦੨੬');
  assert.equal(toLocalizedDigitsForLanguage('2026', 'gu'), '૨૦૨૬');
  assert.equal(toLocalizedDigitsForLanguage('2026', 'bn'), '২০২৬');
  assert.equal(toLocalizedDigitsForLanguage('2026', 'ur'), '۲۰۲۶');
  assert.equal(toLocalizedDigitsForLanguage('2026', 'en'), '2026');
});
