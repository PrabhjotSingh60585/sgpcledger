import {
  ReportDefinition,
  ReportModuleId,
  ReportCustomizationTemplate,
  CustomColumnConfig,
} from './template-types';
import { ADDITIONAL_REPORT_DEFINITIONS } from './additional-report-definitions';

export interface ReportModuleInfo {
  id: ReportModuleId;
  name: string;
  punjabi: string;
  iconName: string;
  description: string;
}

export const REPORT_MODULES: ReportModuleInfo[] = [
  {
    id: 'accounting',
    name: 'Accounting',
    punjabi: 'ਲੇਖਾ-ਜੋਖਾ (ਅਕਾਊਂਟਿੰਗ)',
    iconName: 'Building2',
    description: 'General Ledger, Cash Book, Day Book, Trial Balance, Balance Sheet, and statutory statements.',
  },
  {
    id: 'fee_management',
    name: 'Fee Management',
    punjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    iconName: 'Receipt',
    description: 'Fee Collections, Receipts, Outstanding Dues, Head Summaries, and Classwise breakdowns.',
  },
  {
    id: 'budget_management',
    name: 'Budget Management',
    punjabi: 'ਬਜਟ ਪ੍ਰਬੰਧਨ',
    iconName: 'PieChart',
    description: 'Annual budget allocations, actual utilization, variance analysis, and sanctioned funds.',
  },
  {
    id: 'salary_payroll',
    name: 'Salary & Payroll',
    punjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    iconName: 'Wallet',
    description: 'Monthly payroll registers, salary slips, deductions, approvals, and employee advances.',
  },
  {
    id: 'purchase_expenses',
    name: 'Purchase & Expenses',
    punjabi: 'ਖਰੀਦ ਅਤੇ ਖਰਚੇ',
    iconName: 'ShoppingBag',
    description: 'Purchase Orders, approved vendor bills, expense registers, and payment disbursement logs.',
  },
  {
    id: 'banking',
    name: 'Banking',
    punjabi: 'ਬੈਂਕਿੰਗ ਅਤੇ ਬੀ.ਆਰ.ਐਸ',
    iconName: 'Landmark',
    description: 'Bank statements, automated reconciliation audits, deposits, withdrawals, and bank books.',
  },
  {
    id: 'students_admissions',
    name: 'Students & Admissions',
    punjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    iconName: 'GraduationCap',
    description: 'Student master directory, class lists, admission registers, and enrollment analytics.',
  },
  {
    id: 'staff_hr',
    name: 'Staff & HR',
    punjabi: 'ਸਟਾਫ਼ ਅਤੇ ਐਚ.ਆਰ',
    iconName: 'Users',
    description: 'Staff directory, biometric attendance sheets, leave logs, and employee financial summaries.',
  },
  {
    id: 'academic_management',
    name: 'Academic Management',
    punjabi: 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ',
    iconName: 'BookOpen',
    description: 'Exam marksheets, report cards, student term attendance, timetables, and academic rankings.',
  },
  {
    id: 'admin_audit',
    name: 'Administration & Audit',
    punjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਆਡਿਟ',
    iconName: 'ShieldCheck',
    description: 'Approval trails, internal audit logs, branch operational summaries, and user access reports.',
  },
];

// ============================================================================
// CORE REPORT DEFINITIONS REGISTRY
// ============================================================================

