const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const absolutePath = path.resolve(__dirname, '../src/lib/cash-in-hand.ts');
const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = new Module(absolutePath, module);
loaded.filename = absolutePath;
loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
loaded._compile(compiled, absolutePath);
const { validDateKey, isBankClosure, cashHandoverDueDate, calculateHandoverPosition, resolveFineCustodian } = loaded.exports;

test('rejects impossible banking dates', () => {
  assert.equal(validDateKey('2026-02-30'), false);
  assert.equal(validDateKey('2026-02-28'), true);
});

test('observes Sunday and second/fourth Saturday bank closures', () => {
  assert.equal(isBankClosure('2026-11-22'), true); // Sunday
  assert.equal(isBankClosure('2026-11-14'), true); // 2nd Saturday
  assert.equal(isBankClosure('2026-11-28'), true); // 4th Saturday
  assert.equal(isBankClosure('2026-11-21'), false); // 3rd Saturday
});

test('grace is two banking days, not two calendar days', () => {
  assert.equal(cashHandoverDueDate('2026-11-13'), '2026-11-17');
  assert.equal(cashHandoverDueDate('2026-11-20'), '2026-11-23');
  assert.equal(cashHandoverDueDate('2026-11-20', ['2026-11-23']), '2026-11-24');
});

test('assesses INR 10 per commenced INR 1000 after deadline only once', () => {
  const noFine = calculateHandoverPosition(15000, [], '2026-11-20', '2026-11-23');
  assert.equal(noFine.penalty, 0);
  const late = calculateHandoverPosition(15000, [], '2026-11-20', '2026-11-24');
  assert.equal(late.penalty, 150);
  assert.equal(late.pending, 15000);
  assert.equal(calculateHandoverPosition(15001, [], '2026-11-20', '2026-11-24').penalty, 160);
});

test('first handover exists before any bank deposit and remains in staff custody', () => {
  const cashAmount = 8500;
  const handedOver = calculateHandoverPosition(cashAmount, [], '2026-11-20', '2026-11-20');
  assert.equal(handedOver.deposited, 0);
  assert.equal(handedOver.pending, cashAmount);
  assert.equal(handedOver.state, 'IN_CUSTODY');
  assert.equal(handedOver.penalty, 0);

  // Only the later verified bank transfer clears the existing custody record.
  const afterDeposit = calculateHandoverPosition(cashAmount, [
    { amount: cashAmount, verifiedDate: '2026-11-23' },
  ], '2026-11-20', '2026-11-23');
  assert.equal(afterDeposit.deposited, cashAmount);
  assert.equal(afterDeposit.pending, 0);
  assert.equal(afterDeposit.state, 'DEPOSITED');
  assert.equal(afterDeposit.penalty, 0);
});

test('late confirmed deposits retain assessment while timely deposits do not', () => {
  const late = calculateHandoverPosition(15000, [{ amount: 15000, verifiedDate: '2026-11-24' }], '2026-11-20', '2026-11-25');
  assert.equal(late.pending, 0);
  assert.equal(late.penalty, 150);
  const onTime = calculateHandoverPosition(15000, [{ amount: 15000, verifiedDate: '2026-11-23' }], '2026-11-20', '2026-11-25');
  assert.equal(onTime.penalty, 0);
});

test('documented waiver suppresses penalty without modifying cash balances', () => {
  const result = calculateHandoverPosition(15000, [], '2026-11-20', '2026-11-25', [], true);
  assert.equal(result.penalty, 0);
  assert.equal(result.pending, 15000);
  assert.equal(result.waived, true);
});

test('second handover changes current custodian without resetting original deadline', () => {
  const stages = [
    { round: 1, cashierEmployeeId: 'cashier', cashierName: 'Cashier',
      receivingEmployeeId: 'staffA', receivingName: 'Staff A',
      occurredAt: '2026-11-20T10:00:00.000Z' },
    { round: 2, cashierEmployeeId: 'staffA', cashierName: 'Staff A',
      receivingEmployeeId: 'staffB', receivingName: 'Staff B',
      occurredAt: '2026-11-23T12:00:00.000Z' },
  ];
  assert.equal(cashHandoverDueDate('2026-11-20'), '2026-11-23');
  assert.deepEqual(resolveFineCustodian(stages, '2026-11-23'),
    { employeeId: 'staffB', employeeName: 'Staff B' });
  assert.equal(calculateHandoverPosition(15000, [], '2026-11-20', '2026-11-24').penalty, 150);
});

test('late second handover cannot move the fine away from staff holding cash on due date', () => {
  const stages = [
    { round: 1, cashierEmployeeId: 'cashier', cashierName: 'Cashier',
      receivingEmployeeId: 'staffA', receivingName: 'Staff A',
      occurredAt: '2026-11-20T10:00:00.000Z' },
    { round: 2, cashierEmployeeId: 'staffA', cashierName: 'Staff A',
      receivingEmployeeId: 'staffB', receivingName: 'Staff B',
      occurredAt: '2026-11-24T10:00:00.000Z' },
  ];
  assert.deepEqual(resolveFineCustodian(stages, '2026-11-23'),
    { employeeId: 'staffA', employeeName: 'Staff A' });
});

test('cash handover creation is server-confirmed and safe to retry after a lost response', () => {
  const route = fs.readFileSync(path.resolve(__dirname, '../src/app/api/fees/cash-in-hand/route.ts'), 'utf8');
  const desk = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/cash-in-hand-desk.tsx'), 'utf8');

  assert.match(route, /doc\(requestId\)/, 'the client request key must define a stable handover document');
  assert.match(route, /matchesRequest\(existing\)/, 'a duplicate request must match the original payload');
  assert.match(route, /tx\.get\(recordRef\)/, 'the reservation transaction must resolve concurrent retries');
  assert.match(route, /tx\.create\(auditRef/, 'handover and audit record must commit atomically');
  assert.match(route, /summarizeFeeCounterReceipts\([\s\S]*?\)\.cashAmount/, 'server validation must use the same verified receipt rules as the preview');
  assert.match(desk, /sgpc_cash_handover_create_pending_/, 'retry key must survive a page reload');
  assert.match(desk, /requestId, cashierEmployeeId/, 'the request key must be sent to the server');
  assert.match(desk, /Cash handover was not confirmed/, 'a failed create must be reported as unconfirmed');
  assert.doesNotMatch(desk, /Saved locally \(offline sync queued\)/, 'an uncommitted local row must not be reported as recorded');
});
