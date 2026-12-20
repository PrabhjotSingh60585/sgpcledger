import { firestore } from '@/firebase/firebase';
import { collection, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import type { Party, Advance, Expense } from '@/lib/types';
import type { ParsedTallyLedger, ParsedTallyVoucher } from '@/lib/tally-importer';
import { getStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';
import { getBudgetHeadMappings, resolveTallyLedgerToBudgetHead, BudgetHeadMapping } from '@/lib/tally-budget-control-service';

/**
 * Normalizes a ledger name for robust alphanumeric comparison.
 */
export function normalizeAdvanceName(str: string): string {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Checks whether a Tally ledger name or parent group represents an Advance or Loan.
 */
export function isTallyAdvanceOrLoanLedger(ledgerName: string, tallyParent: string = ''): boolean {
  const combined = `${tallyParent} ${ledgerName}`.toLowerCase();
  
  // Specific advance and loan terms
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

/**
 * Classifies an Advance/Loan ledger into 'Staff' or 'Vendor' for 1:1 entity creation in Bill Management.
 */
export function classifyAdvancePartyType(ledgerName: string, tallyParent: string = ''): 'Staff' | 'Vendor' {
  const combined = `${tallyParent} ${ledgerName}`.toLowerCase();

  // If it indicates staff/employees/teachers/officials
  if (
    /staff|employee|salary|festival|teacher|principal|clerk|peon|driver|sewadar|granthi|raagi|superintendent|warden|accountant|headmaster|dr\.|prof\.|mr\.|mrs\.|ms\.|sh\.|sardar|s\./i.test(combined)
  ) {
    return 'Staff';
  }

  // Otherwise, contractors, builders, suppliers, firms, stores, enterprises -> Vendor
  return 'Vendor';
}

export interface SyncAdvancesResult {
  createdPartiesCount: number;
  updatedPartiesCount: number;
  createdAdvancesCount: number;
  createdExpensesCount: number;
  budgetHeadsUpdatedCount: number;
  partyNames: string[];
}

function normalizeDateKey(dateStr?: string): string {
  const raw = String(dateStr || '').trim();
  const compact = raw.replace(/[^0-9]/g, '');
  if (compact.length >= 8) {
    return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
  }
  return raw;
}

function buildMovementDedupKey(
  date: string,
  voucherNumber: string,
  amount: number,
  isDebit: boolean
): string {
  const normDate = normalizeDateKey(date);
  const normVch = String(voucherNumber || '').trim().toUpperCase().replace(/\s+/g, '');
  const normAmt = Math.abs(Number(amount) || 0).toFixed(2);
  return `${normDate}_${normVch}_${normAmt}_${isDebit ? 'DR' : 'CR'}`;
}

/**
 * Extracts authentic voucher movements (debits/disbursements) for a given Tally advance/loan ledger.
 * Deduplicates across current batch, stored batches, Day Book, and Journal Vouchers using normalized keys.
 */
function extractVoucherMovementsForLedger(
  ledgerName: string,
  batchVouchers: ParsedTallyVoucher[] = []
): Array<{
  date: string;
  amount: number;
  voucherNumber: string;
  narration: string;
  isDebit: boolean;
}> {
  const normTarget = normalizeAdvanceName(ledgerName);
  const results: Array<{
    date: string;
    amount: number;
    voucherNumber: string;
    narration: string;
    isDebit: boolean;
  }> = [];

  const seenKeys = new Set<string>();
  const pushUnique = (
    rawDate: string | undefined,
    rawAmount: number,
    rawVoucherNumber: string | undefined,
    narration: string,
    isDebit: boolean
  ) => {
    const amount = Math.abs(Number(rawAmount || 0));
    if (amount <= 0) return;
    const date = normalizeDateKey(rawDate) || new Date().toISOString().slice(0, 10);
    const voucherNumber = String(rawVoucherNumber || 'TALLY-IMP').trim();
    const key = buildMovementDedupKey(date, voucherNumber, amount, isDebit);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push({ date, amount, voucherNumber, narration, isDebit });
  };

  // 1. Current import batch vouchers
  for (const v of batchVouchers) {
    const rawEntries = Array.isArray(v.entries) ? v.entries : [];
    for (const e of rawEntries) {
      if (normalizeAdvanceName(e.ledgerName) === normTarget) {
        pushUnique(
          v.date,
          e.amount,
          v.voucherNumber || (v as any).voucherNo || 'TALLY-IMP',
          v.narration || `${ledgerName} Advance Movement`,
          Boolean(e.isDebit)
        );
      }
    }
  }

  // 2. Previously stored batches
  try {
    const storedBatches = getStoredTallyBatches();
    for (const b of storedBatches) {
      const bVouchers = Array.isArray(b.vouchers) ? b.vouchers : [];
      for (const bv of bVouchers) {
        const rawEntries = Array.isArray(bv.entries) ? bv.entries : [];
        for (const be of rawEntries) {
          if (normalizeAdvanceName(be.ledgerName || '') === normTarget) {
            pushUnique(
              bv.date,
              be.amount,
              bv.voucherNumber || (bv as any).voucherNo || 'TALLY-IMP',
              bv.narration || `${ledgerName} Advance Movement`,
              Boolean(be.isDebit)
            );
          }
        }
      }
    }
  } catch {}

  // 3. Stored Day Book entries
  try {
    const dayBook = getStoredDayBook();
    for (const entry of dayBook) {
      const dNorm = normalizeAdvanceName(entry.debitAccount || '');
      const cNorm = normalizeAdvanceName(entry.creditAccount || '');
      if (dNorm === normTarget || cNorm === normTarget) {
        pushUnique(
          entry.date,
          entry.amount,
          entry.voucherNumber || (entry as any).voucherNo || 'DAYBOOK',
          entry.particulars || `${ledgerName} DayBook Entry`,
          dNorm === normTarget
        );
      }
    }
  } catch {}

  // 4. Stored Journal Vouchers
  try {
    const jvs = getStoredJournalVouchers();
    for (const jv of jvs) {
      for (const entry of jv.entries || []) {
        const aNorm = normalizeAdvanceName(entry.accountName || entry.tallyLedgerName || '');
        if (aNorm === normTarget) {
          const isDebit = entry.debit > 0;
          const amount = isDebit ? entry.debit : entry.credit;
          if (amount > 0) {
            pushUnique(
              jv.date,
              amount,
              jv.voucherNumber || 'JV-IMP',
              entry.particulars || jv.narration || `${ledgerName} Journal Voucher`,
              isDebit
            );
          }
        }
      }
    }
  } catch {}

  return results;
}

/**
 * Core 1:1 Advance & Loan Synchronization:
 * Automatically creates or updates the Vendor/Staff in Bill Management (`parties`),
 * registers official Advance records in `advances`, posts passed bills in `expenses`,
 * and updates Budget Utilization in lockstep across the entire application.
 */
export async function syncAdvancesAndLoansFromTallyImport({
  ledgers,
  vouchers = [],
  branchId,
  userId = 'system',
  companyName = 'Tally Company',
}: {
  ledgers: ParsedTallyLedger[];
  vouchers?: ParsedTallyVoucher[];
  branchId?: string;
  userId?: string;
  companyName?: string;
}): Promise<SyncAdvancesResult> {
  const result: SyncAdvancesResult = {
    createdPartiesCount: 0,
    updatedPartiesCount: 0,
    createdAdvancesCount: 0,
    createdExpensesCount: 0,
    budgetHeadsUpdatedCount: 0,
    partyNames: [],
  };

  if (!branchId) {
    console.warn('[TallyAdvanceSync] No branchId provided. Skipping Firestore sync.');
    return result;
  }

  // 1. Identify all Advance & Loan ledgers
  const advanceLedgers = ledgers.filter(l => isTallyAdvanceOrLoanLedger(l.tallyName, l.tallyParent));

  // Also check vouchers for any debit ledger with advance keywords not in ledgers list
  for (const v of vouchers) {
    for (const e of v.entries) {
      if (e.isDebit && isTallyAdvanceOrLoanLedger(e.ledgerName) && !advanceLedgers.some(l => normalizeAdvanceName(l.tallyName) === normalizeAdvanceName(e.ledgerName))) {
        advanceLedgers.push({
          id: `tally_led_${normalizeAdvanceName(e.ledgerName)}`,
          tallyName: e.ledgerName,
          tallyParent: 'Loans & Advances (Asset)',
          openingBalance: 0,
          balanceType: 'Dr',
          confidence: 0.9,
          matchType: 'exact',
        });
      }
    }
  }

  if (advanceLedgers.length === 0) {
    return result;
  }

  // 2. Fetch existing parties, advances, and budget head mappings for this branch
  let existingParties: Party[] = [];
  try {
    const partiesSnap = await getDocs(collection(firestore, 'users', branchId, 'parties'));
    existingParties = partiesSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
  } catch (err) {
    console.warn('[TallyAdvanceSync] Error fetching existing parties:', err);
  }

  let existingAdvances: Advance[] = [];
  try {
    const advSnap = await getDocs(collection(firestore, 'users', branchId, 'advances'));
    existingAdvances = advSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
  } catch (err) {
    console.warn('[TallyAdvanceSync] Error fetching existing advances:', err);
  }

  let existingExpenses: Expense[] = [];
  try {
    const expSnap = await getDocs(collection(firestore, 'users', branchId, 'expenses'));
    existingExpenses = expSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
  } catch (err) {
    console.warn('[TallyAdvanceSync] Error fetching existing expenses:', err);
  }

  const budgetMappings = getBudgetHeadMappings(branchId);
  const budgetHeadParties = existingParties.filter(p => p.type === 'Budget Head' || p.type === 'Grant');

  // 3. Process each Advance/Loan ledger for 1:1 sync
  for (const ledger of advanceLedgers) {
    const partyType = classifyAdvancePartyType(ledger.tallyName, ledger.tallyParent);
    const normName = normalizeAdvanceName(ledger.tallyName);
    result.partyNames.push(ledger.tallyName);

    // Look for existing party by normalized name or category
    let party = existingParties.find(p => normalizeAdvanceName(p.name) === normName);

    // Extract all movements (debit disbursements and credit settlements)
    const movements = extractVoucherMovementsForLedger(ledger.tallyName, vouchers);
    const debitMovements = movements.filter(m => m.isDebit && m.amount > 0);
    const creditMovements = movements.filter(m => !m.isDebit && m.amount > 0);

    const totalDebits = debitMovements.reduce((sum, m) => sum + m.amount, 0);
    const totalCredits = creditMovements.reduce((sum, m) => sum + m.amount, 0);
    const openingBal = Math.abs(Number(ledger.openingBalance || 0));
    const effectiveTotalAdvance = openingBal + totalDebits;

    const partyDocId = party ? party.id : `party_tally_${normName}`;

    if (!party) {
      // Create new 1:1 Party in Bill Management (`parties`)
      const newParty: Party = {
        id: partyDocId,
        name: ledger.tallyName.trim(),
        type: partyType,
        category: ledger.tallyParent || (partyType === 'Staff' ? 'Staff Advance / Loan' : 'Vendor Advance'),
        userId: branchId,
        branchId: branchId,
        preapprovedAmount: 0,
        utilizedAmount: effectiveTotalAdvance,
        isActive: true,
        status: 'Approved',
        nature: 'Expense',
      };

      try {
        await setDoc(doc(firestore, 'users', branchId, 'parties', partyDocId), newParty);
        existingParties.push(newParty);
        result.createdPartiesCount++;
      } catch (err) {
        console.error(`[TallyAdvanceSync] Failed to create party for ${ledger.tallyName}:`, err);
      }
      party = newParty;
    } else {
      // Update existing party's utilized amount to reflect live advances
      const newUtilized = Math.max(party.utilizedAmount || 0, effectiveTotalAdvance);
      if (newUtilized !== party.utilizedAmount) {
        try {
          await updateDoc(doc(firestore, 'users', branchId, 'parties', party.id), {
            utilizedAmount: newUtilized,
            isActive: true,
            status: 'Approved',
          });
          result.updatedPartiesCount++;
        } catch (err) {
          console.error(`[TallyAdvanceSync] Failed to update party for ${ledger.tallyName}:`, err);
        }
      }
    }

    // 4. Resolve Budget Head for this advance/loan
    const mapped = resolveTallyLedgerToBudgetHead(ledger.tallyName, budgetMappings);
    const matchedBudgetHead = mapped
      ? budgetHeadParties.find(bp => bp.id === mapped.budgetHeadId || normalizeAdvanceName(bp.name) === normalizeAdvanceName(mapped.coaName))
      : budgetHeadParties.find(bp => /staff|salary/i.test(bp.name) && partyType === 'Staff') || budgetHeadParties[0];

    const budgetHeadId = matchedBudgetHead?.id;
    const budgetHeadName = matchedBudgetHead?.name || mapped?.coaName || 'General Institutional Advance';

    // 5. Create or Update Advance Records in `advances`
    // Process opening balance as an initial advance if > 0
    if (openingBal > 0) {
      const openAdvId = `adv_tally_ob_${normName}`;
      const existingOpen = existingAdvances.find(a => a.id === openAdvId);
      if (!existingOpen) {
        const openAdvance: Advance = {
          id: openAdvId,
          requestId: `TALLY-OB-${normName.slice(0, 10).toUpperCase()}`,
          partyId: party.id,
          budgetHeadId,
          budget: budgetHeadName,
          amount: openingBal,
          approvedAmount: openingBal,
          adjustedAmount: totalCredits,
          balanceRemaining: Math.max(0, openingBal - totalCredits),
          date: '2026-04-01',
          description: `Tally Opening Advance Balance - ${ledger.tallyName}`,
          status: 'Approved',
          userId: branchId,
          branchId: branchId,
          paymentMode: 'Bank',
          settled: totalCredits >= openingBal,
        };

        try {
          await setDoc(doc(firestore, 'users', branchId, 'advances', openAdvId), openAdvance);
          existingAdvances.push(openAdvance);
          result.createdAdvancesCount++;
        } catch (err) {
          console.error('[TallyAdvanceSync] Failed to record opening advance:', err);
        }
      }
    }

    // Process each disbursement movement
    for (const mov of debitMovements) {
      const cleanVNo = normalizeAdvanceName(mov.voucherNumber);
      const advId = `adv_tally_${normName}_${cleanVNo}_${Math.round(mov.amount)}`;
      const existingAdv = existingAdvances.find(a => a.id === advId);

      if (!existingAdv) {
        const newAdvance: Advance = {
          id: advId,
          requestId: `TALLY-${mov.voucherNumber.toUpperCase()}`,
          partyId: party.id,
          budgetHeadId,
          budget: budgetHeadName,
          amount: mov.amount,
          approvedAmount: mov.amount,
          adjustedAmount: 0,
          balanceRemaining: mov.amount,
          date: mov.date,
          description: mov.narration,
          status: 'Approved',
          userId: branchId,
          branchId: branchId,
          paymentMode: 'Bank',
          settled: false,
        };

        try {
          await setDoc(doc(firestore, 'users', branchId, 'advances', advId), newAdvance);
          existingAdvances.push(newAdvance);
          result.createdAdvancesCount++;
        } catch (err) {
          console.error(`[TallyAdvanceSync] Failed to create advance ${advId}:`, err);
        }

        // 6. Post corresponding Bill / Expense record in `expenses` (Bill Management)
        const expId = `exp_tally_${advId}`;
        const existingExp = existingExpenses.find(e => e.id === expId);
        if (!existingExp) {
          const newExpense: Expense = {
            id: expId,
            partyId: party.id,
            budgetHeadId,
            budgetHeadName,
            date: mov.date,
            description: mov.narration || `Advance / Loan Disbursement - ${party.name}`,
            amount: mov.amount,
            billIds: [],
            adjustments: [{ advanceId: advId, amount: mov.amount }],
            billStatus: 'Passed Bill',
            paymentMode: 'Bank',
            status: 'Approved',
            userId: branchId,
            branchId: branchId,
            billNo: mov.voucherNumber || `ADV-${cleanVNo.slice(0, 8)}`,
            firmName: party.name,
            createdBy: userId || 'Tally Sync Engine',
            isLocked: false,
          };

          try {
            await setDoc(doc(firestore, 'users', branchId, 'expenses', expId), newExpense);
            existingExpenses.push(newExpense);
            result.createdExpensesCount++;
          } catch (err) {
            console.error(`[TallyAdvanceSync] Failed to create expense ${expId}:`, err);
          }
        }
      }
    }

    // 7. Ripple update Budget Head Utilization
    if (matchedBudgetHead && effectiveTotalAdvance > 0) {
      const currentUtil = matchedBudgetHead.utilizedAmount || 0;
      const updatedUtil = currentUtil + totalDebits;
      if (updatedUtil > currentUtil) {
        try {
          await updateDoc(doc(firestore, 'users', branchId, 'parties', matchedBudgetHead.id), {
            utilizedAmount: updatedUtil,
          });
          matchedBudgetHead.utilizedAmount = updatedUtil;
          result.budgetHeadsUpdatedCount++;
        } catch (err) {
          console.error(`[TallyAdvanceSync] Failed to update budget head utilization for ${matchedBudgetHead.name}:`, err);
        }
      }
    }
  }

  // Trigger real-time UI refresh event
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sgpc:advances-tally-synced', { detail: result }));
  }

  return result;
}

/**
 * Triggered whenever an accountant maps a Tally ledger to an ERP budget head:
 * If the mapped ledger is an advance/loan, creates the 1:1 Party in Bill Management (`parties`)
 * and ripples all past/present transactions across Advances, Bill Management, and Budget Utilization.
 */
export async function syncAdvancePartyFromMapping({
  budgetHeadId,
  tallyLedgerName,
  coaName,
  category = 'expense',
  branchId,
}: {
  budgetHeadId: string;
  tallyLedgerName: string;
  coaName?: string;
  category?: 'expense' | 'income' | 'pl_support';
  branchId?: string;
}): Promise<void> {
  if (!branchId || !tallyLedgerName) return;

  const isAdv = isTallyAdvanceOrLoanLedger(tallyLedgerName, coaName);
  if (!isAdv && !/advance|loan/i.test(coaName || '')) {
    // Still ensure the entity exists if it matches party-like criteria
    return;
  }

  try {
    const singleLedger: ParsedTallyLedger = {
      id: `tally_led_${normalizeAdvanceName(tallyLedgerName)}`,
      tallyName: tallyLedgerName.trim(),
      tallyParent: 'Loans & Advances (Asset)',
      openingBalance: 0,
      balanceType: 'Dr',
      confidence: 1.0,
      matchType: 'exact',
      mappedAccountId: budgetHeadId,
      mappedAccountName: coaName || tallyLedgerName,
    };

    await syncAdvancesAndLoansFromTallyImport({
      ledgers: [singleLedger],
      branchId,
      userId: 'Tally Mapping Manager',
    });
  } catch (err) {
    console.warn('[TallyAdvanceSync] Failed in syncAdvancePartyFromMapping:', err);
  }
}
