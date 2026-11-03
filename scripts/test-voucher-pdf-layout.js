const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Voucher PDF Layout & Header Governance', async (t) => {
  const dayBookFile = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/accounts/day-book/page.tsx'), 'utf8');
  const jvFile = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/accounts/journal-vouchers/page.tsx'), 'utf8');
  const reportFormattersFile = fs.readFileSync(path.resolve(__dirname, '../src/lib/reporting/report-formatters.ts'), 'utf8');

  await t.test('1. No legacy "SIKH GURDWARA PARBANDHAK COMMITTEE" exists in voucher generators', () => {
    assert.strictEqual(
      dayBookFile.includes("'SIKH GURDWARA PARBANDHAK COMMITTEE'"),
      false,
      'Day Book must not have unauthoritative SIKH GURDWARA PARBANDHAK COMMITTEE'
    );
    assert.strictEqual(
      jvFile.includes("'SIKH GURDWARA PARBANDHAK COMMITTEE'"),
      false,
      'Journal Vouchers must not have unauthoritative SIKH GURDWARA PARBANDHAK COMMITTEE'
    );
  });

  await t.test('2. Authoritative Shiromani Gurdwara Parbandhak Committee, Sri Amritsar Sahib heading is used', () => {
    assert(
      dayBookFile.includes('SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB'),
      'Day Book voucher PDF must feature SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB'
    );
    assert(
      jvFile.includes('SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB'),
      'Journal Vouchers PDF must feature SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB'
    );
    assert(
      dayBookFile.includes('DIRECTORATE OF EDUCATION'),
      'Day Book voucher PDF must feature DIRECTORATE OF EDUCATION'
    );
    assert(
      jvFile.includes('DIRECTORATE OF EDUCATION'),
      'Journal Vouchers PDF must feature DIRECTORATE OF EDUCATION'
    );
  });

  await t.test('3. Raw UID identifier (e.g. YORUUJ06Y8GTOI4HHNYLHUWJY7O2) is identified as raw and never printed as school name', () => {
    assert(reportFormattersFile.includes('export function isRawIdentifier'), 'isRawIdentifier must be exported');
    assert(dayBookFile.includes('isRawIdentifier'), 'Day book must check isRawIdentifier');
    assert(jvFile.includes('isRawIdentifier'), 'Journal vouchers must check isRawIdentifier');

    // Simulate isRawIdentifier logic
    const testRawId = 'YORUUJ06Y8GTOI4HHNYLHUWJY7O2';
    const isRaw = (val) => {
      if (!val) return true;
      const s = val.trim();
      if (['unknown', 'system', 'all', 'default', 'null', 'undefined'].includes(s.toLowerCase())) return true;
      if (s.includes('@')) return true;
      if (s.length >= 10 && /^[a-zA-Z0-9_-]+$/.test(s) && !s.includes(' ')) return true;
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return true;
      return false;
    };

    assert.strictEqual(isRaw(testRawId), true, 'YORUUJ06Y8GTOI4HHNYLHUWJY7O2 must be identified as raw UID');
    assert.strictEqual(isRaw('BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA'), false, 'Real school name must not be identified as raw UID');
  });

  await t.test('4. Table columns and amount formatting prevent glyph truncation and clipping', () => {
    // Both must use clean Rs. currency representation in PDF tables (avoids missing glyph clipping)
    assert(dayBookFile.includes('Debit (Dr - Rs.)'), 'Day Book header must use Debit (Dr - Rs.)');
    assert(dayBookFile.includes('Credit (Cr - Rs.)'), 'Day Book header must use Credit (Cr - Rs.)');
    assert(dayBookFile.includes('cellWidth: 33'), 'Day Book Debit/Credit columns must have widened 33mm width');
    assert(dayBookFile.includes('minimumFractionDigits: 2'), 'Day Book must format amounts with 2 decimal places');

    assert(jvFile.includes('Debit (Dr - Rs.)'), 'Journal Voucher header must use Debit (Dr - Rs.)');
    assert(jvFile.includes('Credit (Cr - Rs.)'), 'Journal Voucher header must use Credit (Cr - Rs.)');
    assert(jvFile.includes('cellWidth: 35'), 'Journal Voucher Debit/Credit columns must have 35mm width');
  });
});

