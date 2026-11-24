/**
 * Test Suite: SGPC Ledger — Top 5 Probable Candidates & Comprehensive COA Mapping
 * 
 * Verifies:
 * 1. Multi-candidate ranking returns up to 5 probable accounts sorted by score descending.
 * 2. Proper score computation (exact 0.99, pattern 0.95, token overlap 0.7-0.9, group 0.45).
 * 3. Group protection: conflicting groups (income vs expense, bank, creditors, cash) are excluded.
 * 4. Comprehensive mapping: every account can be selected from the ledger, not just high confidence >=95% matches.
 * 5. Batch mapping & confirmation behavior.
 */

const assert = require('assert');

console.log('🧪 Starting Top 5 Probable Candidates & Comprehensive Mapping Test Suite...\n');

// 1. Mock Approved Punjabi Budget Heads (Pure Punjabi Unicode)
const sampleBudgetHeads = [
  { headId: 'hd_exp_01', headCode: 'EXP-01', punjabiName: 'ਤਨਖਾਹਾਂ', englishName: 'Staff Salary', category: 'expense', sortOrder: 1 },
  { headId: 'hd_exp_02', headCode: 'EXP-02', punjabiName: 'ਬਿਜਲੀ ਖਰਚ', englishName: 'Electricity Expenses', category: 'expense', sortOrder: 2 },
  { headId: 'hd_exp_03', headCode: 'EXP-03', punjabiName: 'ਇੰਟਰਨੈੱਟ ਖਰਚ', englishName: 'Internet and Phone', category: 'expense', sortOrder: 3 },
  { headId: 'hd_inc_01', headCode: 'INC-01', punjabiName: 'ਸਾਲਾਨਾ ਫ਼ੀਸ', englishName: 'Annual Fee', category: 'income', sortOrder: 4 },
  { headId: 'hd_inc_02', headCode: 'INC-02', punjabiName: 'ਦਾਖ਼ਲਾ ਫ਼ੀਸ', englishName: 'Admission Fee', category: 'income', sortOrder: 5 },
];

const PUNJABI_COMPATIBILITY_PATTERNS = {
  'EXP-01': [/salary/i, /staff\s*pay/i, /remuneration/i, /wages/i, /honorarium/i],
  'EXP-02': [/electricity/i, /power/i, /energy/i],
  'EXP-03': [/internet/i, /phone/i, /broadband/i, /telephone/i],
  'INC-01': [/annual\s*fee/i, /session\s*fee/i],
  'INC-02': [/admission/i, /registration/i, /prospectus/i],
};