const BASE_REPORTS: ReportDefinition[] = [
  // --------------------------------------------------------------------------
  // 1. ACCOUNTING MODULE
  // --------------------------------------------------------------------------
  {
    id: 'accounting_general_ledger',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'General Ledger Statement',
    punjabiTitle: 'ਖਾਤਾ ਬਹੀ ਸਟੇਟਮੈਂਟ',
    category: 'Core Ledger',
    description: 'Account-wise running debit/credit activity, reference numbers, and opening/closing balances.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'voucherNo', label: 'Voucher #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'accountHead', label: 'Account Head', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'particulars', label: 'Particulars / Narration', type: 'text', defaultVisible: true, defaultWidth: 30, defaultAlign: 'left' },
      { id: 'debit', label: 'Debit (₹)', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'credit', label: 'Credit (₹)', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'runningBalance', label: 'Running Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right' },
      { id: 'balanceType', label: 'Side', type: 'badge', defaultVisible: true, defaultWidth: 8, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-01', voucherNo: 'OB-2026', accountHead: 'State Bank of India', particulars: 'Opening Balance for FY 2026-27', debit: 450000, credit: 0, runningBalance: 450000, balanceType: 'Dr' },
      { date: '2026-04-05', voucherNo: 'RCP-001', accountHead: 'Tuition Fee Collection', particulars: 'First Quarter student fees received', debit: 125000, credit: 0, runningBalance: 575000, balanceType: 'Dr' },
      { date: '2026-04-10', voucherNo: 'PMT-014', accountHead: 'Langar Ration Expense', particulars: 'Wheat flour and pulses monthly supply', debit: 0, credit: 38500, runningBalance: 536500, balanceType: 'Dr' },
      { date: '2026-04-15', voucherNo: 'PMT-022', accountHead: 'Electricity Utility Bill', particulars: 'PSPCL high-tension connection bill', debit: 0, credit: 28400, runningBalance: 508100, balanceType: 'Dr' },
      { date: '2026-04-20', voucherNo: 'CNT-003', accountHead: 'Cash in Hand (Counter)', particulars: 'Cash withdrawn for institutional counter operations', debit: 0, credit: 25000, runningBalance: 483100, balanceType: 'Dr' },
    ],
  },
  {
    id: 'accounting_cash_book',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Cash Book Register',
    punjabiTitle: 'ਕੈਸ਼ ਬੁੱਕ ਰਜਿਸਟਰ',
    category: 'Daily Register',
    description: 'Daily cash drawer inflows, counter receipts, petty cash disbursements, and verified cash-in-hand.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'receiptNo', label: 'Receipt / Vch #', type: 'text', defaultVisible: true, defaultWidth: 15, defaultAlign: 'left' },
      { id: 'particulars', label: 'Particulars', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'counterpart', label: 'Counterpart Ledger', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'receiptAmount', label: 'Receipts / Inflow (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'paymentAmount', label: 'Payments / Outflow (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'cashBalance', label: 'Closing Cash in Hand (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-12', receiptNo: 'CB-101', particulars: 'Daily Golak Offerings & Donation Counter', counterpart: 'Gurdwara Sahib Golak Offerings', receiptAmount: 54000, paymentAmount: 0, cashBalance: 78500 },
      { date: '2026-04-12', receiptNo: 'CB-102', particulars: 'Langar dairy milk daily direct procurement', counterpart: 'Langar Milk Supplies', receiptAmount: 0, paymentAmount: 6400, cashBalance: 72100 },
      { date: '2026-04-12', receiptNo: 'CB-103', particulars: 'Sanitation chemicals and counter cleaning', counterpart: 'Campus Hygiene & Sanitization', receiptAmount: 0, paymentAmount: 1850, cashBalance: 70250 },
      { date: '2026-04-13', receiptNo: 'CB-104', particulars: 'Prospectus sales counter collections', counterpart: 'Prospectus & Form Fees', receiptAmount: 15000, paymentAmount: 0, cashBalance: 85250 },
    ],
  },
  {
    id: 'accounting_day_book',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Day Book Audit Register',
    punjabiTitle: 'ਰੋਜ਼ਨਾਮਚਾ ਆਡਿਟ ਰਜਿਸਟਰ',
    category: 'Daily Register',
    description: 'Chronological chronological register of all Receipts, Payments, Contras, and Journal Adjustments.',
    fields: [
      { id: 'time', label: 'Time', type: 'text', defaultVisible: true, defaultWidth: 10, defaultAlign: 'left' },
      { id: 'voucherNumber', label: 'Voucher #', type: 'text', defaultVisible: true, defaultWidth: 15, defaultAlign: 'left' },
      { id: 'voucherType', label: 'Type', type: 'badge', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'debitAccount', label: 'Debit Account', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'creditAccount', label: 'Credit Account', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'particulars', label: 'Narration / Reference', type: 'text', defaultVisible: true, defaultWidth: 30, defaultAlign: 'left' },
      { id: 'paymentMode', label: 'Mode', type: 'text', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'amount', label: 'Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { time: '10:15 AM', voucherNumber: 'RCP-2026-041', voucherType: 'Receipt', debitAccount: 'State Bank of India', creditAccount: 'Student Tuition Fee Collection', particulars: 'Fee for Class 10 NEFT-883921', paymentMode: 'Bank', amount: 45000 },
      { time: '11:30 AM', voucherNumber: 'PMT-2026-092', voucherType: 'Payment', debitAccount: 'Machinery Repairs & Maint.', creditAccount: 'State Bank of India', particulars: 'Generator oil replacement CHQ-40912', paymentMode: 'Cheque', amount: 12500 },
      { time: '02:00 PM', voucherNumber: 'CNT-2026-015', voucherType: 'Contra', debitAccount: 'State Bank of India', creditAccount: 'Cash in Hand (Counter)', particulars: 'Excess cash treasury bank deposit DEP-101', paymentMode: 'Cash', amount: 30000 },
      { time: '04:45 PM', voucherNumber: 'JV-2026-008', voucherType: 'Journal', debitAccount: 'Depreciation - Institutional Assets', creditAccount: 'Gurdwara Sahib Buildings', particulars: 'Annual straight-line asset depreciation', paymentMode: 'Journal', amount: 150000 },
    ],
  },
  {
    id: 'accounting_trial_balance',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Trial Balance Statement',
    punjabiTitle: 'ਕੱਚਾ ਚਿੱਠਾ (ਟ੍ਰਾਇਲ ਬੈਲੰਸ)',
    category: 'Financial Statements',
    description: 'Comprehensive general ledger accounts summary proving debit and credit balance equality.',
    fields: [
      { id: 'code', label: 'Code', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'name', label: 'Ledger / Particulars', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'subCategory', label: 'Group', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'openingDr', label: 'Opening Dr', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'openingCr', label: 'Opening Cr', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'debit', label: 'Period Dr', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'credit', label: 'Period Cr', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'closingDr', label: 'Closing Dr', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'closingCr', label: 'Closing Cr', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { code: '1001', name: 'State Bank of India (Treasury A/c)', category: 'Asset', subCategory: 'Bank Accounts', debit: 1240000, credit: 0 },
      { code: '1002', name: 'Cash in Hand (Counter & Golak)', category: 'Asset', subCategory: 'Cash-in-Hand', debit: 85000, credit: 0 },
      { code: '1100', name: 'Gurdwara Sahib & School Campus Building', category: 'Asset', subCategory: 'Fixed Assets', debit: 45000000, credit: 0 },
      { code: '2001', name: 'Sundry Vendor Payables & Provisions', category: 'Liability', subCategory: 'Current Liabilities', debit: 0, credit: 345000 },
      { code: '3001', name: 'Student Tuition & Admission Fee Fund', category: 'Income', subCategory: 'Fee Incomes', debit: 0, credit: 28400000 },
      { code: '4001', name: 'Teaching & Administrative Staff Salaries', category: 'Expense', subCategory: 'Payroll Expenses', debit: 22100000, credit: 0 },
      { code: '5001', name: 'SGPC Institutional Capital Reserve', category: 'Equity', subCategory: 'Reserves & Surplus', debit: 0, credit: 39680000 },
    ],
  },
  {
    id: 'accounting_balance_sheet',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Balance Sheet (Statement of Financial Position)',
    punjabiTitle: 'ਤੁਲਨ ਪੱਤਰ (ਬੈਲੰਸ ਸ਼ੀਟ)',
    category: 'Financial Statements',
    description: 'Institutional capital reserves, liabilities, fixed physical assets, bank balances, and net position.',
    fields: [
      { id: 'side', label: 'Section', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'group', label: 'Group / Schedule', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'accountHead', label: 'Ledger Head', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'noteNo', label: 'Note #', type: 'text', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'currentAmount', label: 'Current Period (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'previousAmount', label: 'Previous Period (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { side: 'Liabilities', group: 'Capital Fund', accountHead: 'SGPC Institutional Endowment Reserve', noteNo: '1', currentAmount: 42500000, previousAmount: 40000000 },
      { side: 'Liabilities', group: 'Current Liabilities', accountHead: 'Sundry Creditors & Contractor Dues', noteNo: '2', currentAmount: 450000, previousAmount: 380000 },
      { side: 'Liabilities', group: 'Provisions', accountHead: 'Audit & Electricity Bill Provisions', noteNo: '3', currentAmount: 180000, previousAmount: 160000 },
      { side: 'Assets', group: 'Fixed Assets', accountHead: 'School Buildings & Sports Complex', noteNo: '4', currentAmount: 38000000, previousAmount: 36500000 },
      { side: 'Assets', group: 'Current Assets', accountHead: 'Bank & Treasury Balances (SBI & PSB)', noteNo: '5', currentAmount: 5130000, previousAmount: 4040000 },
    ],
  },
  {
    id: 'accounting_income_expenditure',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Income & Expenditure (Profit & Loss)',
    punjabiTitle: 'ਆਮਦਨ ਅਤੇ ਖਰਚਾ ਲੇਖਾ',
    category: 'Financial Statements',
    description: 'Operational incomes, fees, grants vs administrative expenses, staff wages, and institutional surplus/deficit.',
    fields: [
      { id: 'type', label: 'Classification', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'group', label: 'Category / Group', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'head', label: 'Income / Expense Head', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'budgeted', label: 'Budgeted (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right' },
      { id: 'actual', label: 'Actual Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'variance', label: 'Variance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { type: 'Income', group: 'Academic Fees', head: 'Student Tuition & Composite Annual Fee', budgeted: 28000000, actual: 28400000, variance: 400000 },
      { type: 'Income', group: 'Charitable Offerings', head: 'Gurdwara Sahib Golak & Special Gurpurab Donations', budgeted: 1500000, actual: 1820000, variance: 320000 },
      { type: 'Expense', group: 'Staff Costs', head: 'Faculty & Support Staff Gross Salaries', budgeted: 21500000, actual: 21250000, variance: -250000 },
      { type: 'Expense', group: 'Campus Operations', head: 'Langar Community Kitchen Groceries & Dairy', budgeted: 1200000, actual: 1180000, variance: -20000 },
      { type: 'Expense', group: 'Utilities', head: 'Electricity, High Tension Power & Diesel Generator', budgeted: 850000, actual: 920000, variance: 70000 },
    ],
  },
  {
    id: 'accounting_receipts',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Receipts Register',
    punjabiTitle: 'ਆਮਦਨ ਰਸੀਦਾਂ ਰਜਿਸਟਰ',
    category: 'Voucher Register',
    description: 'Detailed statement of all incoming receipts including tuition fees, donations, and bank interest.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'receiptNo', label: 'Receipt #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'receivedFrom', label: 'Received From / Entity', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'accountHead', label: 'Income Account Head', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'mode', label: 'Payment Mode', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'reference', label: 'Cheque / UTR Ref', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'amount', label: 'Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-18', receiptNo: 'RCP-8801', receivedFrom: 'Gurkiran Singh (Adm 4921)', accountHead: 'Tuition Fee Collection', mode: 'Online UPI', reference: 'UPI-992140', amount: 32500 },
      { date: '2026-04-18', receiptNo: 'RCP-8802', receivedFrom: 'Sardar Baldev Singh Ji', accountHead: 'Special Gurpurab Langar Sewa', mode: 'Cheque', reference: 'CHQ-80129', amount: 51000 },
      { date: '2026-04-19', receiptNo: 'RCP-8803', receivedFrom: 'SBI Institutional Treasury', accountHead: 'Term Deposit Interest Accrual', mode: 'Bank Transfer', reference: 'INT-APR-26', amount: 84200 },
    ],
  },
  {
    id: 'accounting_payments',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Payments Disbursement Register',
    punjabiTitle: 'ਭੁਗਤਾਨ ਵਾਊਚਰ ਰਜਿਸਟਰ',
    category: 'Voucher Register',
    description: 'Comprehensive disbursement audit log covering vendor settlements, payroll releases, and petty cash.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'voucherNo', label: 'Voucher #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'beneficiary', label: 'Payee / Vendor', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'debitHead', label: 'Expense Account Head', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'bankAccount', label: 'Disbursing Bank', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'chequeNo', label: 'Cheque / NEFT #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'amount', label: 'Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-20', voucherNo: 'PMT-4011', beneficiary: 'Guru Ram Das Medical Hall', debitHead: 'Campus Medical & First Aid', bankAccount: 'SBI A/c 30129', chequeNo: 'NEFT-491294', amount: 35000 },
      { date: '2026-04-20', voucherNo: 'PMT-4012', beneficiary: 'PSPCL Sub-Division Nabha', debitHead: 'Electricity Utility Bills', bankAccount: 'SBI A/c 30129', chequeNo: 'RTGS-99014', amount: 82400 },
      { date: '2026-04-21', voucherNo: 'PMT-4013', beneficiary: 'Khalsa Stationery Mart', debitHead: 'Examination Papers & Printing', bankAccount: 'PSB A/c 1092', chequeNo: 'CHQ-22019', amount: 48900 },
    ],
  },
  {
    id: 'accounting_journal_entries',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Journal Entries Register (JVs)',
    punjabiTitle: 'ਜਰਨਲ ਇੰਦਰਾਜ ਰਜਿਸਟਰ',
    category: 'Voucher Register',
    description: 'Double-entry balanced non-cash adjustment entries, provisions, corrections, and asset depreciation.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'jvNo', label: 'JV #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'reference', label: 'Reference / Bill #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'narration', label: 'Audited Narration', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'totalDebit', label: 'Debit Total (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'totalCredit', label: 'Credit Total (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'status', label: 'Status', type: 'badge', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-25', jvNo: 'JV-2026-010', reference: 'DEP-FY26', narration: 'Straight-line building depreciation provision per committee approval', totalDebit: 150000, totalCredit: 150000, status: 'Posted' },
      { date: '2026-04-26', jvNo: 'JV-2026-011', reference: 'BILL-492', narration: 'Unbilled library computer maintenance adjustment', totalDebit: 24000, totalCredit: 24000, status: 'Posted' },
    ],
  },
  {
    id: 'accounting_bank_reconciliation',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Bank Reconciliation Statement (BRS)',
    punjabiTitle: 'ਬੈਂਕ ਮੇਲ-ਮਿਲਾਪ ਸਟੇਟਮੈਂਟ (BRS)',
    category: 'Reconciliation',
    description: 'Reconciliation between school bank ledger balance and official bank statement ending balances.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'bankAccount', label: 'Bank Account', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'bookBalance', label: 'Balance as per Books (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'uncreditedCheques', label: 'Uncredited Cheques (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'unpresentedCheques', label: 'Unpresented Cheques (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'bankStatementBalance', label: 'Balance as per Bank (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'status', label: 'Status', type: 'badge', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-30', bankAccount: 'State Bank of India (Treasury 30129)', bookBalance: 1240000, uncreditedCheques: 45000, unpresentedCheques: 125000, bankStatementBalance: 1320000, status: 'Reconciled' },
      { date: '2026-04-30', bankAccount: 'Punjab & Sind Bank (Current 1042)', bookBalance: 580000, uncreditedCheques: 0, unpresentedCheques: 38000, bankStatementBalance: 618000, status: 'Reconciled' },
    ],
  },
  {
    id: 'accounting_account_statements',
    moduleId: 'accounting',
    moduleName: 'Accounting',
    modulePunjabi: 'ਲੇਖਾ-ਜੋਖਾ',
    title: 'Individual Account Statement',
    punjabiTitle: 'ਖਾਤਾਵਾਰ ਸਟੇਟਮੈਂਟ',
    category: 'Statements',
    description: 'Dedicated statement for any selected vendor, student head, bank, or operational ledger account.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'voucherNo', label: 'Vch #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'narration', label: 'Transaction Details', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'debit', label: 'Debit (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'credit', label: 'Credit (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'balance', label: 'Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-01', voucherNo: 'OB-2026', narration: 'Opening balance brought forward', debit: 0, credit: 35000, balance: 35000 },
      { date: '2026-04-10', voucherNo: 'BILL-109', narration: 'Invoice for science lab apparatus and beakers', debit: 0, credit: 42000, balance: 77000 },
      { date: '2026-04-18', voucherNo: 'PMT-4011', narration: 'Part payment via SBI NEFT-491294', debit: 50000, credit: 0, balance: 27000 },
    ],
  },

  // --------------------------------------------------------------------------
  // 2. FEE MANAGEMENT MODULE
  // --------------------------------------------------------------------------
  {
    id: 'fee_collection',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Fee Collection Register',
    punjabiTitle: 'ਫੀਸ ਵਸੂਲੀ ਰਜਿਸਟਰ',
    category: 'Collections',
    description: 'Daily and periodic summary of student fees collected across all classes and payment gateways.',
    fields: [
      { id: 'receiptDate', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'receiptNo', label: 'Receipt #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'admissionNo', label: 'Admission #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'className', label: 'Class & Sec', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'feeCategory', label: 'Fee Category', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'left' },
      { id: 'paymentMode', label: 'Mode', type: 'badge', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'amount', label: 'Total Paid (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { receiptDate: '2026-04-15', receiptNo: 'FEE-2026-1001', studentName: 'Simranjeet Kaur', admissionNo: 'ADM-4012', className: '10-A', feeCategory: 'General Tuition', paymentMode: 'Online', amount: 18500 },
      { receiptDate: '2026-04-15', receiptNo: 'FEE-2026-1002', studentName: 'Harpreet Singh', admissionNo: 'ADM-4013', className: '8-B', feeCategory: 'Hostel & Mess', paymentMode: 'Cash', amount: 24000 },
      { receiptDate: '2026-04-16', receiptNo: 'FEE-2026-1003', studentName: 'Amandeep Singh', admissionNo: 'ADM-3990', className: '12-Sci', feeCategory: 'Composite Fee', paymentMode: 'Cheque', amount: 22000 },
      { receiptDate: '2026-04-16', receiptNo: 'FEE-2026-1004', studentName: 'Gurleen Kaur', admissionNo: 'ADM-4105', className: '6-A', feeCategory: 'Transport Fee', paymentMode: 'Online', amount: 6500 },
    ],
  },
  {
    id: 'fee_outstanding',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Outstanding Fees Defaulters Statement',
    punjabiTitle: 'ਬਕਾਇਆ ਫੀਸ ਸੂਚੀ',
    category: 'Audit & Dues',
    description: 'Classwise aging analysis of unpaid student dues, overdue balances, and parent contact details.',
    fields: [
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'fatherName', label: "Father's Name", type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'className', label: 'Class', type: 'text', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'phone', label: 'Contact Phone', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'totalBilled', label: 'Total Billed (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'totalPaid', label: 'Paid (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'balanceDue', label: 'Balance Due (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'dueDays', label: 'Days Overdue', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { admissionNo: 'ADM-3810', studentName: 'Fateh Singh', fatherName: 'Sardar Jaswant Singh', className: '9-B', phone: '9876543210', totalBilled: 35000, totalPaid: 15000, balanceDue: 20000, dueDays: '45 Days' },
      { admissionNo: 'ADM-3920', studentName: 'Navjot Kaur', fatherName: 'Sardar Kuldeep Singh', className: '11-Arts', phone: '9812345678', totalBilled: 42000, totalPaid: 20000, balanceDue: 22000, dueDays: '60 Days' },
      { admissionNo: 'ADM-4015', studentName: 'Bikramjit Singh', fatherName: 'Sardar Gurmukh Singh', className: '7-A', phone: '9988776655', totalBilled: 28000, totalPaid: 10000, balanceDue: 18000, dueDays: '30 Days' },
    ],
  },
  {
    id: 'fee_student_ledger',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Individual Student Fee Ledger',
    punjabiTitle: 'ਵਿਦਿਆਰਥੀ ਫੀਸ ਖਾਤਾ ਬਹੀ',
    category: 'Student Accounts',
    description: 'Detailed billing, payment receipts, concessions, and running fee balance for any single student.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'transactionRef', label: 'Ref / Receipt #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'particulars', label: 'Description', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'feeHead', label: 'Fee Head', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
      { id: 'debitBilled', label: 'Fee Billed (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'creditPaid', label: 'Fee Paid (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'balance', label: 'Balance Outstanding (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-01', transactionRef: 'BILL-Q1-26', particulars: 'Term 1 Tuition & Computer Fee Assessment', feeHead: 'Tuition Fee', debitBilled: 18500, creditPaid: 0, balance: 18500 },
      { date: '2026-04-15', transactionRef: 'FEE-2026-1001', particulars: 'Payment received via HDFC Netbanking', feeHead: 'Tuition Fee', debitBilled: 0, creditPaid: 18500, balance: 0 },
      { date: '2026-07-01', transactionRef: 'BILL-Q2-26', particulars: 'Term 2 Tuition & Sports Fee Assessment', feeHead: 'Tuition Fee', debitBilled: 18500, creditPaid: 0, balance: 18500 },
    ],
  },
  {
    id: 'fee_receipts',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Printed Fee Receipts Summary',
    punjabiTitle: 'ਫੀਸ ਰਸੀਦ ਸੰਖੇਪ',
    category: 'Collections',
    description: 'Audit log of all issued printable cash and online fee receipts with authorization timestamps.',
    fields: [
      { id: 'receiptNo', label: 'Receipt #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'studentName', label: 'Student', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'classSec', label: 'Class', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'amount', label: 'Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'cashier', label: 'Issued By', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { receiptNo: 'FEE-1001', date: '2026-04-15', studentName: 'Simranjeet Kaur', classSec: '10-A', amount: 18500, cashier: 'Gurpreet Singh (Clerk)' },
      { receiptNo: 'FEE-1002', date: '2026-04-15', studentName: 'Harpreet Singh', classSec: '8-B', amount: 24000, cashier: 'Gurpreet Singh (Clerk)' },
    ],
  },
  {
    id: 'fee_discounts',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Fee Concessions & Scholarships Report',
    punjabiTitle: 'ਫੀਸ ਛੋਟ ਅਤੇ ਵਜ਼ੀਫ਼ਾ ਰਿਪੋਰਟ',
    category: 'Concessions',
    description: 'Approved scholarship concessions, sibling discounts, staff wards benefits, and merit remissions.',
    fields: [
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'category', label: 'Concession Category', type: 'badge', defaultVisible: true, defaultWidth: 20, defaultAlign: 'center' },
      { id: 'approvedBy', label: 'Sanctioned By', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
      { id: 'originalFee', label: 'Original Fee (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'discountAmount', label: 'Discount Sanctioned (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'netPayable', label: 'Net Payable (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { admissionNo: 'ADM-4102', studentName: 'Prabhjot Singh', category: 'Staff Ward Concession', approvedBy: 'Secretary Education, SGPC', originalFee: 32000, discountAmount: 16000, netPayable: 16000 },
      { admissionNo: 'ADM-4180', studentName: 'Jasleen Kaur', category: 'Merit Scholarship', approvedBy: 'Principal Council', originalFee: 32000, discountAmount: 10000, netPayable: 22000 },
    ],
  },
  {
    id: 'fee_fines',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Late Fee & Penalties Register',
    punjabiTitle: 'ਦੇਰੀ ਫੀਸ ਅਤੇ ਜੁਰਮਾਨਾ ਰਜਿਸਟਰ',
    category: 'Audit & Dues',
    description: 'Summary of levied late payment fines, library penalties, and disciplinary fee additions.',
    fields: [
      { id: 'date', label: 'Date Levied', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'fineReason', label: 'Fine Type / Reason', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'amount', label: 'Fine Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'waived', label: 'Waived Off (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right' },
      { id: 'status', label: 'Collection Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-20', studentName: 'Fateh Singh', fineReason: 'Late Tuition Fee Surcharge', amount: 500, waived: 0, status: 'Pending' },
      { date: '2026-04-21', studentName: 'Manpreet Kaur', fineReason: 'Library Book Replacement Fine', amount: 350, waived: 0, status: 'Collected' },
    ],
  },
  {
    id: 'fee_refunds',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Fee Refunds & Adjustments Report',
    punjabiTitle: 'ਫੀਸ ਰਿਫੰਡ ਰਿਪੋਰਟ',
    category: 'Adjustments',
    description: 'Audit log of authorized student fee refunds, security deposit returns, and withdrawal adjustments.',
    fields: [
      { id: 'refundDate', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'voucherNo', label: 'Refund Vch #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'reason', label: 'Reason for Refund', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
      { id: 'amount', label: 'Refund Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'mode', label: 'Payment Mode', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { refundDate: '2026-04-22', voucherNo: 'REF-2026-01', studentName: 'Baljinder Singh', reason: 'Security deposit return on completion of 12th', amount: 5000, mode: 'Bank Transfer' },
    ],
  },
  {
    id: 'fee_head_summary',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Fee Head-Wise Collection Summary',
    punjabiTitle: 'ਫੀਸ ਹੈੱਡ-ਵਾਰ ਸੰਖੇਪ',
    category: 'Analytics',
    description: 'Breakdown of total revenue categorized by Tuition, Building, Sports, Computer, and Transport heads.',
    fields: [
      { id: 'feeHead', label: 'Fee Head Name', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
      { id: 'targetBilled', label: 'Budget Target (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'collectedAmount', label: 'Total Collected (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'outstandingAmount', label: 'Balance Outstanding (₹)', type: 'currency', defaultVisible: true, defaultWidth: 22, defaultAlign: 'right', isSummarizable: true },
      { id: 'recoveryPercent', label: 'Recovery %', type: 'percentage', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { feeHead: 'Tuition Fee (Quarterly)', targetBilled: 24000000, collectedAmount: 22800000, outstandingAmount: 1200000, recoveryPercent: '95.0%' },
      { feeHead: 'Computer & Lab Fee', targetBilled: 2500000, collectedAmount: 2400000, outstandingAmount: 100000, recoveryPercent: '96.0%' },
      { feeHead: 'Transport Bus Facility', targetBilled: 4500000, collectedAmount: 4100000, outstandingAmount: 400000, recoveryPercent: '91.1%' },
      { feeHead: 'Sports & Annual Function Fund', targetBilled: 1200000, collectedAmount: 1150000, outstandingAmount: 50000, recoveryPercent: '95.8%' },
    ],
  },
  {
    id: 'fee_class_collection',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Class-Wise Fee Collection Report',
    punjabiTitle: 'ਜਮਾਤ-ਵਾਰ ਫੀਸ ਸੰਖੇਪ',
    category: 'Analytics',
    description: 'Total fee recoveries, active student counts, and collection efficiency across each grade.',
    fields: [
      { id: 'className', label: 'Class / Grade', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'studentCount', label: 'Enrolled Students', type: 'number', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center', isSummarizable: true },
      { id: 'demand', label: 'Total Demand (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'collected', label: 'Collected (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'defaulterCount', label: 'Pending Count', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center', isSummarizable: true },
      { id: 'efficiency', label: 'Efficiency', type: 'percentage', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { className: 'Grade 10', studentCount: 140, demand: 3500000, collected: 3350000, defaulterCount: 6, efficiency: '95.7%' },
      { className: 'Grade 11', studentCount: 125, demand: 4200000, collected: 3950000, defaulterCount: 8, efficiency: '94.0%' },
      { className: 'Grade 12', studentCount: 130, demand: 4500000, collected: 4320000, defaulterCount: 5, efficiency: '96.0%' },
    ],
  },
  {
    id: 'fee_monthly_collection',
    moduleId: 'fee_management',
    moduleName: 'Fee Management',
    modulePunjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ',
    title: 'Monthly Fee Collection Trends',
    punjabiTitle: 'ਮਾਸਿਕ ਫੀਸ ਸੰਗ੍ਰਹਿ ਰੁਝਾਨ',
    category: 'Analytics',
    description: 'Month-by-month inflow trends comparing digital UPI payments against cash and banking transfers.',
    fields: [
      { id: 'month', label: 'Month', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'onlineUpi', label: 'Online / Gateway (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'cashCounter', label: 'Cash Counter (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'bankTransfer', label: 'Bank / Cheque (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'totalMonthly', label: 'Total Inflow (₹)', type: 'currency', defaultVisible: true, defaultWidth: 22, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { month: 'April 2026', onlineUpi: 4500000, cashCounter: 1200000, bankTransfer: 3100000, totalMonthly: 8800000 },
      { month: 'May 2026', onlineUpi: 2200000, cashCounter: 450000, bankTransfer: 1100000, totalMonthly: 3750000 },
      { month: 'June 2026', onlineUpi: 1800000, cashCounter: 320000, bankTransfer: 950000, totalMonthly: 3070000 },
    ],
  },

  // --------------------------------------------------------------------------
  // 3. BUDGET MANAGEMENT MODULE
  // --------------------------------------------------------------------------
  {
    id: 'budget_allocation',
    moduleId: 'budget_management',
    moduleName: 'Budget Management',
    modulePunjabi: 'ਬਜਟ ਪ੍ਰਬੰਧਨ',
    title: 'Annual Budget Allocation Schedule',
    punjabiTitle: 'ਸਾਲਾਨਾ ਬਜਟ ਵੰਡ ਸ਼ਡਿਊਲ',
    category: 'Budgeting',
    description: 'Sanctioned budget heads, sub-allocations, capital expenditure limits, and central committee approvals.',
    fields: [
      { id: 'headCode', label: 'Head Code', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'headTitle', label: 'Budget Head / Department', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
      { id: 'proposedAmount', label: 'Proposed (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right' },
      { id: 'sanctionedAmount', label: 'Sanctioned by SGPC (₹)', type: 'currency', defaultVisible: true, defaultWidth: 22, defaultAlign: 'right', isSummarizable: true },
      { id: 'approvedDate', label: 'Sanction Date', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'resolutionNo', label: 'Resolution #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { headCode: 'B-101', headTitle: 'Academic Faculty Salaries & DA', proposedAmount: 22000000, sanctionedAmount: 21500000, approvedDate: '2026-03-25', resolutionNo: 'RES-410' },
      { headCode: 'B-102', headTitle: 'Science Lab Modernization & Apparatus', proposedAmount: 1500000, sanctionedAmount: 1200000, approvedDate: '2026-03-25', resolutionNo: 'RES-412' },
      { headCode: 'B-103', headTitle: 'Campus Solar Energy Installation', proposedAmount: 3500000, sanctionedAmount: 3500000, approvedDate: '2026-03-25', resolutionNo: 'RES-415' },
    ],
  },
  {
    id: 'budget_utilization',
    moduleId: 'budget_management',
    moduleName: 'Budget Management',
    modulePunjabi: 'ਬਜਟ ਪ੍ਰਬੰਧਨ',
    title: 'Budget Utilization Audit Statement',
    punjabiTitle: 'ਬਜਟ ਵਰਤੋਂ ਆਡਿਟ ਸਟੇਟਮੈਂਟ',
    category: 'Utilization',
    description: 'Quarterly review tracking actual spent vs sanctioned allocations with burn rate indicators.',
    fields: [
      { id: 'budgetHead', label: 'Budget Head', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'allocated', label: 'Allocated (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'committed', label: 'Committed / Orders (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'actualSpent', label: 'Actual Spent (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'unspentBalance', label: 'Unspent Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'burnRate', label: 'Burn %', type: 'percentage', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { budgetHead: 'Teaching Staff Salaries', allocated: 21500000, committed: 0, actualSpent: 5375000, unspentBalance: 16125000, burnRate: '25.0%' },
      { budgetHead: 'Science Lab Modernization', allocated: 1200000, committed: 450000, actualSpent: 380000, unspentBalance: 370000, burnRate: '69.2%' },
      { budgetHead: 'Langar Community Meals', allocated: 1200000, committed: 100000, actualSpent: 295000, unspentBalance: 805000, burnRate: '32.9%' },
    ],
  },
  {
    id: 'budget_variance',
    moduleId: 'budget_management',
    moduleName: 'Budget Management',
    modulePunjabi: 'ਬਜਟ ਪ੍ਰਬੰਧਨ',
    title: 'Budget Variance & Discrepancy Analysis',
    punjabiTitle: 'ਬਜਟ ਭਿੰਨਤਾ ਵਿਸ਼ਲੇਸ਼ਣ',
    category: 'Variance',
    description: 'Variance analysis flagging overspent departments, savings, and required supplementary grants.',
    fields: [
      { id: 'head', label: 'Budget Head', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'budget', label: 'Sanctioned Budget (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'actual', label: 'Actual Expense (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'varianceAmount', label: 'Variance Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
      { id: 'status', label: 'Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { head: 'Electricity & High Tension Utilities', budget: 850000, actual: 920000, varianceAmount: -70000, status: 'Over Budget' },
      { head: 'Campus Vehicle Fuel & Transport', budget: 1400000, actual: 1280000, varianceAmount: 120000, status: 'Within Budget' },
    ],
  },
  {
    id: 'budget_approved',
    moduleId: 'budget_management',
    moduleName: 'Budget Management',
    modulePunjabi: 'ਬਜਟ ਪ੍ਰਬੰਧਨ',
    title: 'Official Approved Budgets Archive',
    punjabiTitle: 'ਮਨਜ਼ੂਰਸ਼ੁਦਾ ਬਜਟ ਆਰਕਾਈਵ',
    category: 'Budgeting',
    description: 'Historical archive of official budget orders signed by SGPC Central Directorate.',
    fields: [
      { id: 'fy', label: 'Financial Year', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'sanctionOrderNo', label: 'Sanction Order #', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'center' },
      { id: 'totalBudget', label: 'Total Outlay (₹)', type: 'currency', defaultVisible: true, defaultWidth: 22, defaultAlign: 'right', isSummarizable: true },
      { id: 'sanctionedBy', label: 'Approving Authority', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { fy: '2026-27', sanctionOrderNo: 'SGPC-EDU-SAN-2026', totalBudget: 48500000, sanctionedBy: 'President, SGPC' },
      { fy: '2025-26', sanctionOrderNo: 'SGPC-EDU-SAN-2025', totalBudget: 44200000, sanctionedBy: 'President, SGPC' },
    ],
  },
  {
    id: 'budget_summary',
    moduleId: 'budget_management',
    moduleName: 'Budget Management',
    modulePunjabi: 'ਬਜਟ ਪ੍ਰਬੰਧਨ',
    title: 'Executive Budget Summary Dashboard',
    punjabiTitle: 'ਕਾਰਜਕਾਰੀ ਬਜਟ ਸੰਖੇਪ',
    category: 'Analytics',
    description: 'High-level synthesis for School Managing Committee and Directorate leadership.',
    fields: [
      { id: 'category', label: 'Expenditure Sector', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'annualBudget', label: 'Annual Budget (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'yearToDateSpent', label: 'YTD Spent (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'availableFunds', label: 'Available (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { category: 'Staff Compensation & Salaries', annualBudget: 24000000, yearToDateSpent: 6000000, availableFunds: 18000000 },
      { category: 'Institutional Infrastructure', annualBudget: 8000000, yearToDateSpent: 2100000, availableFunds: 5900000 },
      { category: 'Student Welfare & Langar', annualBudget: 3500000, yearToDateSpent: 920000, availableFunds: 2580000 },
    ],
  },

  // --------------------------------------------------------------------------
  // 4. SALARY & PAYROLL MODULE
  // --------------------------------------------------------------------------
  {
    id: 'salary_register',
    moduleId: 'salary_payroll',
    moduleName: 'Salary & Payroll',
    modulePunjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    title: 'Monthly Salary Register (Acquittance Roll)',
    punjabiTitle: 'ਮਹੀਨਾਵਾਰ ਤਨਖਾਹ ਰਜਿਸਟਰ',
    category: 'Payroll',
    description: 'Full monthly salary roll showing Basic Pay, Grade Pay, DA, HRA, Provident Fund deductions, and Net Pay.',
    fields: [
      { id: 'empCode', label: 'Emp Code', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'employeeName', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'designation', label: 'Designation', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
      { id: 'basicPay', label: 'Basic Pay (₹)', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'da', label: 'DA / Allowances (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'grossSalary', label: 'Gross Salary (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'pfDeduction', label: 'EPF / GPF (₹)', type: 'currency', defaultVisible: true, defaultWidth: 15, defaultAlign: 'right', isSummarizable: true },
      { id: 'tdsDeduction', label: 'TDS (₹)', type: 'currency', defaultVisible: true, defaultWidth: 12, defaultAlign: 'right', isSummarizable: true },
      { id: 'netPayable', label: 'Net Payable (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'bankAccountNo', label: 'Bank A/c', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { empCode: 'EMP-101', employeeName: 'Sardar Manjit Singh', designation: 'Principal / Director', basicPay: 65000, da: 32500, grossSalary: 97500, pfDeduction: 7800, tdsDeduction: 5000, netPayable: 84700, bankAccountNo: 'SBI-3019284' },
      { empCode: 'EMP-102', employeeName: 'Jaspreet Kaur', designation: 'PGT Mathematics', basicPay: 42000, da: 21000, grossSalary: 63000, pfDeduction: 5040, tdsDeduction: 2000, netPayable: 55960, bankAccountNo: 'PSB-9912048' },
      { empCode: 'EMP-103', employeeName: 'Gursharan Singh', designation: 'TGT Science', basicPay: 36000, da: 18000, grossSalary: 54000, pfDeduction: 4320, tdsDeduction: 1500, netPayable: 48180, bankAccountNo: 'SBI-4019281' },
    ],
  },
  {
    id: 'salary_slips',
    moduleId: 'salary_payroll',
    moduleName: 'Salary & Payroll',
    modulePunjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    title: 'Employee Salary Payslips Summary',
    punjabiTitle: 'ਕਰਮਚਾਰੀ ਤਨਖਾਹ ਪਰਚੀ ਸੰਖੇਪ',
    category: 'Payslips',
    description: 'Summary of individualized employee payslips with attendance days and statutory deductions.',
    fields: [
      { id: 'slipNo', label: 'Payslip #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'monthYear', label: 'Month', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'employeeName', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'workedDays', label: 'Days Worked', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'netSalary', label: 'Net Disbursed (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { slipNo: 'PS-APR26-01', monthYear: 'April 2026', employeeName: 'Sardar Manjit Singh', workedDays: 30, netSalary: 84700 },
      { slipNo: 'PS-APR26-02', monthYear: 'April 2026', employeeName: 'Jaspreet Kaur', workedDays: 30, netSalary: 55960 },
    ],
  },
  {
    id: 'salary_payroll_summary',
    moduleId: 'salary_payroll',
    moduleName: 'Salary & Payroll',
    modulePunjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    title: 'Department-Wise Payroll Summary',
    punjabiTitle: 'ਵਿਭਾਗ-ਵਾਰ ਪੇਰੋਲ ਸੰਖੇਪ',
    category: 'Analytics',
    description: 'Total teaching, administrative, sports, and supporting staff gross wage disbursements.',
    fields: [
      { id: 'department', label: 'Department / Wing', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'staffCount', label: 'Staff Count', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center', isSummarizable: true },
      { id: 'grossWages', label: 'Gross Wages (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'totalDeductions', label: 'Deductions (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'netDisbursed', label: 'Net Disbursed (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { department: 'Senior Wing Faculty (PGT/TGT)', staffCount: 42, grossWages: 2450000, totalDeductions: 320000, netDisbursed: 2130000 },
      { department: 'Primary & Junior Faculty', staffCount: 28, grossWages: 1350000, totalDeductions: 175000, netDisbursed: 1175000 },
      { department: 'Administrative & Accounts Office', staffCount: 8, grossWages: 420000, totalDeductions: 54000, netDisbursed: 366000 },
      { department: 'Security, Support & Langar Sewadars', staffCount: 16, grossWages: 380000, totalDeductions: 38000, netDisbursed: 342000 },
    ],
  },
  {
    id: 'salary_approval',
    moduleId: 'salary_payroll',
    moduleName: 'Salary & Payroll',
    modulePunjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    title: 'Salary Sanction & Approval Audit Report',
    punjabiTitle: 'ਤਨਖਾਹ ਪ੍ਰਵਾਨਗੀ ਆਡਿਟ ਰਿਪੋਰਟ',
    category: 'Approvals',
    description: 'Review of multi-tier payroll audit checks, secretary sanction signatures, and bank transfer authorizations.',
    fields: [
      { id: 'batchId', label: 'Payroll Batch #', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
      { id: 'month', label: 'Payroll Month', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'totalEmployees', label: 'Employees', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'netAmount', label: 'Total Net Payout (₹)', type: 'currency', defaultVisible: true, defaultWidth: 22, defaultAlign: 'right', isSummarizable: true },
      { id: 'auditedBy', label: 'Audited By', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
      { id: 'sanctionStatus', label: 'Approval Status', type: 'badge', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { batchId: 'PAY-APR-2026', month: 'April 2026', totalEmployees: 94, netAmount: 4013000, auditedBy: 'Senior Auditor, SGPC', sanctionStatus: 'Approved & Funded' },
    ],
  },
  {
    id: 'salary_deductions',
    moduleId: 'salary_payroll',
    moduleName: 'Salary & Payroll',
    modulePunjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    title: 'Statutory & Voluntary Deductions Schedule',
    punjabiTitle: 'ਕਟੌਤੀਆਂ ਸ਼ਡਿਊਲ (EPF/TDS)',
    category: 'Deductions',
    description: 'Detailed EPF, ESI, TDS, professional tax, and staff society deductions for government deposit.',
    fields: [
      { id: 'employee', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'epfEmployee', label: 'EPF Share (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'epfEmployer', label: 'Employer EPF (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'incomeTaxTds', label: 'Income Tax TDS (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'loanRecovery', label: 'Advance Recovery (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { employee: 'Sardar Manjit Singh', epfEmployee: 7800, epfEmployer: 7800, incomeTaxTds: 5000, loanRecovery: 0 },
      { employee: 'Jaspreet Kaur', epfEmployee: 5040, epfEmployer: 5040, incomeTaxTds: 2000, loanRecovery: 2500 },
    ],
  },
  {
    id: 'salary_advances',
    moduleId: 'salary_payroll',
    moduleName: 'Salary & Payroll',
    modulePunjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    title: 'Staff Advances & Loans Outstanding Ledger',
    punjabiTitle: 'ਸਟਾਫ਼ ਪੇਸ਼ਗੀ ਅਤੇ ਕਰਜ਼ਾ ਲੇਖਾ',
    category: 'Advances',
    description: 'Summary of disbursed salary advances, monthly recovery installments, and outstanding staff balances.',
    fields: [
      { id: 'employee', label: 'Staff Member', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'sanctionDate', label: 'Sanction Date', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'principalSanctioned', label: 'Principal (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'monthlyDeduction', label: 'Monthly EMI (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right' },
      { id: 'totalRecovered', label: 'Recovered (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'balanceDue', label: 'Balance Outstanding (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { employee: 'Jaspreet Kaur', sanctionDate: '2026-01-15', principalSanctioned: 25000, monthlyDeduction: 2500, totalRecovered: 10000, balanceDue: 15000 },
      { employee: 'Harbinder Singh (Driver)', sanctionDate: '2026-02-10', principalSanctioned: 15000, monthlyDeduction: 1500, totalRecovered: 4500, balanceDue: 10500 },
    ],
  },
  {
    id: 'salary_arrears',
    moduleId: 'salary_payroll',
    moduleName: 'Salary & Payroll',
    modulePunjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    title: 'Salary Arrears & Grade Increment Register',
    punjabiTitle: 'ਤਨਖਾਹ ਬਕਾਇਆ ਰਜਿਸਟਰ',
    category: 'Arrears',
    description: 'Approved revision arrears, pending DA increment differences, and retrospective salary settlements.',
    fields: [
      { id: 'empCode', label: 'Emp Code', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'employee', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'arrearPeriod', label: 'Arrear Period', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
      { id: 'arrearAmount', label: 'Arrears Due (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'settlementStatus', label: 'Disbursement Status', type: 'badge', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { empCode: 'EMP-102', employee: 'Jaspreet Kaur', arrearPeriod: 'Jan 2026 - Mar 2026', arrearAmount: 8400, settlementStatus: 'Sanctioned' },
    ],
  },

  // --------------------------------------------------------------------------
  // 5. PURCHASE & EXPENSES MODULE
  // --------------------------------------------------------------------------
  {
    id: 'purchase_orders',
    moduleId: 'purchase_expenses',
    moduleName: 'Purchase & Expenses',
    modulePunjabi: 'ਖਰੀਦ ਅਤੇ ਖਰਚੇ',
    title: 'Purchase Orders Register',
    punjabiTitle: 'ਖਰੀਦ ਆਰਡਰ ਰਜਿਸਟਰ',
    category: 'Procurement',
    description: 'Official purchase orders issued to institutional vendors for laboratory, stationery, and building goods.',
    fields: [
      { id: 'poNumber', label: 'PO #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'date', label: 'PO Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'vendorName', label: 'Vendor / Supplier', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'itemDescription', label: 'Material Description', type: 'text', defaultVisible: true, defaultWidth: 30, defaultAlign: 'left' },
      { id: 'totalCost', label: 'Total Cost (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'deliveryStatus', label: 'Delivery Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { poNumber: 'PO-2026-088', date: '2026-04-10', vendorName: 'Khalsa Stationery Mart', itemDescription: 'Annual Examination Answer Sheets & Stationery', totalCost: 65000, deliveryStatus: 'Delivered' },
      { poNumber: 'PO-2026-089', date: '2026-04-12', vendorName: 'Guru Ram Das Medical Hall', itemDescription: 'Medical Room First Aid & Bandages', totalCost: 18500, deliveryStatus: 'Dispatched' },
    ],
  },
  {
    id: 'purchase_bills',
    moduleId: 'purchase_expenses',
    moduleName: 'Purchase & Expenses',
    modulePunjabi: 'ਖਰੀਦ ਅਤੇ ਖਰਚੇ',
    title: 'Vendor Bills & Invoices Payable Register',
    punjabiTitle: 'ਸਪਲਾਇਰ ਬਿੱਲ ਰਜਿਸਟਰ',
    category: 'Invoices',
    description: 'Inward vendor tax invoices, goods inspection sign-offs, payment approvals, and unpaid liabilities.',
    fields: [
      { id: 'billNo', label: 'Invoice #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'billDate', label: 'Bill Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'vendorName', label: 'Vendor Name', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'expenseHead', label: 'Chargeable Head', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'totalAmount', label: 'Bill Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'approvalStatus', label: 'Approval Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { billNo: 'INV-4921', billDate: '2026-04-14', vendorName: 'Guru Nanak Dairy & Provisions', expenseHead: 'Langar Milk Expense', totalAmount: 38500, approvalStatus: 'Approved' },
      { billNo: 'INV-8802', billDate: '2026-04-16', vendorName: 'PSPCL Nabha', expenseHead: 'Electricity Utility', totalAmount: 82400, approvalStatus: 'Passed for Payment' },
    ],
  },
  {
    id: 'purchase_expenses',
    moduleId: 'purchase_expenses',
    moduleName: 'Purchase & Expenses',
    modulePunjabi: 'ਖਰੀਦ ਅਤੇ ਖਰਚੇ',
    title: 'Institutional Expense Register',
    punjabiTitle: 'ਸੰਸਥਾਗਤ ਖਰਚਾ ਰਜਿਸਟਰ',
    category: 'Expenses',
    description: 'Consolidated category-wise operational expense report covering repair, transport, printing, and supplies.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'voucherNo', label: 'Voucher #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'category', label: 'Expense Category', type: 'badge', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
      { id: 'details', label: 'Expense Details', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'amount', label: 'Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'paidBy', label: 'Disbursed Via', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-16', voucherNo: 'EXP-1092', category: 'Campus Maintenance', details: 'RO drinking water plant filter cartridge replacement', amount: 8500, paidBy: 'SBI Treasury A/c' },
      { date: '2026-04-17', voucherNo: 'EXP-1093', category: 'Langar Community Kitchen', details: 'Fresh cooking oil, spices, and groceries', amount: 24500, paidBy: 'Cash Counter' },
    ],
  },
  {
    id: 'purchase_vendor_statements',
    moduleId: 'purchase_expenses',
    moduleName: 'Purchase & Expenses',
    modulePunjabi: 'ਖਰੀਦ ਅਤੇ ਖਰਚੇ',
    title: 'Vendor Ledger Statement & Aging',
    punjabiTitle: 'ਸਪਲਾਇਰ ਸਟੇਟਮੈਂਟ ਅਤੇ ਬਕਾਇਆ',
    category: 'Payables',
    description: 'Statement of account for contracted suppliers verifying billed amounts, cheque settlements, and balance due.',
    fields: [
      { id: 'vendor', label: 'Vendor Name', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'openingDue', label: 'Opening Due (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right' },
      { id: 'totalBilled', label: 'Billed This Month (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'totalPaid', label: 'Paid This Month (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'closingBalance', label: 'Closing Balance Due (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { vendor: 'Guru Ram Das Medical Hall', openingDue: 35000, totalBilled: 18500, totalPaid: 35000, closingBalance: 18500 },
      { vendor: 'Khalsa Stationery Mart', openingDue: 0, totalBilled: 65000, totalPaid: 45000, closingBalance: 20000 },
    ],
  },
  {
    id: 'purchase_approvals',
    moduleId: 'purchase_expenses',
    moduleName: 'Purchase & Expenses',
    modulePunjabi: 'ਖਰੀਦ ਅਤੇ ਖਰਚੇ',
    title: 'Procurement Sanctions & Approvals Audit',
    punjabiTitle: 'ਖਰੀਦ ਪ੍ਰਵਾਨਗੀ ਆਡਿਟ',
    category: 'Approvals',
    description: 'Approval trails for tenders, purchase sanctions exceeding delegation limits, and committee minutes.',
    fields: [
      { id: 'sanctionNo', label: 'Sanction #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'date', label: 'Sanction Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'item', label: 'Sanctioned Item', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
      { id: 'amount', label: 'Approved Ceiling (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'authority', label: 'Sanctioning Body', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { sanctionNo: 'SAN-CAP-04', date: '2026-04-05', item: 'Solar Hybrid Inverter & Rooftop Panels', amount: 3500000, authority: 'SGPC Education Directorate' },
    ],
  },
  {
    id: 'purchase_payments',
    moduleId: 'purchase_expenses',
    moduleName: 'Purchase & Expenses',
    modulePunjabi: 'ਖਰੀਦ ਅਤੇ ਖਰਚੇ',
    title: 'Vendor Payment Disbursement History',
    punjabiTitle: 'ਸਪਲਾਇਰ ਭੁਗਤਾਨ ਇਤਿਹਾਸ',
    category: 'Disbursements',
    description: 'Audit log of electronic NEFT/RTGS and bank cheque payments issued to suppliers.',
    fields: [
      { id: 'paymentDate', label: 'Payment Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'voucherNo', label: 'Payment Vch #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'payee', label: 'Payee / Supplier', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'instrumentNo', label: 'UTR / Cheque #', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'left' },
      { id: 'amount', label: 'Amount Disbursed (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { paymentDate: '2026-04-18', voucherNo: 'PMT-4011', payee: 'Guru Ram Das Medical Hall', instrumentNo: 'NEFT-491294', amount: 35000 },
    ],
  },

  // --------------------------------------------------------------------------
  // 6. BANKING MODULE
  // --------------------------------------------------------------------------
  {
    id: 'banking_statements',
    moduleId: 'banking',
    moduleName: 'Banking',
    modulePunjabi: 'ਬੈਂਕਿੰਗ',
    title: 'Bank Statement Import & Ledger Audit',
    punjabiTitle: 'ਬੈਂਕ ਸਟੇਟਮੈਂਟ ਆਡਿਟ ਰਿਪੋਰਟ',
    category: 'Statements',
    description: 'Official verified bank ledger transactions imported via CSV/Excel or digital bank integration.',
    fields: [
      { id: 'txnDate', label: 'Value Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'description', label: 'Bank Narration', type: 'text', defaultVisible: true, defaultWidth: 34, defaultAlign: 'left' },
      { id: 'refNo', label: 'UTR / Ref #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'depositAmount', label: 'Deposit (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'withdrawalAmount', label: 'Withdrawal (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'balance', label: 'Available Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { txnDate: '2026-04-15', description: 'NEFT INFLOW - RAJINDER SINGH TUITION FEE', refNo: 'NEFT883921', depositAmount: 45000, withdrawalAmount: 0, balance: 1285000 },
      { txnDate: '2026-04-16', description: 'CHQ PAID - GENERATOR MAINTENANCE REPAIR', refNo: 'CHQ040912', depositAmount: 0, withdrawalAmount: 12500, balance: 1272500 },
    ],
  },
  {
    id: 'banking_reconciliation',
    moduleId: 'banking',
    moduleName: 'Banking',
    modulePunjabi: 'ਬੈਂਕਿੰਗ',
    title: 'Monthly Bank Reconciliation Audit Pack',
    punjabiTitle: 'ਮਾਸਿਕ ਬੈਂਕ ਮੇਲ-ਮਿਲਾਪ ਪੈਕ',
    category: 'Reconciliation',
    description: 'Detailed reconciliation pack matching bank transactions against institutional day book and cash entries.',
    fields: [
      { id: 'bankName', label: 'Bank Name & A/c #', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'statementDate', label: 'As On Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'ledgerBalance', label: 'Books Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right' },
      { id: 'bankBalance', label: 'Bank Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right' },
      { id: 'unmatchedItems', label: 'Unmatched Txns', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'status', label: 'Audit Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { bankName: 'SBI Institutional Treasury (30129)', statementDate: '2026-04-30', ledgerBalance: 1240000, bankBalance: 1320000, unmatchedItems: 2, status: 'Reconciled' },
    ],
  },
  {
    id: 'banking_deposits',
    moduleId: 'banking',
    moduleName: 'Banking',
    modulePunjabi: 'ਬੈਂਕਿੰਗ',
    title: 'Bank Deposits Register',
    punjabiTitle: 'ਬੈਂਕ ਜਮ੍ਹਾਂ ਰਜਿਸਟਰ',
    category: 'Transactions',
    description: 'Record of all cash and cheque sums deposited into school treasury bank accounts.',
    fields: [
      { id: 'date', label: 'Deposit Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'depositSlipNo', label: 'Deposit Slip #', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'bankAccount', label: 'Target Bank', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'source', label: 'Funds Source', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'amount', label: 'Amount Deposited (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-18', depositSlipNo: 'DEP-SBI-991', bankAccount: 'SBI A/c 30129', source: 'Golak Cash Offerings', amount: 40000 },
    ],
  },
  {
    id: 'banking_withdrawals',
    moduleId: 'banking',
    moduleName: 'Banking',
    modulePunjabi: 'ਬੈਂਕਿੰਗ',
    title: 'Bank Withdrawals Register',
    punjabiTitle: 'ਬੈਂਕ ਨਿਕਾਸੀ ਰਜਿਸਟਰ',
    category: 'Transactions',
    description: 'Cheques and withdrawal slips authorized for institutional operational counter cash.',
    fields: [
      { id: 'date', label: 'Withdrawal Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'chequeNo', label: 'Cheque #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'bankAccount', label: 'Disbursing Bank', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'purpose', label: 'Purpose', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
      { id: 'amount', label: 'Amount Withdrawn (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-20', chequeNo: 'CHQ-40915', bankAccount: 'SBI A/c 30129', purpose: 'Replenish School Counter Cash', amount: 25000 },
    ],
  },
  {
    id: 'banking_transfers',
    moduleId: 'banking',
    moduleName: 'Banking',
    modulePunjabi: 'ਬੈਂਕਿੰਗ',
    title: 'Inter-Bank & Contra Transfers',
    punjabiTitle: 'ਅੰਤਰ-ਬੈਂਕ ਤਬਾਦਲਾ ਰਿਪੋਰਟ',
    category: 'Transactions',
    description: 'Fund transfers between operational accounts, endowment fixed deposits, and central accounts.',
    fields: [
      { id: 'date', label: 'Transfer Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'fromAccount', label: 'From Bank Account', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'toAccount', label: 'To Bank Account', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'reference', label: 'Transfer UTR / Ref', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'left' },
      { id: 'amount', label: 'Amount Transferred (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-22', fromAccount: 'SBI Treasury A/c', toAccount: 'PSB Term Deposit Fund', reference: 'TRF-991204', amount: 500000 },
    ],
  },
  {
    id: 'banking_book',
    moduleId: 'banking',
    moduleName: 'Banking',
    modulePunjabi: 'ਬੈਂਕਿੰਗ',
    title: 'Bank Book Register',
    punjabiTitle: 'ਬੈਂਕ ਬੁੱਕ ਰਜਿਸਟਰ',
    category: 'Statements',
    description: 'Account-specific chronological bank book showing all incoming deposits, payments, and balances.',
    fields: [
      { id: 'date', label: 'Date', type: 'date', defaultVisible: true, defaultWidth: 12, defaultAlign: 'left' },
      { id: 'voucherNo', label: 'Voucher #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'particulars', label: 'Particulars', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'receiptAmount', label: 'Receipts / Deposits (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'paymentAmount', label: 'Payments / Cheques (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'bankBalance', label: 'Bank Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { date: '2026-04-01', voucherNo: 'OB', particulars: 'Opening balance', receiptAmount: 1200000, paymentAmount: 0, bankBalance: 1200000 },
      { date: '2026-04-15', voucherNo: 'RCP-001', particulars: 'Student fees NEFT-883921', receiptAmount: 45000, paymentAmount: 0, bankBalance: 1245000 },
      { date: '2026-04-16', voucherNo: 'PMT-002', particulars: 'Generator service CHQ-40912', receiptAmount: 0, paymentAmount: 12500, bankBalance: 1232500 },
    ],
  },

  // --------------------------------------------------------------------------
  // 7. STUDENTS & ADMISSIONS MODULE
  // --------------------------------------------------------------------------
  {
    id: 'students_register',
    moduleId: 'students_admissions',
    moduleName: 'Students & Admissions',
    modulePunjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    title: 'General Student Register (General Master)',
    punjabiTitle: 'ਜਨਰਲ ਵਿਦਿਆਰਥੀ ਰਜਿਸਟਰ',
    category: 'Directory',
    description: 'Complete student directory with admission numbers, parent details, date of birth, and enrollment status.',
    fields: [
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'fatherName', label: "Father's Name", type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'motherName', label: "Mother's Name", type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'className', label: 'Class & Sec', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'dob', label: 'Date of Birth', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'phone', label: 'Emergency Contact', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'status', label: 'Enrollment Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { admissionNo: 'ADM-4011', studentName: 'Simranjeet Kaur', fatherName: 'Sardar Baldev Singh', motherName: 'Karamjit Kaur', className: '10-A', dob: '2010-06-15', phone: '9876543210', status: 'Active' },
      { admissionNo: 'ADM-4012', studentName: 'Harpreet Singh', fatherName: 'Sardar Jaswant Singh', motherName: 'Gurmeet Kaur', className: '8-B', dob: '2012-09-22', phone: '9812345678', status: 'Active' },
    ],
  },
  {
    id: 'students_class_lists',
    moduleId: 'students_admissions',
    moduleName: 'Students & Admissions',
    modulePunjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    title: 'Class Roll & Section Lists',
    punjabiTitle: 'ਜਮਾਤ ਰੋਲ ਨੰਬਰ ਸੂਚੀ',
    category: 'Class Lists',
    description: 'Classwise roll sheets for classroom teachers, exam seating plans, and morning assembly attendance.',
    fields: [
      { id: 'rollNo', label: 'Roll #', type: 'number', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'name', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'gender', label: 'Gender', type: 'text', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'category', label: 'Category', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { rollNo: 1, admissionNo: 'ADM-4011', name: 'Simranjeet Kaur', gender: 'Female', category: 'General' },
      { rollNo: 2, admissionNo: 'ADM-4014', name: 'Harman Singh', gender: 'Male', category: 'General' },
    ],
  },
  {
    id: 'students_admissions',
    moduleId: 'students_admissions',
    moduleName: 'Students & Admissions',
    modulePunjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    title: 'Annual Admissions Register',
    punjabiTitle: 'ਦਾਖਲਾ ਰਜਿਸਟਰ',
    category: 'Admissions',
    description: 'Official admission register verifying student admission dates, previous schools, and registration documents.',
    fields: [
      { id: 'regNo', label: 'Reg #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'admissionDate', label: 'Adm Date', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'classAdmitted', label: 'Admitted Class', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'previousSchool', label: 'Previous School', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { regNo: 'REG-2026-09', admissionDate: '2026-04-02', studentName: 'Gurpreet Singh', classAdmitted: 'Kindergarten', previousSchool: 'Direct Admission' },
    ],
  },
  {
    id: 'students_profiles',
    moduleId: 'students_admissions',
    moduleName: 'Students & Admissions',
    modulePunjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    title: 'Comprehensive Student Profiles Export',
    punjabiTitle: 'ਵਿਦਿਆਰਥੀ ਪ੍ਰੋਫਾਈਲ ਐਕਸਪੋਰਟ',
    category: 'Directory',
    description: 'Detailed demographic profiles including Aadhaar numbers, residential addresses, and bus routes.',
    fields: [
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'aadhaarNo', label: 'Aadhaar ID', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'address', label: 'Residential Address', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'busRoute', label: 'Bus Route / Stop', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { admissionNo: 'ADM-4011', studentName: 'Simranjeet Kaur', aadhaarNo: 'XXXX-XXXX-4921', address: 'Ward 4, Near Gurdwara Sahib, Nabha', busRoute: 'Route 3 (Channo Gate)' },
    ],
  },
  {
    id: 'students_fee_balances',
    moduleId: 'students_admissions',
    moduleName: 'Students & Admissions',
    modulePunjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    title: 'Student Fee Balances Summary',
    punjabiTitle: 'ਵਿਦਿਆਰਥੀ ਫੀਸ ਬਕਾਇਆ ਸੰਖੇਪ',
    category: 'Balances',
    description: 'Summary statement showing total fees billed, fee concessions, amounts paid, and net balance by student.',
    fields: [
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'className', label: 'Class', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'totalBilled', label: 'Total Billed (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'totalPaid', label: 'Total Paid (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'balance', label: 'Net Balance (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { admissionNo: 'ADM-4011', studentName: 'Simranjeet Kaur', className: '10-A', totalBilled: 35000, totalPaid: 35000, balance: 0 },
      { admissionNo: 'ADM-4012', studentName: 'Harpreet Singh', className: '8-B', totalBilled: 28000, totalPaid: 18000, balance: 10000 },
    ],
  },
  {
    id: 'students_enrollment',
    moduleId: 'students_admissions',
    moduleName: 'Students & Admissions',
    modulePunjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    title: 'Institutional Enrollment & Strength Analytics',
    punjabiTitle: 'ਸਕੂਲ ਵਿਦਿਆਰਥੀ ਸੰਖਿਆ (Strength)',
    category: 'Analytics',
    description: 'Statutory strength report analyzing boys vs girls ratio, new admissions, and retention across all classes.',
    fields: [
      { id: 'grade', label: 'Grade / Class', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'left' },
      { id: 'sections', label: 'Sections', type: 'number', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'boysCount', label: 'Boys', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center', isSummarizable: true },
      { id: 'girlsCount', label: 'Girls', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center', isSummarizable: true },
      { id: 'totalStrength', label: 'Total Strength', type: 'number', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { grade: 'Primary Wing (I - V)', sections: 10, boysCount: 165, girlsCount: 155, totalStrength: 320 },
      { grade: 'Middle Wing (VI - VIII)', sections: 6, boysCount: 110, girlsCount: 105, totalStrength: 215 },
      { grade: 'Senior Wing (IX - XII)', sections: 8, boysCount: 145, girlsCount: 140, totalStrength: 285 },
    ],
  },

  // --------------------------------------------------------------------------
  // 8. STAFF & HR MODULE
  // --------------------------------------------------------------------------
  {
    id: 'staff_register',
    moduleId: 'staff_hr',
    moduleName: 'Staff & HR',
    modulePunjabi: 'ਸਟਾਫ਼ ਅਤੇ ਐਚ.ਆਰ',
    title: 'Staff & Employee Master Register',
    punjabiTitle: 'ਸਟਾਫ਼ ਅਤੇ ਕਰਮਚਾਰੀ ਮਾਸਟਰ ਰਜਿਸਟਰ',
    category: 'Directory',
    description: 'Institutional staff directory covering designations, joining dates, qualifications, and employment contracts.',
    fields: [
      { id: 'empCode', label: 'Emp #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'name', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'designation', label: 'Designation', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
      { id: 'department', label: 'Department', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'left' },
      { id: 'joiningDate', label: 'Date of Joining', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'qualification', label: 'Qualification', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
      { id: 'phone', label: 'Phone', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'status', label: 'Employment Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { empCode: 'EMP-101', name: 'Sardar Manjit Singh', designation: 'Principal', department: 'Administration', joiningDate: '2018-05-01', qualification: 'M.Sc, M.Ed', phone: '9876543210', status: 'Active' },
      { empCode: 'EMP-102', name: 'Jaspreet Kaur', designation: 'PGT Mathematics', department: 'Mathematics Wing', joiningDate: '2020-07-15', qualification: 'M.Sc Math, B.Ed', phone: '9812345678', status: 'Active' },
    ],
  },
  {
    id: 'staff_attendance',
    moduleId: 'staff_hr',
    moduleName: 'Staff & HR',
    modulePunjabi: 'ਸਟਾਫ਼ ਅਤੇ ਐਚ.ਆਰ',
    title: 'Staff Monthly Attendance & Biometric Log',
    punjabiTitle: 'ਸਟਾਫ਼ ਮਾਸਿਕ ਹਾਜ਼ਰੀ ਰਿਪੋਰਟ',
    category: 'Attendance',
    description: 'Biometric punch logs, total days present, casual leaves taken, half-days, and late punch audits.',
    fields: [
      { id: 'empCode', label: 'Emp #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'name', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'daysPresent', label: 'Present', type: 'number', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center', isSummarizable: true },
      { id: 'leavesTaken', label: 'Leaves', type: 'number', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center', isSummarizable: true },
      { id: 'latePunches', label: 'Late Punch', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'payableDays', label: 'Payable Days', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { empCode: 'EMP-101', name: 'Sardar Manjit Singh', daysPresent: 26, leavesTaken: 0, latePunches: 0, payableDays: 30 },
      { empCode: 'EMP-102', name: 'Jaspreet Kaur', daysPresent: 25, leavesTaken: 1, latePunches: 1, payableDays: 30 },
    ],
  },
  {
    id: 'leave_data',
    moduleId: 'staff_hr',
    moduleName: 'Staff & HR',
    modulePunjabi: 'à¨¸à¨Ÿà¨¾à¨«à¨¼ à¨…à¨¤à©‡ à¨à¨š.à¨†à¨°',
    title: 'Staff Casual and Other Leave Summary',
    category: 'Leaves',
    description: 'Leave days recorded through payroll, including casual leave, leave without pay, and medical leave.',
    fields: [
      { id: 'employeeId', label: 'Employee ID', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'name', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'designation', label: 'Designation', type: 'text', defaultVisible: true, defaultWidth: 20, defaultAlign: 'left' },
      { id: 'totalCL', label: 'Casual Leave', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center', isSummarizable: true },
      { id: 'totalLWP', label: 'Leave Without Pay', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center', isSummarizable: true },
      { id: 'totalML', label: 'Medical Leave', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center', isSummarizable: true },
      { id: 'totalLeaves', label: 'Total Leave Days', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center', isSummarizable: true },
    ],
    supportedFormats: ['pdf'],
    sampleData: [
      { employeeId: 'EMP-101', name: 'Sardar Manjit Singh', designation: 'Principal', totalCL: 2, totalLWP: 0, totalML: 1, totalLeaves: 3 },
      { employeeId: 'EMP-102', name: 'Jaspreet Kaur', designation: 'Teacher', totalCL: 1, totalLWP: 1, totalML: 0, totalLeaves: 2 },
    ],
  },
  {
    id: 'staff_leaves',
    moduleId: 'staff_hr',
    moduleName: 'Staff & HR',
    modulePunjabi: 'ਸਟਾਫ਼ ਅਤੇ ਐਚ.ਆਰ',
    title: 'Staff Leave Ledger & Balance Statement',
    punjabiTitle: 'ਸਟਾਫ਼ ਛੁੱਟੀ ਲੇਖਾ ਅਤੇ ਬਕਾਇਆ',
    category: 'Leaves',
    description: 'Casual leave, medical leave, duty leave, and maternity leave balances per SGPC service bylaws.',
    fields: [
      { id: 'empCode', label: 'Emp #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'name', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'clBalance', label: 'CL Balance', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'mlBalance', label: 'Medical Balance', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'dutyLeaves', label: 'Duty Leaves', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { empCode: 'EMP-101', name: 'Sardar Manjit Singh', clBalance: 12, mlBalance: 20, dutyLeaves: 3 },
      { empCode: 'EMP-102', name: 'Jaspreet Kaur', clBalance: 9, mlBalance: 18, dutyLeaves: 1 },
    ],
  },
  {
    id: 'staff_directory',
    moduleId: 'staff_hr',
    moduleName: 'Staff & HR',
    modulePunjabi: 'ਸਟਾਫ਼ ਅਤੇ ਐਚ.ਆਰ',
    title: 'Official Staff Directory & Contact Guide',
    punjabiTitle: 'ਸਟਾਫ਼ ਡਾਇਰੈਕਟਰੀ ਅਤੇ ਸੰਪਰਕ',
    category: 'Directory',
    description: 'Institutional contact directory for campus communication, parent coordination, and emergency response.',
    fields: [
      { id: 'name', label: 'Staff Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'designation', label: 'Role / Designation', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'department', label: 'Department', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'left' },
      { id: 'phone', label: 'Contact Phone', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'email', label: 'Official Email', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { name: 'Sardar Manjit Singh', designation: 'Principal', department: 'Administration', phone: '9876543210', email: 'principal@school.sgpc.org' },
    ],
  },
  {
    id: 'staff_financial',
    moduleId: 'staff_hr',
    moduleName: 'Staff & HR',
    modulePunjabi: 'ਸਟਾਫ਼ ਅਤੇ ਐਚ.ਆਰ',
    title: 'Employee Financial Statements (Form 16 Summary)',
    punjabiTitle: 'ਕਰਮਚਾਰੀ ਵਿੱਤੀ ਸਟੇਟਮੈਂਟ (ਫਾਰਮ 16)',
    category: 'Financials',
    description: 'Year-to-date gross salary, EPF deductions, income tax deducted at source, and statutory allowances.',
    fields: [
      { id: 'empCode', label: 'Emp #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'name', label: 'Employee Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'pan', label: 'PAN Card #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'ytdGross', label: 'YTD Gross Salary (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'ytdPf', label: 'YTD EPF (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
      { id: 'ytdTds', label: 'YTD TDS (₹)', type: 'currency', defaultVisible: true, defaultWidth: 16, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { empCode: 'EMP-101', name: 'Sardar Manjit Singh', pan: 'ABCDE1234F', ytdGross: 1170000, ytdPf: 93600, ytdTds: 60000 },
    ],
  },

  // --------------------------------------------------------------------------
  // 9. ACADEMIC MANAGEMENT MODULE
  // --------------------------------------------------------------------------
  {
    id: 'academics_attendance',
    moduleId: 'academic_management',
    moduleName: 'Academic Management',
    modulePunjabi: 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ',
    title: 'Student Term Attendance Statement',
    punjabiTitle: 'ਵਿਦਿਆਰਥੀ ਹਾਜ਼ਰੀ ਸਟੇਟਮੈਂਟ',
    category: 'Attendance',
    description: 'Student attendance percentages, total working days, leave counts, and CBSE board eligibility tracking.',
    fields: [
      { id: 'rollNo', label: 'Roll #', type: 'number', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'className', label: 'Class', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'workingDays', label: 'Working Days', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'presentDays', label: 'Days Present', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'attendancePercent', label: 'Attendance %', type: 'percentage', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'eligibility', label: 'CBSE Exam Eligibility', type: 'badge', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { rollNo: 1, admissionNo: 'ADM-4011', studentName: 'Simranjeet Kaur', className: '10-A', workingDays: 120, presentDays: 115, attendancePercent: '95.8%', eligibility: 'Eligible' },
      { rollNo: 2, admissionNo: 'ADM-4014', studentName: 'Harman Singh', className: '10-A', workingDays: 120, presentDays: 85, attendancePercent: '70.8%', eligibility: 'Shortage Warning' },
    ],
  },
  {
    id: 'academics_examinations',
    moduleId: 'academic_management',
    moduleName: 'Academic Management',
    modulePunjabi: 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ',
    title: 'Examination Schedule & Date Sheet',
    punjabiTitle: 'ਪ੍ਰੀਖਿਆ ਸ਼ਡਿਊਲ ਅਤੇ ਡੇਟਸ਼ੀਟ',
    category: 'Exams',
    description: 'Periodic assessment, Mid-Term, and Annual Examination schedules with seating details and timings.',
    fields: [
      { id: 'examDate', label: 'Exam Date', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'time', label: 'Timings', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'subject', label: 'Subject / Paper', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'classCovered', label: 'Target Classes', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
      { id: 'maxMarks', label: 'Max Marks', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { examDate: '2026-09-15', time: '09:00 AM - 12:00 PM', subject: 'Mathematics (Paper 1)', classCovered: 'Class 10 & 12', maxMarks: 80 },
      { examDate: '2026-09-17', time: '09:00 AM - 12:00 PM', subject: 'Punjabi Literature & Grammar', classCovered: 'Class 6 to 12', maxMarks: 80 },
    ],
  },
  {
    id: 'academics_marksheets',
    moduleId: 'academic_management',
    moduleName: 'Academic Management',
    modulePunjabi: 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ',
    title: 'Class Marksheet & Scorecard Register',
    punjabiTitle: 'ਜਮਾਤ ਮਾਰਕਸ਼ੀਟ ਰਜਿਸਟਰ',
    category: 'Assessment',
    description: 'Consolidated marksheet covering theory, practicals, internal assessment, total scores, and grades.',
    fields: [
      { id: 'rollNo', label: 'Roll #', type: 'number', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'punjabiMarks', label: 'Punjabi (80)', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'englishMarks', label: 'English (80)', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'mathMarks', label: 'Maths (80)', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'scienceMarks', label: 'Science (80)', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'totalScore', label: 'Total (/320)', type: 'number', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center', isSummarizable: true },
      { id: 'percentage', label: 'Percentage', type: 'percentage', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'grade', label: 'Grade', type: 'badge', defaultVisible: true, defaultWidth: 10, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { rollNo: 1, studentName: 'Simranjeet Kaur', punjabiMarks: 76, englishMarks: 72, mathMarks: 78, scienceMarks: 75, totalScore: 301, percentage: '94.1%', grade: 'A1' },
      { rollNo: 2, studentName: 'Harman Singh', punjabiMarks: 65, englishMarks: 60, mathMarks: 58, scienceMarks: 62, totalScore: 245, percentage: '76.6%', grade: 'B1' },
    ],
  },
  {
    id: 'academics_report_cards',
    moduleId: 'academic_management',
    moduleName: 'Academic Management',
    modulePunjabi: 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ',
    title: 'Progress Report Card Summary',
    punjabiTitle: 'ਪ੍ਰਗਤੀ ਰਿਪੋਰਟ ਕਾਰਡ ਸੰਖੇਪ',
    category: 'Assessment',
    description: 'Term performance summary with teacher remarks, co-scholastic activities, and class rank.',
    fields: [
      { id: 'admissionNo', label: 'Adm #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'studentName', label: 'Student Name', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'classSec', label: 'Class', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'termPercentage', label: 'Term Score', type: 'percentage', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'rank', label: 'Class Rank', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'teacherRemarks', label: "Class Teacher's Remarks", type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { admissionNo: 'ADM-4011', studentName: 'Simranjeet Kaur', classSec: '10-A', termPercentage: '94.1%', rank: '1st in Class', teacherRemarks: 'Outstanding academic discipline and Gurmat leadership' },
    ],
  },
  {
    id: 'academics_timetables',
    moduleId: 'academic_management',
    moduleName: 'Academic Management',
    modulePunjabi: 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ',
    title: 'Master School Timetable & Teacher Allocations',
    punjabiTitle: 'ਮਾਸਟਰ ਸਕੂਲ ਟਾਈਮਟੇਬਲ',
    category: 'Scheduling',
    description: 'Weekly period schedule, subject allocations, free teacher periods, and laboratory sessions.',
    fields: [
      { id: 'period', label: 'Period #', type: 'text', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center' },
      { id: 'timeSlot', label: 'Time Slot', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'subject', label: 'Subject', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'assignedTeacher', label: 'Assigned Faculty', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'roomNo', label: 'Room / Lab', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { period: 'Period 1', timeSlot: '08:30 - 09:15', subject: 'Gurbani & Sikh History', assignedTeacher: 'Giani Balwant Singh', roomNo: 'Gurmat Hall' },
      { period: 'Period 2', timeSlot: '09:15 - 10:00', subject: 'Mathematics', assignedTeacher: 'Jaspreet Kaur', roomNo: 'Room 204' },
    ],
  },
  {
    id: 'academics_performance',
    moduleId: 'academic_management',
    moduleName: 'Academic Management',
    modulePunjabi: 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ',
    title: 'Academic Performance & Subject Analysis',
    punjabiTitle: 'ਅਕਾਦਮਿਕ ਪ੍ਰਦਰਸ਼ਨ ਵਿਸ਼ਲੇਸ਼ਣ',
    category: 'Analytics',
    description: 'Subject-wise average percentages, distinction rates, and failure risk intervention metrics.',
    fields: [
      { id: 'subject', label: 'Subject Name', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'appeared', label: 'Appeared', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center', isSummarizable: true },
      { id: 'passed', label: 'Passed', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center', isSummarizable: true },
      { id: 'passPercentage', label: 'Pass %', type: 'percentage', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'distinctions', label: 'Distinctions (75%+)', type: 'number', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { subject: 'Punjabi Language & Sahit', appeared: 140, passed: 140, passPercentage: '100.0%', distinctions: 112 },
      { subject: 'Mathematics & Algebra', appeared: 140, passed: 134, passPercentage: '95.7%', distinctions: 68 },
    ],
  },

  // --------------------------------------------------------------------------
  // 10. ADMINISTRATION & AUDIT MODULE
  // --------------------------------------------------------------------------
  {
    id: 'admin_approval_history',
    moduleId: 'admin_audit',
    moduleName: 'Administration & Audit',
    modulePunjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਆਡਿਟ',
    title: 'Administrative Sanctions & Approval History',
    punjabiTitle: 'ਪ੍ਰਸ਼ਾਸਕੀ ਪ੍ਰਵਾਨਗੀ ਇਤਿਹਾਸ',
    category: 'Approvals',
    description: 'Complete audit log of financial and policy decisions approved by Principal, Committee, and Directorate.',
    fields: [
      { id: 'sanctionId', label: 'Sanction ID', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
      { id: 'date', label: 'Approval Date', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'left' },
      { id: 'subjectMatter', label: 'Subject / Proposal', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'sanctionedAmount', label: 'Sanction Amount (₹)', type: 'currency', defaultVisible: true, defaultWidth: 20, defaultAlign: 'right', isSummarizable: true },
      { id: 'approver', label: 'Approving Authority', type: 'text', defaultVisible: true, defaultWidth: 24, defaultAlign: 'left' },
      { id: 'status', label: 'Audit Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { sanctionId: 'SAN-2026-102', date: '2026-04-08', subjectMatter: 'Annual sports meet ground refurbishment and equipment', sanctionedAmount: 180000, approver: 'Secretary Education, SGPC', status: 'Sanctioned' },
    ],
  },
  {
    id: 'admin_audit_logs',
    moduleId: 'admin_audit',
    moduleName: 'Administration & Audit',
    modulePunjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਆਡਿਟ',
    title: 'System Security & Forensic Audit Logs',
    punjabiTitle: 'ਸਿਸਟਮ ਸੁਰੱਖਿਆ ਅਤੇ ਆਡਿਟ ਲੌਗ',
    category: 'Security',
    description: 'Immutable record of user logins, voucher edits, payroll submissions, and system security events.',
    fields: [
      { id: 'timestamp', label: 'Timestamp', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'left' },
      { id: 'user', label: 'User / Identity', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'role', label: 'Role', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'action', label: 'Action Performed', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'resource', label: 'Target Resource / Record', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
      { id: 'ipAddress', label: 'IP Address', type: 'text', defaultVisible: true, defaultWidth: 16, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { timestamp: '2026-04-20 11:42:15', user: 'principal.nabha@sgpc.org', role: 'Principal', action: 'Approved Payroll Batch', resource: 'PAY-APR-2026', ipAddress: '103.21.14.90' },
      { timestamp: '2026-04-20 14:10:02', user: 'auditor.central@sgpc.org', role: 'Auditor', action: 'Verified Trial Balance', resource: 'TB-FY26-Q1', ipAddress: '103.21.14.92' },
    ],
  },
  {
    id: 'admin_branch_summaries',
    moduleId: 'admin_audit',
    moduleName: 'Administration & Audit',
    modulePunjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਆਡਿਟ',
    title: 'Multi-Branch Institutional Performance Summary',
    punjabiTitle: 'ਬ੍ਰਾਂਚਵਾਰ ਸੰਸਥਾਗਤ ਪ੍ਰਦਰਸ਼ਨ ਸੰਖੇਪ',
    category: 'Governance',
    description: 'Central comparative summary comparing student strengths, fee collection rates, and operating surpluses.',
    fields: [
      { id: 'branchName', label: 'School / Institution', type: 'text', defaultVisible: true, defaultWidth: 28, defaultAlign: 'left' },
      { id: 'studentStrength', label: 'Students', type: 'number', defaultVisible: true, defaultWidth: 12, defaultAlign: 'center', isSummarizable: true },
      { id: 'feeCollectionRate', label: 'Fee Recovery', type: 'percentage', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'totalInflow', label: 'Total Inflow (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'totalOutflow', label: 'Total Outflow (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
      { id: 'operatingSurplus', label: 'Net Surplus (₹)', type: 'currency', defaultVisible: true, defaultWidth: 18, defaultAlign: 'right', isSummarizable: true },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { branchName: 'Baba Ajapal Singh Public School, Nabha', studentStrength: 820, feeCollectionRate: '95.4%', totalInflow: 28400000, totalOutflow: 25100000, operatingSurplus: 3300000 },
      { branchName: 'Sri Guru Ram Das Academy, Amritsar', studentStrength: 1140, feeCollectionRate: '96.8%', totalInflow: 41200000, totalOutflow: 36800000, operatingSurplus: 4400000 },
    ],
  },
  {
    id: 'admin_user_activity',
    moduleId: 'admin_audit',
    moduleName: 'Administration & Audit',
    modulePunjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਆਡਿਟ',
    title: 'Staff Portal User Activity & Login Register',
    punjabiTitle: 'ਯੂਜ਼ਰ ਲੌਗਇਨ ਅਤੇ ਗਤੀਵਿਧੀ ਰਜਿਸਟਰ',
    category: 'Security',
    description: 'User login sessions, 2FA verifications, failed login attempts, and operational timestamps.',
    fields: [
      { id: 'userName', label: 'Staff User', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'email', label: 'Login ID / Email', type: 'text', defaultVisible: true, defaultWidth: 26, defaultAlign: 'left' },
      { id: 'branch', label: 'Branch Unit', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'lastLogin', label: 'Last Login', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
      { id: 'twoFactorStatus', label: '2FA Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { userName: 'Tejinder Kaur (Principal)', email: 'babaajapalsingh@gmail.com', branch: 'Nabha Campus', lastLogin: '2026-04-28 09:12 AM', twoFactorStatus: '2FA Verified' },
    ],
  },
  {
    id: 'admin_compliance',
    moduleId: 'admin_audit',
    moduleName: 'Administration & Audit',
    modulePunjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਆਡਿਟ',
    title: 'Statutory Compliance & Audit Verification Pack',
    punjabiTitle: 'ਕਾਨੂੰਨੀ ਪਾਲਣਾ ਅਤੇ ਆਡਿਟ ਤਸਦੀਕ',
    category: 'Compliance',
    description: 'Comprehensive compliance checklist covering CBSE affiliation, EPF returns, TDS deposits, and SGPC audit certifications.',
    fields: [
      { id: 'complianceItem', label: 'Statutory Requirement', type: 'text', defaultVisible: true, defaultWidth: 32, defaultAlign: 'left' },
      { id: 'regulatoryBody', label: 'Regulatory Authority', type: 'text', defaultVisible: true, defaultWidth: 22, defaultAlign: 'left' },
      { id: 'period', label: 'Compliance Period', type: 'text', defaultVisible: true, defaultWidth: 18, defaultAlign: 'center' },
      { id: 'dueDate', label: 'Due Date', type: 'date', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
      { id: 'status', label: 'Filing Status', type: 'badge', defaultVisible: true, defaultWidth: 14, defaultAlign: 'center' },
    ],
    supportedFormats: ['excel', 'pdf'],
    sampleData: [
      { complianceItem: 'EPF ECR Monthly Return & Challan Deposit', regulatoryBody: 'EPFO Government of India', period: 'March 2026', dueDate: '2026-04-15', status: 'Complied' },
      { complianceItem: 'Quarterly TDS Return (Form 24Q)', regulatoryBody: 'Income Tax Department', period: 'Q4 FY 2025-26', dueDate: '2026-05-31', status: 'In Progress' },
      { complianceItem: 'CBSE Annual Institutional Disclosure', regulatoryBody: 'CBSE New Delhi', period: 'Session 2026-27', dueDate: '2026-06-30', status: 'Complied' },
    ],
  },
];

// Additional editable report layouts. These definitions do not create or alter
// accounting data, salary calculations, or operational report exporters.
const EXTENDED_REPORTS: ReportDefinition[] = [
  {
    "id": "accounting_tally_group_summary",
    "moduleId": "accounting",
    "moduleName": "Accounting",
    "modulePunjabi": "ਲੇਖਾ-ਜੋਖਾ",
    "title": "Tally Group Summary",
    "category": "Financial Statements",
    "description": "Ledger group, opening, debit, credit and closing balance totals",
    "fields": [
      {
        "id": "group",
        "label": "Ledger Group",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "openingDr",
        "label": "Opening Dr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "openingCr",
        "label": "Opening Cr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "debit",
        "label": "Debit",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "credit",
        "label": "Credit",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "closingDr",
        "label": "Closing Dr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "closingCr",
        "label": "Closing Cr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "accounting_tally_ledger_balances",
    "moduleId": "accounting",
    "moduleName": "Accounting",
    "modulePunjabi": "ਲੇਖਾ-ਜੋਖਾ",
    "title": "Tally Ledger Balances",
    "category": "Financial Statements",
    "description": "Account-wise Tally-style opening and closing balances",
    "fields": [
      {
        "id": "code",
        "label": "Code",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "ledger",
        "label": "Ledger Name",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "group",
        "label": "Group",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "openingDr",
        "label": "Opening Dr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "openingCr",
        "label": "Opening Cr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "periodDr",
        "label": "Period Dr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "periodCr",
        "label": "Period Cr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "closingDr",
        "label": "Closing Dr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "closingCr",
        "label": "Closing Cr",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "accounting_tally_profit_loss",
    "moduleId": "accounting",
    "moduleName": "Accounting",
    "modulePunjabi": "ਲੇਖਾ-ਜੋਖਾ",
    "title": "Tally Profit and Loss",
    "category": "Financial Statements",
    "description": "Income and expenditure with period surplus or deficit",
    "fields": [
      {
        "id": "group",
        "label": "Group",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "ledger",
        "label": "Ledger",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "income",
        "label": "Income",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "expense",
        "label": "Expense",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "net",
        "label": "Surplus / Deficit",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "accounting_tally_voucher_register",
    "moduleId": "accounting",
    "moduleName": "Accounting",
    "modulePunjabi": "ਲੇਖਾ-ਜੋਖਾ",
    "title": "Tally Voucher Register",
    "category": "Core Ledger",
    "description": "Imported Tally voucher register with audit identity",
    "fields": [
      {
        "id": "date",
        "label": "Date",
        "type": "date",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "voucherNumber",
        "label": "Voucher Number",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "voucherType",
        "label": "Voucher Type",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "ledger",
        "label": "Ledger",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "narration",
        "label": "Narration",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "debit",
        "label": "Debit",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "credit",
        "label": "Credit",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "status",
        "label": "Reconciliation Status",
        "type": "badge",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "accounting_tally_opening_reconciliation",
    "moduleId": "accounting",
    "moduleName": "Accounting",
    "modulePunjabi": "ਲੇਖਾ-ਜੋਖਾ",
    "title": "Tally Opening Balance Reconciliation",
    "category": "Audit Report",
    "description": "Opening balance differences between source Tally and mapped ERP accounts",
    "fields": [
      {
        "id": "ledger",
        "label": "Tally Ledger",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "erpAccount",
        "label": "ERP Account",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "tallyOpening",
        "label": "Tally Opening",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "erpOpening",
        "label": "ERP Opening",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "variance",
        "label": "Difference",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "status",
        "label": "Status",
        "type": "badge",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "accounting_tally_closing_reconciliation",
    "moduleId": "accounting",
    "moduleName": "Accounting",
    "modulePunjabi": "ਲੇਖਾ-ਜੋਖਾ",
    "title": "Tally Closing Balance Reconciliation",
    "category": "Audit Report",
    "description": "Closing balance differences between source Tally and ERP statements",
    "fields": [
      {
        "id": "ledger",
        "label": "Tally Ledger",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "erpAccount",
        "label": "ERP Account",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "tallyClosing",
        "label": "Tally Closing",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "erpClosing",
        "label": "ERP Closing",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "variance",
        "label": "Difference",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "status",
        "label": "Status",
        "type": "badge",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "accounting_tally_mapping_exceptions",
    "moduleId": "accounting",
    "moduleName": "Accounting",
    "modulePunjabi": "ਲੇਖਾ-ਜੋਖਾ",
    "title": "Tally Mapping Exceptions",
    "category": "Audit Report",
    "description": "Unmapped, conflicting and pending-review account identities",
    "fields": [
      {
        "id": "ledger",
        "label": "Tally Ledger",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "group",
        "label": "Tally Group",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "erpAccount",
        "label": "Proposed ERP Account",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "confidence",
        "label": "Match Confidence",
        "type": "percentage",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "status",
        "label": "Approval Status",
        "type": "badge",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "reason",
        "label": "Exception Reason",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "salary_existing_bill_layout",
    "moduleId": "salary_payroll",
    "moduleName": "Salary & Payroll",
    "modulePunjabi": "ਤਨਖਾਹ",
    "title": "Salary Bill — Existing Approved Format",
    "category": "Salary & Payroll",
    "description": "Customize the presentation of the existing salary bill without changing salary calculations or approvals",
    "fields": [
      {
        "id": "employeeId",
        "label": "Employee ID",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "employeeName",
        "label": "Employee Name",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "basic",
        "label": "Basic Pay",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "allowances",
        "label": "Allowances",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "deductions",
        "label": "Deductions",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "netSalary",
        "label": "Net Salary",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "status",
        "label": "Approval Status",
        "type": "badge",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  },
  {
    "id": "salary_existing_advance_summary",
    "moduleId": "salary_payroll",
    "moduleName": "Salary & Payroll",
    "modulePunjabi": "ਤਨਖਾਹ",
    "title": "Advance Summary — Existing Approved Format",
    "category": "Salary & Payroll",
    "description": "Customize the existing advance summary layout without changing beneficiary balances or approvals",
    "fields": [
      {
        "id": "beneficiary",
        "label": "Beneficiary",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "advanceType",
        "label": "Advance / Loan Type",
        "type": "text",
        "defaultVisible": true,
        "defaultWidth": 22,
        "defaultAlign": "left",
        "isSummarizable": false
      },
      {
        "id": "opening",
        "label": "Opening",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "issued",
        "label": "Issued",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "recovered",
        "label": "Recovered",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "closing",
        "label": "Closing",
        "type": "currency",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "right",
        "isSummarizable": true
      },
      {
        "id": "status",
        "label": "Approval Status",
        "type": "badge",
        "defaultVisible": true,
        "defaultWidth": 16,
        "defaultAlign": "left",
        "isSummarizable": false
      }
    ],
    "supportedFormats": [
      "excel",
      "pdf"
    ],
    "sampleData": [],
    "notes": "Presentation template only. The original report's approved calculations and workflow remain authoritative."
  }
];

// Dynamic In-Memory Registry (auto-extensible)
export const REPORT_REGISTRY: ReportDefinition[] = [
  ...BASE_REPORTS,
  ...EXTENDED_REPORTS,
  ...ADDITIONAL_REPORT_DEFINITIONS,
];

const dynamicRegistry = new Map<string, ReportDefinition>(
  REPORT_REGISTRY.map((r) => [r.id, r])
);

export function getAllReportModules(): ReportModuleInfo[] {
  return REPORT_MODULES;
}

export function getAllRegisteredReports(): ReportDefinition[] {
  return Array.from(dynamicRegistry.values());
}

export function getReportsByModule(moduleId: ReportModuleId): ReportDefinition[] {
  return Array.from(dynamicRegistry.values()).filter((r) => r.moduleId === moduleId);
}

export function getReportDefinition(reportId: string): ReportDefinition | undefined {
  return dynamicRegistry.get(reportId);
}

export function registerCustomReport(reportDef: ReportDefinition): void {
  dynamicRegistry.set(reportDef.id, reportDef);
}

/**
 * Creates a clean default customization template for any report
 */
export function createDefaultTemplateForReport(
  reportOrId: ReportDefinition | string,
  branchId: string = 'global',
  schoolInfo?: { schoolName?: string; branchName?: string; logoUrl?: string; phone?: string; email?: string; address?: string }
): ReportCustomizationTemplate {
  const report: ReportDefinition =
    typeof reportOrId === 'string'
      ? getReportDefinition(reportOrId) || BASE_REPORTS[0]
      : reportOrId;

  const columnsConfig: CustomColumnConfig[] = report.fields.map((f, idx) => ({
    id: f.id,
    visible: f.defaultVisible !== false,
    customHeader: f.label,
    width: f.defaultWidth || 20,
    align: f.defaultAlign || 'left',
    type: f.type,
    verticalAlign: 'middle',
    numberFormat: f.type === 'currency' ? 'currency_inr' : f.type === 'date' ? 'date_dmy' : 'standard',
    bold: false,
    italic: false,
    order: idx,
  }));

  const isWideReport = report.fields.length > 6 || report.fields.some((f) => (f.defaultWidth || 0) > 25);

  return {
    id: `template-${report.id}-${branchId}`,
    reportId: report.id,
    branchId,
    name: 'Standard SGPC Layout',
    description: 'Official standard layout with gold crest branding and authorized signature blocks.',
    presetCategory: 'Standard School Report',
    isDefaultExcel: true,
    isDefaultPdf: true,
    version: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: 'System Administrator',
    excel: {
      columns: columnsConfig,
      freezePanes: true,
      enableFilters: true,
      showTotalsRow: report.fields.some((f) => f.isSummarizable),
      highlightExceptions: true,
      headerBgColor: '#0f172a',
      headerTextColor: '#ffffff',
      zebraStripe: true,
      sheetName: report.title.slice(0, 31),
      includeSummarySheet: true,
      printOrientation: isWideReport ? 'landscape' : 'portrait',
      paperSize: 'A4',
      workbookTitle: report.title,
      workbookAuthor: 'SGPC Institutional Reporting Desk',
    },
    pdf: {
      paperSize: 'A4',
      orientation: isWideReport ? 'landscape' : 'portrait',
      marginTop: 20,
      marginBottom: 25,
      marginLeft: 20,
      marginRight: 20,
      fitToWidth: true,
      singlePageFit: false,
      repeatHeaders: true,
      watermarkText: '',
      language: 'en',

      // Header
      showHeader: true,
      differentFirstPageHeader: false,
      schoolName: schoolInfo?.schoolName || 'Shiromani Gurdwara Parbandhak Committee',
      branchName: schoolInfo?.branchName || 'Directorate of Education, SGPC',
      logoUrl: schoolInfo?.logoUrl || '',
      showLogo: true,
      logoPosition: 'left',
      logoWidth: 50,
      address: schoolInfo?.address || 'Teja Singh Samundri Hall, Sri Amritsar, Punjab',
      phone: schoolInfo?.phone || '+91 183 2553956',
      email: schoolInfo?.email || 'education@sgpc.org',
      reportTitle: report.title,
      reportSubtitle: report.description,
      showReportingPeriod: true,
      showGeneratedDate: true,
      headerAlignment: 'left',
      headerBgColor: '#0f172a',
      headerTextColor: '#ffffff',
      headerAccentColor: '#f59e0b',
      showDividerLine: true,

      // Footer
      showFooter: true,
      showPageNumber: true,
      pageNumberFormat: 'Page X of Y',
      confidentialityNotice: 'Official Certified Document — SGPC Directorate of Education',
      customFooterText: 'Managed by SGPC Institutional ERP LedgerLink',
      footerAlignment: 'center',
      footerTextColor: '#64748b',
      showFooterDivider: true,
      signatories: [
        { id: 'sig-1', title: 'Prepared By', designation: 'Dealing Official / Accountant', showSignatureLine: true },
        { id: 'sig-2', title: 'Checked By', designation: 'Internal Auditor', showSignatureLine: true },
        { id: 'sig-3', title: 'Approved By', designation: 'Principal / Directorate Head', showSignatureLine: true },
      ],

      // Table styling
      columns: columnsConfig,
      fontSize: 8.5,
      headerFontSize: 9,
      tableHeaderBgColor: '#0f172a',
      tableHeaderTextColor: '#ffffff',
      tableBorderColor: '#cbd5e1',
      tableBorderWidth: 0.5,
      zebraStriping: true,
      zebraColor: '#f8fafc',
      rowHeight: 20,
      showGrandTotals: report.fields.some((f) => f.isSummarizable),
      totalsBgColor: '#f1f5f9',
      totalsTextColor: '#0f172a',
    },
  };
}

/**
 * Lookup report definition by Title (case-insensitive fuzzy match)
 */
export function findReportDefinitionByTitle(title: string): ReportDefinition | undefined {
  if (!title) return undefined;
  const clean = title.trim().toLowerCase();
  return REPORT_REGISTRY.find(
    (r: ReportDefinition) =>
      r.title.toLowerCase() === clean ||
      clean.includes(r.title.toLowerCase()) ||
      r.title.toLowerCase().includes(clean) ||
      (r.punjabiTitle && r.punjabiTitle.includes(clean))
  );
}

/**
 * Get all available report definitions
 */
export function getAllReportDefinitions(): ReportDefinition[] {
  return REPORT_REGISTRY;
}

