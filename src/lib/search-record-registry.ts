import type { useData } from '@/context/data-context';

type Data = ReturnType<typeof useData>;
type ArrayKey = { [K in keyof Data]: Data[K] extends { id: string }[] ? K : never }[keyof Data];

export type RecordCategory = 'Vouchers' | 'Transactions' | 'Students' | 'Staff' | 'Documents' | 'Records';
export interface SearchSource {
  source: ArrayKey | 'vouchers';
  code: string;
  category: RecordCategory;
  label: string;
  slide: string;
  module: string;
  sub: string;
  /** Only these display-safe scalar fields may enter the index or detail view. */
  fields: string[];
  amount?: string;
  date?: string;
}

export const SEARCH_SOURCES: SearchSource[] = [
  { source: 'vouchers', code: 'JV', category: 'Vouchers', label: 'Journal voucher', slide: 'accounts', module: 'accounts', sub: 'vouchers', fields: ['voucherNumber', 'referenceNumber', 'narration', 'status'], amount: 'totalDebit', date: 'date' },
  { source: 'expenses', code: 'EXP', category: 'Transactions', label: 'Expense', slide: 'procurement', module: 'procurement', sub: 'expenses', fields: ['billNo', 'description', 'firmName', 'budgetHeadName', 'status'], amount: 'amount', date: 'date' },
  { source: 'bills', code: 'BM', category: 'Transactions', label: 'Bill', slide: 'procurement', module: 'procurement', sub: 'bill_verification', fields: ['billNumber', 'vendorName', 'description', 'status'], amount: 'totalAmount', date: 'billDate' },
  { source: 'studentReceipts', code: 'FC', category: 'Transactions', label: 'Fee receipt', slide: 'fee', module: 'fees', sub: 'counter', fields: ['receiptNo', 'receiptNumber', 'studentName', 'admissionNo', 'className', 'mode', 'chequeNo', 'utrNumber', 'balanceAmount', 'status'], amount: 'amount', date: 'receivedOn' },
  { source: 'cheques', code: 'CQ', category: 'Transactions', label: 'Cheque', slide: 'cheque', module: 'finance', sub: 'cheques', fields: ['chequeNo', 'payeeOrPayerName', 'voucherRef', 'bankTransactionRef', 'status'], amount: 'amount', date: 'date' },
  { source: 'bankStatementTransactions', code: 'BKS', category: 'Transactions', label: 'Bank transaction', slide: 'bank', module: 'finance', sub: 'bank_registry', fields: ['bankReferenceNumber', 'type'], amount: 'amount', date: 'transactionDate' },
  { source: 'advances', code: 'AD', category: 'Transactions', label: 'Advance', slide: 'advance', module: 'finance', sub: 'advances', fields: ['requestId', 'purpose', 'grantName', 'utrNumber', 'status'], amount: 'amount', date: 'date' },
  { source: 'fiscalBudgets', code: 'BP', category: 'Records', label: 'Budget', slide: 'budgets', module: 'finance', sub: 'budgets', fields: ['budgetHeadName', 'fiscalYear', 'status'], amount: 'allocatedAmount' },
  { source: 'accounts', code: 'GL', category: 'Records', label: 'Ledger', slide: 'accounts', module: 'accounts', sub: 'chart_of_accounts', fields: ['name', 'punjabiName', 'code', 'accountGroup', 'category'] },
  { source: 'purchaseOrders', code: 'BM', category: 'Records', label: 'Purchase order', slide: 'procurement', module: 'procurement', sub: 'purchase_orders', fields: ['purpose', 'outwardChallanNumber', 'status'], date: 'createdAt' },
  { source: 'students', code: 'ST', category: 'Students', label: 'Student', slide: 'student_management', module: 'students', sub: 'admission', fields: ['name', 'admissionNo', 'rollNo', 'rollNumber', 'className', 'section', 'status'], date: 'admissionDate' },
  { source: 'employees', code: 'SF', category: 'Staff', label: 'Employee', slide: 'salary', module: 'salary', sub: 'employees', fields: ['name', 'employeeId', 'designation', 'status'] },
  { source: 'salaries', code: 'SC', category: 'Staff', label: 'Salary bill', slide: 'salary', module: 'salary', sub: 'ledger', fields: ['employeeId', 'month', 'year', 'status', 'approvalStatus'], amount: 'netPayable', date: 'disbursedAt' },
  { source: 'vehicles', code: 'VF', category: 'Records', label: 'Vehicle', slide: 'fleet', module: 'fleet', sub: 'vehicles', fields: ['registrationNumber', 'makeModel', 'driverName', 'status'] },
  { source: 'fuelLogs', code: 'TF', category: 'Transactions', label: 'Fuel bill', slide: 'fleet', module: 'fleet', sub: 'fuel', fields: ['receiptNumber', 'vehicleId', 'fuelStation', 'fuelType', 'driverName'], amount: 'totalCost', date: 'date' },
  { source: 'stockItems', code: 'SK', category: 'Records', label: 'Stock item', slide: 'inventory', module: 'inventory', sub: 'stock_items', fields: ['name', 'unit', 'quantity'] },
  { source: 'fixedAssets', code: 'FA', category: 'Records', label: 'Fixed asset', slide: 'inventory', module: 'inventory', sub: 'assets', fields: ['name', 'assetTag', 'category', 'invoiceNumber', 'status'], amount: 'purchaseCost', date: 'purchaseDate' },
  { source: 'dispatchLetters', code: 'DP', category: 'Documents', label: 'Dispatch letter', slide: 'communication', module: 'communication', sub: 'dispatch', fields: ['dispatchNo', 'subject', 'letterRefNo', 'status'], date: 'date' },
  { source: 'staffDocuments', code: 'SFD', category: 'Documents', label: 'Staff document', slide: 'staff_dossiers', module: 'staff_dossiers', sub: 'documents', fields: ['documentTitle', 'documentType', 'fileName', 'status'], date: 'uploadedAt' },
  { source: 'approvalRequests', code: 'APR', category: 'Records', label: 'Approval', slide: 'workflows', module: 'workflows', sub: 'approvals', fields: ['referenceTitle', 'module', 'referenceId', 'status'], amount: 'amount', date: 'createdAt' },
];
