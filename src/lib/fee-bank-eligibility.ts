/**
 * Fee Bank Account Eligibility Filter
 * 
 * Central authoritative validator for institutional fee collection accounts:
 * - Accepts genuine operational bank accounts (Asset -> Bank Accounts, SBI, PNB, PSB, HDFC, Axis, etc.)
 * - Strictly excludes nominal interest accounts (e.g. "Saving Bank Interest PNB", "SAVING BANK INTERST A/C")
 * - Strictly excludes bank charges, commissions, TDS, loans, overdrafts, and fixed deposits (FDR)
 * - Excludes Income, Expense, Liability, and Equity ledger classifications
 */

export const isEligibleFeeBankAccount = (acc: any): boolean => {
  if (!acc) return false;
  if (acc.isActive === false || acc.disabled === true || acc.archived === true) {
    return false;
  }

  const stringsToCheck = [
    acc.name,
    acc.payeeName,
    acc.bankName,
    acc.accountHead,
    acc.ledgerName,
    acc.description,
    acc.subCategory,
    acc.accountGroup,
    acc.parent,
    acc.parentGroup,
    acc.groupName,
    acc.category,
  ].filter(Boolean).map((s) => String(s).trim());

  // 1. Strictly exclude nominal, interest, charges, loan, overdraft, fixed deposit, daily expenses, expense, income, and non-fee dedicated funds BEFORE checking purpose tags:
  const ineligibleWords = /\b(interest|interst|intt|int\.|charges?|commission|tds|tax|loan|borrowing|overdraft|\bod\b|\bfd\b|fdr|fixed deposit|term deposit|recurring deposit|depreciation|audit fee|audit charges|salary|wages|bill|vendor|daily expenses?|expense|expenses|income|incomes|revenue|surplus|deficit|provision|suspense|treasury|development fund|dev fund|development|provident fund|gratuity|scholarship|endowment|building fund|corpus fund|earmarked fund|reserve fund|capital fund|construction)\b/i;
  const ineligibleSubstrings = /(interest|interst|intt|charges|commission|tds|overdraft|depreciat|treasury|development fund|dev fund|provident fund|corpus fund|building fund|daily expense)/i;

  for (const text of stringsToCheck) {
    if (ineligibleWords.test(text) || ineligibleSubstrings.test(text)) {
      return false;
    }
  }

  // 2. Must not be categorized as income, expense, liability, or equity
  const cat = String(acc.category || '').trim().toLowerCase();
  if (cat.includes('income') || cat.includes('expense') || cat.includes('liability') || cat.includes('equity')) {
    return false;
  }

  // 3. Reject Cr balance if text indicates nominal interest/income/charges
  const balType = String(acc.balanceType || acc.ledgerBalanceType || '').trim().toUpperCase();
  if (balType === 'CR') {
    const combined = stringsToCheck.join(' ').toLowerCase();
    if (/interest|interst|charges|income|tds/i.test(combined)) {
      return false;
    }
  }

  // 4. Explicitly allow verified Management Accounts and Fee Collection Accounts (after exclusions pass)
  const purpose = String(acc.accountPurpose || acc.bankAccountType || '').trim();
  if (purpose === 'Management Account' || purpose === 'Fee Collection') {
    return true;
  }

  // 5. Otherwise must be an Asset under a bank group AND contain an authentic bank name
  const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative|current a\/c|current account|savings? a\/c|savings? account)\b/i;
  const sub = String(acc.subCategory || '').trim().toLowerCase();
  const grp = String(acc.accountGroup || '').trim().toLowerCase();
  const isBankGroup = sub.includes('bank') || grp.includes('bank');
  const hasBankName = stringsToCheck.some((s) => bankKeywords.test(s));

  return (cat === 'asset' || !cat) && isBankGroup && hasBankName;
};