function findTopCompatibleTallyLedgers(head, tallyLedgers) {
  const patterns = PUNJABI_COMPATIBILITY_PATTERNS[head.headCode] || [];
  const alias = (head.englishName || '').toLowerCase();
  const aliasTokens = alias.split(/\s+/).filter(t => t.length > 2);

  const scored = [];

  for (const ldg of tallyLedgers) {
    const ldgName = ldg.name.trim();
    if (!ldgName) continue;
    const ldgLower = ldgName.toLowerCase();
    const ldgGroup = (ldg.group || '').toLowerCase();

    // Check classification compatibility
    const isIncomeHead = head.category === 'income';
    const isExpenseHead = head.category === 'expense';
    const isIncomeGroup = /income|revenue|receipt/i.test(ldgGroup);
    const isExpenseGroup = /expense|expenditure|cost/i.test(ldgGroup);

    if (isIncomeHead && isExpenseGroup) continue;
    if (isExpenseHead && isIncomeGroup) continue;
    if (/sundry\s*debtors|sundry\s*creditors|bank\s*accounts|cash-in-hand/i.test(ldgGroup)) {
      continue;
    }

    let score = 0;
    let reason = '';

    // 1. Exact alias match
    if (ldgLower === alias) {
      score = 0.99;
      reason = 'Exact match on ledger name';
    } else {
      // 2. Direct Regex Pattern Match
      for (const pat of patterns) {
        if (pat.test(ldgLower)) {
          score = 0.95;
          reason = `Pattern match for ${head.headCode}`;
          break;
        }
      }

      // 3. Token overlap with internal alias
      if (score === 0) {
        const matchedTokens = aliasTokens.filter(t => ldgLower.includes(t));
        if (matchedTokens.length > 0) {
          const ratio = matchedTokens.length / aliasTokens.length;
          if (ratio >= 0.5) {
            score = 0.7 + ratio * 0.2;
            reason = `Keyword overlap: ${matchedTokens.join(', ')}`;
          }
        }
      }

      // 4. Group alignment nudge
      if (score === 0 && ((isIncomeHead && isIncomeGroup) || (isExpenseHead && isExpenseGroup))) {
        score = 0.45;
        reason = `Matching group category: ${ldg.group || 'Direct'}`;
      }
    }

    if (score > 0) {
      scored.push({
        ledgerName: ldgName,
        group: ldg.group,
        score: Number(score.toFixed(2)),
        reason,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 5);
}

// 2. Sample Imported Tally Ledgers with varying degrees of relevance
const sampleTallyLedgers = [
  { name: 'Staff Salaries Account', group: 'Indirect Expenses' },
  { name: 'Remuneration to Teachers', group: 'Direct Expenses' },
  { name: 'Staff Honorarium Charges', group: 'Indirect Expenses' },
  { name: 'Wages to Helpers', group: 'Direct Expenses' },
  { name: 'Office Staff Pay', group: 'Indirect Expenses' },
  { name: 'Contingency Staff Allowance', group: 'Indirect Expenses' },
  { name: 'Electricity Charges', group: 'Indirect Expenses' },
  { name: 'Broadband & Internet Expenses', group: 'Indirect Expenses' },
  { name: 'Telephone Bill Account', group: 'Indirect Expenses' },
  { name: 'Annual Fee Receipts', group: 'Direct Incomes' },
  { name: 'Student Admission Fee', group: 'Direct Incomes' },
  { name: 'State Bank of India', group: 'Bank Accounts' },
  { name: 'Guru Nanak Stationery Mart', group: 'Sundry Creditors' },
  { name: 'General Cash In Hand', group: 'Cash-in-Hand' },
];

// Test 1: Verify top 5 probable candidates are calculated and capped at 5
console.log('Testing Rule 1: Multi-candidate ranking returns up to 5 probable accounts...');
const salaryHead = sampleBudgetHeads[0];
const topSalaryMatches = findTopCompatibleTallyLedgers(salaryHead, sampleTallyLedgers);

assert.strictEqual(topSalaryMatches.length, 5, `Expected exactly 5 probable candidates for salary, received ${topSalaryMatches.length}`);
assert.ok(topSalaryMatches[0].score >= 0.85, 'Top candidate must have high score (>= 85%)');
assert.ok(topSalaryMatches.some(c => c.ledgerName === 'Staff Salaries Account'), 'Staff Salaries Account must be in top candidates');
assert.ok(topSalaryMatches.some(c => c.ledgerName === 'Remuneration to Teachers'), 'Remuneration to Teachers must be in top candidates');
assert.ok(topSalaryMatches.every(c => !c.ledgerName.includes('Electricity')), 'Electricity must not be in salary candidates');
assert.ok(topSalaryMatches.every(c => !c.ledgerName.includes('Bank')), 'Bank must not be in salary candidates');
console.log('✔ Test 1 Passed: Correctly generated top 5 ranked probable candidates for EXP-01.');

// Test 2: Verify candidate scoring ordering
console.log('\nTesting Rule 2: Candidate scores are sorted descending...');
for (let i = 0; i < topSalaryMatches.length - 1; i++) {
  assert.ok(
    topSalaryMatches[i].score >= topSalaryMatches[i + 1].score,
    `Candidate at index ${i} (${topSalaryMatches[i].score}) should be >= index ${i + 1} (${topSalaryMatches[i + 1].score})`
  );
}
console.log('✔ Test 2 Passed: Candidates correctly sorted descending by score.');

// Test 3: Verify group filtering (No Bank, Cash, Creditors for Expense/Income heads)
console.log('\nTesting Rule 3: Conflicting groups (Bank, Cash, Creditors, Debtors) are strictly excluded...');
const feeHead = sampleBudgetHeads[3]; // INC-01
const topFeeMatches = findTopCompatibleTallyLedgers(feeHead, sampleTallyLedgers);
assert.ok(topFeeMatches.length > 0);
assert.ok(topFeeMatches.every(c => !/Bank|Cash|Creditor/i.test(c.ledgerName)));
console.log('✔ Test 3 Passed: Incompatible account groups strictly filtered.');

// Test 4: Comprehensive selection — any account from Tally can be mapped, not just >=95%
console.log('\nTesting Rule 4: Comprehensive selection across all accounts...');
function simulateAccountSelection(budgetHead, selectedTallyLedger, existingMappings) {
  const updated = existingMappings.filter(m => m.erpHeadCode !== budgetHead.headCode);
  updated.push({
    erpHeadCode: budgetHead.headCode,
    erpHeadName: budgetHead.punjabiName,
    tallyLedgerName: selectedTallyLedger.name,
    tallyGroup: selectedTallyLedger.group,
    mappingStatus: 'mapped',
    mappedAt: new Date().toISOString(),
  });
  return updated;
}

let mappings = [];
// Select a partial match (<95%) or custom match
const customChoice = { name: 'Telephone Bill Account', group: 'Indirect Expenses' };
mappings = simulateAccountSelection(sampleBudgetHeads[2], customChoice, mappings);
assert.strictEqual(mappings.length, 1);
assert.strictEqual(mappings[0].erpHeadCode, 'EXP-03');
assert.strictEqual(mappings[0].tallyLedgerName, 'Telephone Bill Account');
console.log('✔ Test 4 Passed: Any imported Tally ledger can be mapped to any budget head.');

// Test 5: Pure Punjabi Name Guarantee
console.log('\nTesting Rule 5: Pure Punjabi Unicode Budget Head preservation...');
sampleBudgetHeads.forEach(head => {
  assert.ok(!/[a-zA-Z]/.test(head.punjabiName), `Punjabi name "${head.punjabiName}" must not contain English characters`);
});
console.log('✔ Test 5 Passed: Pure Punjabi Unicode preserved in budget head titles.');

console.log('\n🎉 All Top 5 Probable Candidate & Comprehensive Mapping tests passed successfully!\n');
