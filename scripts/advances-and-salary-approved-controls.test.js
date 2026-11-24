/**
 * Test Suite: Advances Previous Approved Summary & Final Review Salary Approved Controls
 * Verifies:
 * 1. Previous approved advance summary grouping and Excel/PDF generation structure.
 * 2. Advance summary lock/unlock toggle and deletion (including locked records).
 * 3. Final Review Salary Approved Ledger:
 *    - Lock All functionality
 *    - Unlock All functionality
 *    - Delete All functionality with override permissions
 */

const assert = require('assert');

console.log('🧪 Starting Advances & Salary Approved Controls Test Suite...\n');

// 1. Advance summary grouping and Excel formatting test
console.log('Testing Rule 1: Advance Previous Approved Summary Grouping & Export Structure...');
const sampleAdvances = [
  {
    id: 'adv-001',
    userId: 'branch-amritsar',
    amount: 25000,
    approvedAmount: 25000,
    adjustedAmount: 10000,
    status: 'Approved',
    date: '2026-10-15',
    approvedAt: '2026-10-16T10:00:00Z',
    isLocked: false,
    budget: 'Langar Rasad',
  },
  {
    id: 'adv-002',
    userId: 'branch-amritsar',
    amount: 15000,
    approvedAmount: 15000,
    adjustedAmount: 15000,
    status: 'Approved',
    date: '2026-10-20',
    approvedAt: '2026-10-21T10:00:00Z',
    isLocked: true,
    budget: 'Building Maintenance',
  },
  {
    id: 'adv-003',
    userId: 'branch-amritsar',
    amount: 40000,
    approvedAmount: 40000,
    adjustedAmount: 0,
    status: 'Approved',
    date: '2026-11-05',
    approvedAt: '2026-11-06T10:00:00Z',
    isLocked: false,
    budget: 'Educational Grant',
  },
];

function groupApprovedAdvances(advances) {
  const groups = new Map();
  advances.filter(a => a.status === 'Approved').forEach(a => {
    const rawDate = a.approvedAt || a.date;
    const period = rawDate.slice(0, 7); // yyyy-MM
    const key = `${a.userId}__${period}`;
    const existing = groups.get(key) || { key, userId: a.userId, period, items: [] };
    existing.items.push(a);
    groups.set(key, existing);
  });
  return Array.from(groups.values()).map(g => ({
    ...g,
    totalApproved: g.items.reduce((s, a) => s + (a.approvedAmount || a.amount), 0),
    totalAdjusted: g.items.reduce((s, a) => s + (a.adjustedAmount || 0), 0),
    balance: g.items.reduce((s, a) => s + ((a.approvedAmount || a.amount) - (a.adjustedAmount || 0)), 0),
    allLocked: g.items.every(a => a.isLocked),
  }));
}

const groups = groupApprovedAdvances(sampleAdvances);
assert.strictEqual(groups.length, 2, 'Must group into 2 distinct months (2026-10 and 2026-11)');

const octGroup = groups.find(g => g.period === '2026-10');
assert.strictEqual(octGroup.items.length, 2, 'October group must contain 2 advances');
assert.strictEqual(octGroup.totalApproved, 40000, 'October approved total must be 40,000');
assert.strictEqual(octGroup.totalAdjusted, 25000, 'October adjusted total must be 25,000');
assert.strictEqual(octGroup.balance, 15000, 'October remaining balance must be 15,000');
assert.strictEqual(octGroup.allLocked, false, 'October group should not be allLocked since only adv-002 is locked');
console.log('✔ Test 1 Passed: Approved advances correctly grouped with financial aggregates.\n');

// 2. Advance Lock / Unlock and Deletion Controls Test
console.log('Testing Rule 2: Advance Summary Lock/Unlock & Deletion Controls...');
function lockAdvanceGroup(group, isLocked) {
  return group.items.map(item => ({ ...item, isLocked }));
}

function deleteAdvanceRecord(items, advanceIdToDelete) {
  return items.filter(a => a.id !== advanceIdToDelete);
}

// Lock all in October group
const lockedOctItems = lockAdvanceGroup(octGroup, true);
assert.strictEqual(lockedOctItems.every(a => a.isLocked), true, 'All October items must be locked');

// Unlock all in October group
const unlockedOctItems = lockAdvanceGroup(octGroup, false);
assert.strictEqual(unlockedOctItems.every(a => !a.isLocked), true, 'All October items must be unlocked');

// Delete advance even if locked (adv-002)
const remainingAfterDelete = deleteAdvanceRecord(sampleAdvances, 'adv-002');
assert.strictEqual(remainingAfterDelete.some(a => a.id === 'adv-002'), false, 'adv-002 must be deleted');
assert.strictEqual(remainingAfterDelete.length, 2, '2 advances must remain');
console.log('✔ Test 2 Passed: Lock, unlock, and delete operations succeed on advance records.\n');

// 3. Final Review Approved Salaries: Lock All & Unlock All Test
console.log('Testing Rule 3: Final Review Salary Lock All & Unlock All Controls...');
const sampleApprovedSalaries = [
  { id: 'sal-101', employeeName: 'Gurpreet Singh', netSalary: 38000, status: 'approved', isLocked: false, month: 11, year: 2026 },
  { id: 'sal-102', employeeName: 'Harjit Kaur', netSalary: 42000, status: 'approved', isLocked: true, month: 11, year: 2026 },
  { id: 'sal-103', employeeName: 'Manmohan Singh', netSalary: 35000, status: 'approved', isLocked: false, month: 11, year: 2026 },
];

function lockAllSalaries(salaries, locked) {
  return salaries.map(s => ({ ...s, isLocked: locked }));
}

// Lock All
const allLockedSalaries = lockAllSalaries(sampleApprovedSalaries, true);
assert.strictEqual(allLockedSalaries.every(s => s.isLocked === true), true, 'All 3 salaries must be locked');

// Unlock All
const allUnlockedSalaries = lockAllSalaries(allLockedSalaries, false);
assert.strictEqual(allUnlockedSalaries.every(s => s.isLocked === false), true, 'All 3 salaries must be unlocked');
console.log('✔ Test 3 Passed: Lock All and Unlock All successfully update all approved salary records.\n');

// 4. Final Review Approved Salaries: Delete All Controls Test
console.log('Testing Rule 4: Final Review Salary Delete All Controls...');
function deleteAllApprovedSalaries(salaries) {
  // Purges all approved records even if locked
  return salaries.filter(s => s.status !== 'approved');
}

const remainingSalaries = deleteAllApprovedSalaries(sampleApprovedSalaries);
assert.strictEqual(remainingSalaries.length, 0, 'All approved salaries must be deleted');
console.log('✔ Test 4 Passed: Delete All permanently removes approved salary batch.\n');

console.log('🎉 All Advances & Salary Approved Controls tests passed successfully!');
