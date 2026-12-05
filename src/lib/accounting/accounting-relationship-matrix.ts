/**
 * SGPC Ledger Accounting 5.0 — Canonical Relationship Matrix, Connectors,
 * 6-Mode Automation Simulator & 3-Way Tally–ERP–Bank Reconciliation Engine
 */

export type AutomationControlMode =
  | 'disabled'
  | 'preview_only'
  | 'manual_approval'
  | 'controlled_auto_post'
  | 'tally_only'
  | 'shadow_testing';

export interface AccountingRelationshipRule {
  id: string;
  sourceModule: string;
  sourceEvent: string;
  debitAccount: string;
  creditAccount: string;
  postsJournal: boolean;
  commitmentOnly?: boolean;
  evidenceRequired: string[];
  approvalRequired: boolean;
  defaultMode: AutomationControlMode;
}

export const ACCOUNTING_RELATIONSHIP_MATRIX: AccountingRelationshipRule[] = [
  {
    id: 'fee_receipt_demand',
    sourceModule: 'Fee Hub',
    sourceEvent: 'Verified fee receipt against demand',
    debitAccount: 'Cash / Bank',
    creditAccount: 'Fee Receivable',
    postsJournal: true,
    evidenceRequired: ['Receipt No.', 'Payment Mode / UTR'],
    approvalRequired: false,
    defaultMode: 'controlled_auto_post',
  },
  {
    id: 'fee_cash_deposit',
    sourceModule: 'Cash Desk',
    sourceEvent: 'Fee cash deposited into bank',
    debitAccount: 'Bank Account',
    creditAccount: 'Cash in Hand',
    postsJournal: true,
    evidenceRequired: ['Bank Deposit Slip', 'Cash Handover Ref'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'vendor_bill_recognised',
    sourceModule: 'Purchase Management',
    sourceEvent: 'Approved vendor bill recognised',
    debitAccount: 'Expense / Asset',
    creditAccount: 'Vendor Payable',
    postsJournal: true,
    evidenceRequired: ['Original Tax Invoice', 'GRN / Stock Entry', 'Sanction Approval'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'vendor_payment_verified',
    sourceModule: 'Bank Desk',
    sourceEvent: 'Verified vendor payment',
    debitAccount: 'Vendor Payable',
    creditAccount: 'Bank Account',
    postsJournal: true,
    evidenceRequired: ['UTR / Cheque No.', 'Bank Statement Match'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'salary_accrual_authorised',
    sourceModule: 'Salary Desk',
    sourceEvent: 'Authorised salary accrual',
    debitAccount: 'Salary Expense',
    creditAccount: 'Salary & Deduction Liabilities',
    postsJournal: true,
    evidenceRequired: ['Approved Salary Register', 'Attendance Summary'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'salary_disbursement_verified',
    sourceModule: 'Salary Desk',
    sourceEvent: 'Verified salary disbursement',
    debitAccount: 'Salary Payable',
    creditAccount: 'Bank Account',
    postsJournal: true,
    evidenceRequired: ['Bank Disbursement Advice', 'UTR Batch'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'staff_advance_disbursement',
    sourceModule: 'Advance Management',
    sourceEvent: 'Staff advance disbursement',
    debitAccount: 'Staff Advance Receivable',
    creditAccount: 'Bank Account',
    postsJournal: true,
    evidenceRequired: ['Advance Sanction Letter', 'Payment Proof'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'advance_utilisation_approved',
    sourceModule: 'Advance Management',
    sourceEvent: 'Approved advance utilisation',
    debitAccount: 'Expense / Asset',
    creditAccount: 'Advance Receivable',
    postsJournal: true,
    evidenceRequired: ['Stamped Expense Bills', 'Adjustment Voucher'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'advance_returned',
    sourceModule: 'Advance Management',
    sourceEvent: 'Advance returned',
    debitAccount: 'Cash / Bank',
    creditAccount: 'Advance Receivable',
    postsJournal: true,
    evidenceRequired: ['Receipt / Bank Credit Entry'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'grant_received',
    sourceModule: 'Grant Hub',
    sourceEvent: 'Grant received',
    debitAccount: 'Bank Account',
    creditAccount: 'Grant Income / Liability',
    postsJournal: true,
    evidenceRequired: ['Grant Sanction Letter', 'Bank Credit Advice'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'bank_to_bank_transfer',
    sourceModule: 'Bank Desk',
    sourceEvent: 'Bank-to-bank transfer',
    debitAccount: 'Receiving Bank',
    creditAccount: 'Sending Bank',
    postsJournal: true,
    evidenceRequired: ['UTR / Contra Reference'],
    approvalRequired: true,
    defaultMode: 'manual_approval',
  },
  {
    id: 'bank_charges',
    sourceModule: 'Bank Statement',
    sourceEvent: 'Bank charges',
    debitAccount: 'Bank Charges Expense',
    creditAccount: 'Bank Account',
    postsJournal: true,
    evidenceRequired: ['Bank Statement Line'],
    approvalRequired: false,
    defaultMode: 'preview_only',
  },
  {
    id: 'purchase_order_commitment',
    sourceModule: 'Purchase Management',
    sourceEvent: 'Purchase order',
    debitAccount: 'No journal posting',
    creditAccount: 'Budget commitment only',
    postsJournal: false,
    commitmentOnly: true,
    evidenceRequired: ['Approved Requisition', 'PO Document'],
    approvalRequired: true,
    defaultMode: 'disabled',
  },
];

export interface AccountingConnectorDef {
  id: string;
  name: string;
  category: 'Tally & External' | 'Institutional ERP' | 'Banking & Evidence';
  responsibilities: string;
  route: string;
}

export const ACCOUNTING_CONNECTORS_5: AccountingConnectorDef[] = [
  { id: 'tally_live', name: 'Tally Live', category: 'Tally & External', responsibilities: 'Masters, groups, vouchers, balances & controlled push/pull', route: '/dashboard/accounting-integration?workspace=tally&tab=live-sync' },
  { id: 'tally_xml', name: 'Tally XML', category: 'Tally & External', responsibilities: 'Historical accounting data & DayBook XML imports', route: '/dashboard/accounting-integration?workspace=tally&tab=transaction-import' },
  { id: 'excel_csv', name: 'Excel / CSV', category: 'Tally & External', responsibilities: 'Financial imports, ledger migration & In-App Excel sync', route: '/dashboard/in-app-excel' },
  { id: 'approved_budget', name: 'Approved Budget', category: 'Institutional ERP', responsibilities: 'Official budget heads, Punjabi names & FY allocations', route: '/dashboard/budgets' },
  { id: 'grant_hub', name: 'Grant Hub', category: 'Institutional ERP', responsibilities: 'Grant sanctions, receipts & utilization certificates', route: '/dashboard/grants' },
  { id: 'fee_hub', name: 'Fee Hub', category: 'Institutional ERP', responsibilities: 'Verified student receipts, refunds & bank deposits', route: '/dashboard/fees' },
  { id: 'salary_desk', name: 'Salary Desk', category: 'Institutional ERP', responsibilities: 'Payroll accruals, EPF/ESI deductions & disbursement', route: '/dashboard/salary' },
  { id: 'purchase_mgmt', name: 'Purchase Management', category: 'Institutional ERP', responsibilities: 'Orders, goods received (GRN), invoices & payments', route: '/dashboard/purchases' },
  { id: 'bank_statement', name: 'Bank Statement', category: 'Banking & Evidence', responsibilities: 'Statement transactions & automated BRS matching', route: '/dashboard/bank-reconciliation' },
  { id: 'gmail_evidence', name: 'Gmail Evidence', category: 'Banking & Evidence', responsibilities: 'Bank alerts, UTR confirmations & Dak financial attachments', route: '/dashboard/gmail-intelligence' },
  { id: 'cash_desk', name: 'Cash Desk', category: 'Banking & Evidence', responsibilities: 'Counter cash receipts, custody & bank deposits', route: '/dashboard/cash-in-hand' },
  { id: 'advance_mgmt', name: 'Advance Management', category: 'Institutional ERP', responsibilities: 'Staff advance disbursements, settlements & recoveries', route: '/dashboard/advances' },
];

export interface AutomationSimulationResult {
  ruleId: string;
  mode: AutomationControlMode;
  financialYear: string;
  willPostOfficialJournal: boolean;
  proposedEntries: Array<{ side: 'Debit' | 'Credit'; account: string; amount: number }>;
  notes: string[];
}

export function simulateAccountingAutomationRule(params: {
  rule: AccountingRelationshipRule;
  mode: AutomationControlMode;
  amount: number;
  financialYear: string;
  hasEvidence: boolean;
  isApproved: boolean;
}): AutomationSimulationResult {
  const notes: string[] = [];
  if (!params.rule.postsJournal) {
    return {
      ruleId: params.rule.id,
      mode: params.mode,
      financialYear: params.financialYear,
      willPostOfficialJournal: false,
      proposedEntries: [],
      notes: ['Commitment-only event: updates Budget Commitment without creating a financial journal.'],
    };
  }
  if (params.mode === 'disabled') {
    notes.push('Rule is Disabled: no automatic accounting event will be generated.');
  } else if (params.mode === 'tally_only') {
    notes.push('Tally-only mode: operational ERP events are blocked from posting directly.');
  } else if (params.mode === 'shadow_testing') {
    notes.push('Shadow testing: simulated entry recorded in shadow log without affecting official books.');
  } else if (params.mode === 'preview_only') {
    notes.push('Preview only: shows proposed Debit/Credit entries for review.');
  }

  if (params.rule.approvalRequired && !params.isApproved) {
    notes.push('Blocked from official posting: mandatory institutional approval is pending.');
  }
  if (!params.hasEvidence) {
    notes.push(`Blocked from official posting: missing evidence (${params.rule.evidenceRequired.join(', ')}).`);
  }

  const canPost =
    params.mode === 'controlled_auto_post' &&
    params.hasEvidence &&
    (!params.rule.approvalRequired || params.isApproved) &&
    params.amount > 0;

  return {
    ruleId: params.rule.id,
    mode: params.mode,
    financialYear: params.financialYear,
    willPostOfficialJournal: canPost,
    proposedEntries: [
      { side: 'Debit', account: params.rule.debitAccount, amount: params.amount },
      { side: 'Credit', account: params.rule.creditAccount, amount: params.amount },
    ],
    notes,
  };
}

export interface ThreeWayReconRow {
  id: string;
  reference: string;
  particulars: string;
  date: string;
  sourceIds: {
    tally: Array<{ id: string; kind?: string }>;
    erp: Array<{ id: string; kind?: string }>;
    bank: Array<{ id: string; kind?: string }>;
  };
  tallyAmount: number | null;
  erpAmount: number | null;
  bankAmount: number | null;
  status: 'Matched' | 'Unpaid or Pending' | 'Missing Entry' | 'Difference' | 'Duplicate';
}

export function computeThreeWayReconciliation(params: {
  tallyRows: Array<{ id: string; kind?: string; ref?: string; particulars: string; date: string; amount: number }>;
  erpRows: Array<{ id: string; kind?: string; ref?: string; particulars: string; date: string; amount: number }>;
  bankRows: Array<{ id: string; kind?: string; ref?: string; particulars: string; date: string; amount: number }>;
}): ThreeWayReconRow[] {
  const buckets = new Map<
    string,
    {
      particulars: string;
      date: string;
      tally: Array<{ id: string; kind?: string; amount: number }>;
      erp: Array<{ id: string; kind?: string; amount: number }>;
      bank: Array<{ id: string; kind?: string; amount: number }>;
    }
  >();

  const keyFor = (r: { ref?: string; particulars: string; date: string; amount: number }) =>
    r.ref?.trim()
      ? `ref:${r.ref.trim().toLowerCase()}`
      : `amt:${Math.round(Number(r.amount || 0))}:${String(r.date || '').slice(0, 10)}`;

  for (const r of params.tallyRows) {
    const k = keyFor(r);
    const b = buckets.get(k) || { particulars: r.particulars, date: r.date, tally: [], erp: [], bank: [] };
    b.tally.push({ id: String(r.id), kind: r.kind, amount: Number(r.amount || 0) });
    buckets.set(k, b);
  }
  for (const r of params.erpRows) {
    const k = keyFor(r);
    const b = buckets.get(k) || { particulars: r.particulars, date: r.date, tally: [], erp: [], bank: [] };
    b.erp.push({ id: String(r.id), kind: r.kind, amount: Number(r.amount || 0) });
    buckets.set(k, b);
  }
  for (const r of params.bankRows) {
    const k = keyFor(r);
    const b = buckets.get(k) || { particulars: r.particulars, date: r.date, tally: [], erp: [], bank: [] };
    b.bank.push({ id: String(r.id), kind: r.kind, amount: Number(r.amount || 0) });
    buckets.set(k, b);
  }

  const results: ThreeWayReconRow[] = [];
  let idx = 0;
  for (const [key, b] of buckets.entries()) {
    idx++;
    const tSum = b.tally.length ? b.tally.reduce((s, row) => s + row.amount, 0) : null;
    const eSum = b.erp.length ? b.erp.reduce((s, row) => s + row.amount, 0) : null;
    const bSum = b.bank.length ? b.bank.reduce((s, row) => s + row.amount, 0) : null;

    let status: ThreeWayReconRow['status'] = 'Matched';
    if (b.tally.length > 1 || b.erp.length > 1 || b.bank.length > 1) {
      status = 'Duplicate';
    } else if (tSum !== null && eSum !== null && bSum === null) {
      status = 'Unpaid or Pending';
    } else if (bSum !== null && tSum === null && eSum === null) {
      status = 'Missing Entry';
    } else {
      const vals = [tSum, eSum, bSum].filter((v): v is number => v !== null);
      const allEqual = vals.length >= 2 && vals.every((v) => Math.abs(v - vals[0]) < 0.01);
      status = allEqual ? 'Matched' : 'Difference';
    }

    results.push({
      id: `recon_${idx}`,
      reference: key.replace(/^(ref|amt):/, ''),
      particulars: b.particulars,
      date: b.date,
      sourceIds: {
        tally: b.tally.map(({ id, kind }) => ({ id, ...(kind ? { kind } : {}) })),
        erp: b.erp.map(({ id, kind }) => ({ id, ...(kind ? { kind } : {}) })),
        bank: b.bank.map(({ id, kind }) => ({ id, ...(kind ? { kind } : {}) })),
      },
      tallyAmount: tSum,
      erpAmount: eSum,
      bankAmount: bSum,
      status,
    });
  }
  return results;
}

export const AUDIT_SECTIONS_5 = [
  { id: 'transaction', title: 'Transaction Audit', scope: 'Every debit and credit entry balance & lineage' },
  { id: 'evidence', title: 'Evidence Audit', scope: 'Missing or OCR-mismatched bills, UTRs & receipts' },
  { id: 'approval', title: 'Approval Audit', scope: 'Authority chain, ≥ ₹5,000 Secretary Education sanction & maker-checker' },
  { id: 'mapping', title: 'Mapping Audit', scope: 'Account mapping changes & version history' },
  { id: 'budget', title: 'Budget Audit', scope: 'Allocation, utilization & excess spending alerts' },
  { id: 'salary', title: 'Salary Audit', scope: 'Payroll accruals, EPF/ESI deductions & bank disbursement' },
  { id: 'fee', title: 'Fee Audit', scope: 'Student receipts, concessions, deposits & refunds' },
  { id: 'cash', title: 'Cash Audit', scope: 'Cash-in-hand custody & bank deposit delays' },
  { id: 'bank', title: 'Bank Audit', scope: 'BRS matching & outstanding cheques/transfers' },
  { id: 'import', title: 'Import Audit', scope: 'Original Tally records & migration batches' },
  { id: 'automation', title: 'Automation Audit', scope: 'Rule executions, shadow tests & generated journals' },
  { id: 'security', title: 'Security Audit', scope: 'Access logs, reversals, period locks & exports' },
] as const;
