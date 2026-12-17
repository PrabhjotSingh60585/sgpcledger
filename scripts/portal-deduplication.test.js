/**
 * Exact behavior parity checks for the extracted shared portal helpers.
 * These tests verify display/validation only; they do not perform financial writes.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const formatters = require('../src/lib/indian-number-formatters.ts');
const { isValidIsoCalendarDate } = require('../src/lib/strict-iso-date.ts');
const { isZeroBalanceRow } = require('../src/lib/report-designer/row-filters.ts');

const legacyOptions = {
  inrRoundedFormatter: { style: 'currency', currency: 'INR', maximumFractionDigits: 0 },
  integerDecimalFormatter: { style: 'decimal', minimumFractionDigits: 0, maximumFractionDigits: 0 },
  inrWholeFormatter: { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 },
  twoDecimalFormatter: { style: 'decimal', minimumFractionDigits: 2, maximumFractionDigits: 2 },
  inrOptionalPaiseFormatter: { style: 'currency', currency: 'INR', minimumFractionDigits: 0 },
  inrMinimumPaiseFormatter: { style: 'currency', currency: 'INR', minimumFractionDigits: 2 },
  roundedNumberFormatter: { maximumFractionDigits: 0 },
  inrPaiseFormatter: { style: 'currency', currency: 'INR', maximumFractionDigits: 2 },
};
const amounts = [
  0, -0, 0.004, 0.005, 0.01, 0.5, 1.005, 4999.99, 5000, 5000.01, 12345678.91,
  -123456.75, Number.MAX_SAFE_INTEGER, 12345678901234567890n, '12345.67', NaN, Infinity, -Infinity,
];

for (const [name, options] of Object.entries(legacyOptions)) {
  test(name + ' exactly matches its prior per-module INR/decimal display options', () => {
    const original = new Intl.NumberFormat('en-IN', options);
    const shared = formatters[name];
    assert.deepEqual(shared.resolvedOptions(), original.resolvedOptions());
    for (const amount of amounts) {
      assert.equal(shared.format(amount), original.format(amount));
      assert.deepEqual(shared.formatToParts(amount), original.formatToParts(amount));
    }
  });
}

test('calendar validation preserves strict date format and UTC round-trip behavior', () => {
  const cases = [
    ['2026-12-17', true], ['2024-02-29', true], ['2000-02-29', true], ['1900-02-29', false],
    ['2026-02-29', false], ['2026-04-31', false], ['2026-00-01', false], ['2026-13-01', false],
    ['2026-01-00', false], ['2026-01-32', false], ['2026-1-01', false], ['2026/01/01', false],
    ['2026-01-01T00:00:00Z', false], [' 2026-01-01', false], ['', false], ['0099-01-01', false],
    ['0100-01-01', true], ['9999-12-31', true],
  ];
  for (const [value, expected] of cases) assert.equal(isValidIsoCalendarDate(value), expected, value);
});

test('PDF and Excel shared zero-balance predicate preserves existing row selection', () => {
  const cases = [
    [{}, false], [{ name: 'no balance key', paid: 0 }, false],
    [{ outstanding: 0 }, true], [{ 'Closing Funds': 'Rs. 0.00' }, true],
    [{ 'available_funds': '₹ 0.00', outstanding: null }, true],
    [{ 'opening balance': '', 'closing-balance': undefined }, true],
    [{ outstanding: '0', balance: 2 }, false], [{ outstanding: -0.01 }, false],
    [{ balance: '₹1,000.00' }, false], [{ balance: 'unknown' }, false],
    [{ balance: NaN }, false], [{ balance: Infinity }, false],
  ];
  for (const [row, expected] of cases) assert.equal(isZeroBalanceRow(row), expected);
});
