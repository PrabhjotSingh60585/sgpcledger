const assert = require('assert');
const { format } = require('date-fns');

// Import the logic tested in date-utils
function parseSafeDate(val) {
  if (!val) return null;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'object' && val !== null) {
    if (typeof val.toDate === 'function') {
      try {
        const d = val.toDate();
        return isNaN(d.getTime()) ? null : d;
      } catch {
        return null;
      }
    }
    if (typeof val.seconds === 'number') {
      const d = new Date(val.seconds * 1000);
      return isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof val === 'string') {
    const cleaned = val.trim();
    if (!cleaned) return null;

    const ymd = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymd) {
      const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      return isNaN(d.getTime()) ? null : d;
    }

    const dmy = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
      const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
      return isNaN(d.getTime()) ? null : d;
    }

    const d = new Date(cleaned);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function safeFormat(val, formatStr, fallback = '—') {
  const d = parseSafeDate(val);
  if (!d) return fallback;
  try {
    return format(d, formatStr);
  } catch {
    return fallback;
  }
}

console.log('--- RUNNING ADVANCES SAFE DATE TESTS ---');

// Test 1: Malformed dates that throw RangeError when passed to format(new Date(...))
const rangeErrorDates = [
  undefined,
  'Invalid Date',
  'invalid-string',
  NaN,
];

for (const badVal of rangeErrorDates) {
  let threw = false;
  try {
    const d = new Date(badVal);
    format(d, 'dd/MM/yyyy');
  } catch (err) {
    threw = true;
  }
  assert(threw, `Expected raw format(new Date(${JSON.stringify(badVal)})) to throw RangeError`);
}
console.log('✓ Confirmed raw date-fns format throws RangeError on invalid time values');

// Test 2: safeFormat never throws RangeError and returns fallback for all malformed/empty inputs
const allMalformedOrEmpty = [
  null,
  undefined,
  '',
  '   ',
  'Invalid Date',
  'invalid-string',
  NaN,
  {},
  { invalid: true },
];

for (const badVal of allMalformedOrEmpty) {
  const result = safeFormat(badVal, 'dd/MM/yyyy', '—');
  assert.strictEqual(result, '—', `safeFormat should return fallback '—' for ${JSON.stringify(badVal)}`);
}
console.log('✓ safeFormat handled all malformed and null/empty inputs without throwing RangeError');

// Test 3: Valid ISO strings and standard formats
const validIso = '2026-05-15';
assert.strictEqual(safeFormat(validIso, 'dd/MM/yyyy'), '15/05/2026');
const validDmy = '15/05/2026';
assert.strictEqual(safeFormat(validDmy, 'yyyy-MM-dd'), '2026-05-15');
console.log('✓ Formatted valid ISO date string properly without timezone day-shifting');

// Test 4: Firestore Timestamp objects ({ seconds, nanoseconds } or { toDate() })
const firestoreTimestampWithSeconds = { seconds: 1712345678, nanoseconds: 0 };
const dateFromSeconds = new Date(firestoreTimestampWithSeconds.seconds * 1000);
const expectedFromSeconds = format(dateFromSeconds, 'dd/MM/yyyy');
assert.strictEqual(safeFormat(firestoreTimestampWithSeconds, 'dd/MM/yyyy'), expectedFromSeconds);

const firestoreTimestampWithToDate = {
  toDate: () => new Date('2026-08-20T10:00:00Z'),
};
assert.strictEqual(safeFormat(firestoreTimestampWithToDate, 'dd/MM/yyyy'), format(new Date('2026-08-20T10:00:00Z'), 'dd/MM/yyyy'));
console.log('✓ Successfully supported Firestore Timestamp representations');

// Test 5: Simulation of Table Cell Renderer in columns.tsx
const mockRows = [
  { original: { id: 'adv-1', date: '2026-01-10', budget: 'Langars' } },
  { original: { id: 'adv-2', date: null, budget: 'Education' } },
  { original: { id: 'adv-3', date: undefined, budget: 'Admin' } },
  { original: { id: 'adv-4', date: '', budget: 'Building' } },
  { original: { id: 'adv-5', date: 'Invalid Date', budget: 'Relief' } },
  { original: { id: 'adv-6', date: { seconds: 1712345678 }, budget: 'Medical' } },
];

const cellRenderer = ({ row }) => safeFormat(row.original.date, 'dd/MM/yyyy', '—');

const renderedOutputs = mockRows.map(r => cellRenderer({ row: r }));
assert.strictEqual(renderedOutputs[0], '10/01/2026');
assert.strictEqual(renderedOutputs[1], '—');
assert.strictEqual(renderedOutputs[2], '—');
assert.strictEqual(renderedOutputs[3], '—');
assert.strictEqual(renderedOutputs[4], '—');
assert.strictEqual(renderedOutputs[5], expectedFromSeconds);

console.log('✓ Simulated TanStack Table row renderers with zero errors:');
renderedOutputs.forEach((output, idx) => {
  console.log(`  Row ${idx + 1} (${JSON.stringify(mockRows[idx].original.date)}): ${output}`);
});

console.log('\nALL ADVANCES SAFE DATE TESTS PASSED SUCCESSFULLY!');
