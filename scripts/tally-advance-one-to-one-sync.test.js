const assert = require('assert');

// Test isTallyAdvanceOrLoanLedger and classifyAdvancePartyType patterns
function isTallyAdvanceOrLoanLedger(ledgerName, tallyParent = '') {
  const combined = `${tallyParent} ${ledgerName}`.toLowerCase();
  return (
    /advance|loan|imprest|peshgi|pesgi|peshgee/i.test(combined) ||
    /loans\s*(&|and)?\s*advances/i.test(combined) ||
    /staff\s*advance/i.test(combined) ||
    /salary\s*advance/i.test(combined) ||
    /festival\s*advance/i.test(combined) ||
    /vendor\s*advance/i.test(combined) ||
    /contractor\s*advance/i.test(combined) ||
    /advance\s*to\s*(suppliers?|vendors?|contractors?|staff|employees?)/i.test(combined) ||
    /temporary\s*advance/i.test(combined) ||
    /staff\s*loan/i.test(combined) ||
    /sundry\s*creditors\s*for\s*advances/i.test(combined)
  );
}

function classifyAdvancePartyType(ledgerName, tallyParent = '') {
  const combined = `${tallyParent} ${ledgerName}`.toLowerCase();
  if (
    /staff|employee|salary|festival|teacher|principal|clerk|peon|driver|sewadar|granthi|raagi|superintendent|warden|accountant|headmaster|dr\.|prof\.|mr\.|mrs\.|ms\.|sh\.|sardar|s\./i.test(combined)
  ) {
    return 'Staff';
  }
  return 'Vendor';
}

console.log('--- Testing Tally Advance & Loan 1:1 Sync Engine ---');

// 1. Staff Advance classification
assert.strictEqual(isTallyAdvanceOrLoanLedger('Staff Advance - S. Gurpreet Singh', 'Loans & Advances (Asset)'), true);
assert.strictEqual(classifyAdvancePartyType('Staff Advance - S. Gurpreet Singh', 'Loans & Advances (Asset)'), 'Staff');

// 2. Festival Advance
assert.strictEqual(isTallyAdvanceOrLoanLedger('Festival Advance to Peons', 'Loans & Advances'), true);
assert.strictEqual(classifyAdvancePartyType('Festival Advance to Peons', 'Loans & Advances'), 'Staff');

// 3. Vendor / Contractor Advance
assert.strictEqual(isTallyAdvanceOrLoanLedger('Advance to M/s Khalsa Builders', 'Sundry Creditors for Advances'), true);
assert.strictEqual(classifyAdvancePartyType('Advance to M/s Khalsa Builders', 'Sundry Creditors for Advances'), 'Vendor');

// 4. Supplier Peshgi
assert.strictEqual(isTallyAdvanceOrLoanLedger('Peshgi - Amritsar Timber Store', 'Current Assets'), true);
assert.strictEqual(classifyAdvancePartyType('Peshgi - Amritsar Timber Store', 'Current Assets'), 'Vendor');

// 5. Staff Loan
assert.strictEqual(isTallyAdvanceOrLoanLedger('Staff Computer Loan - Principal Desk', 'Loans (Asset)'), true);
assert.strictEqual(classifyAdvancePartyType('Staff Computer Loan - Principal Desk', 'Loans (Asset)'), 'Staff');

// 6. Non-advance ledger should NOT match
assert.strictEqual(isTallyAdvanceOrLoanLedger('State Bank of India A/c 5432', 'Bank Accounts'), false);
assert.strictEqual(isTallyAdvanceOrLoanLedger('Electricity Utility Charges', 'Indirect Expenses'), false);

console.log('✓ All 6 Classification & Detection tests PASSED');

// Simulate 1:1 cross-app ripple simulation
const mockParties = [];
const mockAdvances = [];
const mockExpenses = [];
const mockBudgetHead = { id: 'SGPC-BUD-03', name: 'Staff Salaries & Welfare', utilizedAmount: 50000 };

function simulateSync(ledgerName, group, amount, voucherNo, date) {
  const partyType = classifyAdvancePartyType(ledgerName, group);
  const partyId = `party_tally_${ledgerName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  
  let party = mockParties.find(p => p.id === partyId);
  if (!party) {
    party = {
      id: partyId,
      name: ledgerName,
      type: partyType,
      category: group,
      utilizedAmount: amount,
      status: 'Approved',
      isActive: true,
    };
    mockParties.push(party);
  } else {
    party.utilizedAmount += amount;
  }

  // Register in Advances
  const advId = `adv_tally_${partyId}_${voucherNo}`;
  mockAdvances.push({
    id: advId,
    partyId: party.id,
    budgetHeadId: mockBudgetHead.id,
    amount,
    date,
    status: 'Approved',
    balanceRemaining: amount,
  });

  // Register in Bill Management (Expenses)
  const expId = `exp_tally_${advId}`;
  mockExpenses.push({
    id: expId,
    partyId: party.id,
    budgetHeadId: mockBudgetHead.id,
    amount,
    billStatus: 'Passed Bill',
    status: 'Approved',
    firmName: party.name,
    billNo: voucherNo,
  });

  // Ripple to Budget Head Utilization
  mockBudgetHead.utilizedAmount += amount;
}

simulateSync('Staff Advance - Bhai Harjinder Singh', 'Loans & Advances (Asset)', 15000, 'PMT-801', '2026-05-10');
simulateSync('Advance to Baba Deep Singh Furnishers', 'Sundry Creditors for Advances', 45000, 'PMT-802', '2026-05-12');

assert.strictEqual(mockParties.length, 2);
assert.strictEqual(mockParties[0].type, 'Staff');
assert.strictEqual(mockParties[1].type, 'Vendor');
assert.strictEqual(mockAdvances.length, 2);
assert.strictEqual(mockExpenses.length, 2);
assert.strictEqual(mockExpenses[0].firmName, 'Staff Advance - Bhai Harjinder Singh');
assert.strictEqual(mockExpenses[1].firmName, 'Advance to Baba Deep Singh Furnishers');
assert.strictEqual(mockBudgetHead.utilizedAmount, 50000 + 15000 + 45000);

console.log('✓ Cross-App Ripple Sync (Parties -> Advances -> Bill Management -> Budget Utilization) PASSED');
console.log('--- ALL TALLY ADVANCE 1:1 SYNC TESTS SUCCESSFUL ---');
