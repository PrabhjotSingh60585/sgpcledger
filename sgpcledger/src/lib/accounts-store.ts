'use client';

import { AccountHead, JournalVoucher, DayBookEntry, ArchivedDayBookEntry, EventPlan } from './types';

// ==========================================
// DEFAULT CHART OF ACCOUNTS (SGPC INSTITUTIONAL)
// ==========================================
export const DEFAULT_ACCOUNTS: AccountHead[] = [
  // --- ASSETS ---
  {
    id: 'acc-1010',
    code: '1010',
    name: 'Cash in Hand (General Golak & Counter)',
    punjabiName: 'ਰੋਕੜ ਰਕਮ (ਗੋਲਕ ਅਤੇ ਕਾਊਂਟਰ)',
    category: 'Asset',
    subCategory: 'Current Assets - Cash',
    openingBalance: 185400,
    balanceType: 'Dr',
    currentBalance: 245900,
    description: 'Main institution counter cash and daily golak collection balance',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1020',
    code: '1020',
    name: 'State Bank of India (Treasury A/c 30129)',
    punjabiName: 'ਸਟੇਟ ਬੈਂਕ ਆਫ਼ ਇੰਡੀਆ (ਮੁੱਖ ਖ਼ਜ਼ਾਨਾ)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 4560000,
    balanceType: 'Dr',
    currentBalance: 4892400,
    description: 'Central operational bank account for salaries and vendor disbursements',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1030',
    code: '1030',
    name: 'Punjab National Bank (Development Fund 8812)',
    punjabiName: 'ਪੰਜਾਬ ਨੈਸ਼ਨਲ ਬੈਂਕ (ਵਿਕਾਸ ਫ਼ੰਡ)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 1250000,
    balanceType: 'Dr',
    currentBalance: 1315000,
    description: 'Dedicated account for infrastructure building and renovations',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1040',
    code: '1040',
    name: 'HDFC Bank (Fee Collection 4099)',
    punjabiName: 'ਐਚ.ਡੀ.ਐਫ.ਸੀ ਬੈਂਕ (ਫੀਸ ਕਲੈਕਸ਼ਨ)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 980000,
    balanceType: 'Dr',
    currentBalance: 1420500,
    description: 'Student academic fee, hostel dues, and digital POS counter collection',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1050',
    code: '1050',
    name: 'Staff Salary & Tour Advances Receivable',
    punjabiName: 'ਸਟਾਫ਼ ਪੇਸ਼ਗੀ ਰਕਮ (ਐਡਵਾਂਸ)',
    category: 'Asset',
    subCategory: 'Loans & Advances',
    openingBalance: 240000,
    balanceType: 'Dr',
    currentBalance: 185000,
    description: 'Unsettled advances sanctioned to staff and faculty members',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1110',
    code: '1110',
    name: 'Gurdwara Sahib & Institutional Buildings',
    punjabiName: 'ਇਮਾਰਤ ਗੁਰਦੁਆਰਾ ਸਾਹਿਬ ਅਤੇ ਸੰਸਥਾ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 24500000,
    balanceType: 'Dr',
    currentBalance: 24500000,
    description: 'Permanent institutional buildings, halls, and sarai rooms',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1120',
    code: '1120',
    name: 'Fleet & Institutional Vehicles',
    punjabiName: 'ਵਾਹਨ ਅਤੇ ਬੱਸਾਂ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 4200000,
    balanceType: 'Dr',
    currentBalance: 3950000,
    description: 'School buses, emergency ambulance, and official staff transport vehicles',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1130',
    code: '1130',
    name: 'Langar Rasoi Utensils & Machinery',
    punjabiName: 'ਲੰਗਰ ਰਸੋਈ ਮਸ਼ੀਨਰੀ ਅਤੇ ਭਾਂਡੇ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 850000,
    balanceType: 'Dr',
    currentBalance: 820000,
    description: 'Heavy roti maker, dough kneaders, steam boilers, and steel utensils',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1140',
    code: '1140',
    name: 'IT Infrastructure & Biometric Terminals',
    punjabiName: 'ਕੰਪਿਊਟਰ ਅਤੇ ਬਾਇਓਮੈਟ੍ਰਿਕ ਮਸ਼ੀਨਾਂ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 650000,
    balanceType: 'Dr',
    currentBalance: 610000,
    description: 'Server room hardware, Realtime biometric devices, and computer labs',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- LIABILITIES ---
  {
    id: 'acc-2010',
    code: '2010',
    name: 'Sundry Creditors (Approved Vendor Bills)',
    punjabiName: 'ਲੈਣਦਾਰ (ਸਪਲਾਇਰ ਅਤੇ ਵੈਂਡਰ)',
    category: 'Liability',
    subCategory: 'Current Liabilities',
    openingBalance: 320000,
    balanceType: 'Cr',
    currentBalance: 285000,
    description: 'Pending payments to store suppliers, stationery, and dairy contractors',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-2020',
    code: '2020',
    name: 'Security Deposits & Retainers',
    punjabiName: 'ਸੁਰੱਖਿਆ ਡਿਪਾਜ਼ਿਟ (ਸਕਿਓਰਟੀ)',
    category: 'Liability',
    subCategory: 'Current Liabilities',
    openingBalance: 450000,
    balanceType: 'Cr',
    currentBalance: 475000,
    description: 'Refundable security collected from contractors, tenants, and hostelers',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-2030',
    code: '2030',
    name: 'EPF & ESI Statutory Deductions Payable',
    punjabiName: 'ਈ.ਪੀ.ਐਫ ਅਤੇ ਈ.ਐਸ.ਆਈ ਕਟੌਤੀ',
    category: 'Liability',
    subCategory: 'Statutory Liabilities',
    openingBalance: 165000,
    balanceType: 'Cr',
    currentBalance: 172000,
    description: 'Employees Provident Fund and Health Insurance to be deposited with Govt',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-2040',
    code: '2040',
    name: 'SGPC Central Board Remittance Reserve',
    punjabiName: 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਕੇਂਦਰੀ ਦਫ਼ਤਰ ਰਕਮ',
    category: 'Liability',
    subCategory: 'Central Reserves',
    openingBalance: 850000,
    balanceType: 'Cr',
    currentBalance: 920000,
    description: 'Percentage dues allocated for Central Dharam Parchar & Education Board',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- INCOME / REVENUE ---
  {
    id: 'acc-3010',
    code: '3010',
    name: 'Golak & Gurdwara Offerings (ਗੋਲਕ ਭੇਟਾ)',
    punjabiName: 'ਗੋਲਕ ਅਤੇ ਚੜ੍ਹਾਵਾ ਭੇਟਾ',
    category: 'Income',
    subCategory: 'Direct Religious Income',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 3450000,
    description: 'Public offerings from main darbar hall, deori, and counters',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3020',
    code: '3020',
    name: 'Akhand Path & Ardas Bheta Bookings',
    punjabiName: 'ਅਖੰਡ ਪਾਠ ਅਤੇ ਅਰਦਾਸ ਬੁਕਿੰਗ',
    category: 'Income',
    subCategory: 'Religious Sewa Income',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 820000,
    description: 'Devotee bookings for Sri Akhand Path Sahib, Sehaj Path, and special Ardas',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3030',
    code: '3030',
    name: 'Tuition & College Admission Fees',
    punjabiName: 'ਵਿਦਿਆਰਥੀ ਟਿਊਸ਼ਨ ਅਤੇ ਦਾਖ਼ਲਾ ਫ਼ੀਸ',
    category: 'Income',
    subCategory: 'Educational Income',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 4890000,
    description: 'Semester fees, lab charges, library, and examination fees collected',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3040',
    code: '3040',
    name: 'Special Endowment & Trust Grants',
    punjabiName: 'ਵਿਸ਼ੇਸ਼ ਟਰੱਸਟ ਅਤੇ ਸਰਕਾਰੀ ਗ੍ਰਾਂਟ',
    category: 'Income',
    subCategory: 'Grants & Endowments',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 1500000,
    description: 'Sanctioned grants from SGPC Trust, UGC, and memorial trusts',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3050',
    code: '3050',
    name: 'Sarai & Room Sewa Bheta',
    punjabiName: 'ਸਰਾਏ ਅਤੇ ਕਮਰਾ ਸੇਵਾ ਭੇਟਾ',
    category: 'Income',
    subCategory: 'Accommodation Services',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 640000,
    description: 'Maintenance contributions from Yatri Sarai rooms and guest houses',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- EXPENSES ---
  {
    id: 'acc-4010',
    code: '4010',
    name: 'Staff Payroll, Salaries & Gratuity',
    punjabiName: 'ਸਟਾਫ਼ ਅਤੇ ਅਧਿਆਪਕ ਤਨਖ਼ਾਹਾਂ',
    category: 'Expense',
    subCategory: 'Personnel Expenses',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 3820000,
    description: 'Monthly salaries, DA, contract honorariums, and employee benefits',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4020',
    code: '4020',
    name: 'Guru Ka Langar Ration & Provisions',
    punjabiName: 'ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ',
    category: 'Expense',
    subCategory: 'Langar Rasoi',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 1250000,
    description: 'Wheat flour, pulses, desi ghee, sugar, vegetables, and milk for 24/7 langar',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4030',
    code: '4030',
    name: 'Electricity, Water & Generator Diesel',
    punjabiName: 'ਬਿਜਲੀ, ਪਾਣੀ ਅਤੇ ਡੀਜ਼ਲ ਖ਼ਰਚ',
    category: 'Expense',
    subCategory: 'Utilities & Power',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 420000,
    description: 'PSPCL electricity bills, tube-well maintenance, and backup generator fuel',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4040',
    code: '4040',
    name: 'Gurpurab & Religious Samagam Expenses',
    punjabiName: 'ਗੁਰਪੁਰਬ ਸਮਾਗਮ ਅਤੇ ਨਗਰ ਕੀਰਤਨ',
    category: 'Expense',
    subCategory: 'Religious Activities',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 310000,
    description: 'Flower decoration, sound system hiring, tenting, and Ragi Jatha honorariums',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4050',
    code: '4050',
    name: 'Building Repair, White-wash & Maintenance',
    punjabiName: 'ਇਮਾਰਤ ਰਿਪੇਅਰ ਅਤੇ ਸਫ਼ੈਦੀ',
    category: 'Expense',
    subCategory: 'Repairs & Maintenance',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 290000,
    description: 'Masonry, sanitary fittings, marble polishing, and electrical servicing',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4060',
    code: '4060',
    name: 'Office Stationery, Software & Audit Fees',
    punjabiName: 'ਦਫ਼ਤਰੀ ਸਟੇਸ਼ਨਰੀ ਅਤੇ ਆਡਿਟ ਫ਼ੀਸ',
    category: 'Expense',
    subCategory: 'Administrative',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 115000,
    description: 'Paper registers, receipt books, computer printer toner, and audit expenses',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- EQUITY & CAPITAL ---
  {
    id: 'acc-5010',
    code: '5010',
    name: 'Institutional Capital & Corpus Endowment Fund',
    punjabiName: 'ਸੰਸਥਾਗਤ ਪੂੰਜੀ ਅਤੇ ਐਂਡੋਮੈਂਟ ਫ਼ੰਡ',
    category: 'Equity',
    subCategory: 'Corpus Fund',
    openingBalance: 28889400,
    balanceType: 'Cr',
    currentBalance: 28889400,
    description: 'Accumulated permanent capital and fixed endowment reserve of the institution',
    isActive: true,
    createdAt: '2026-04-01',
  },
];

// ==========================================
// PRE-SEEDED JOURNAL VOUCHERS
// ==========================================
export const DEFAULT_JOURNAL_VOUCHERS: JournalVoucher[] = [
  {
    id: 'jv-2026-001',
    voucherNumber: 'JV-2026-001',
    date: '2026-09-22',
    referenceNumber: 'BILL-LGR-9421',
    narration: 'Being Langar ration supply invoice from M/s Guru Kirpa Traders adjusted against advance and passed to sundry creditors.',
    entries: [
      {
        id: 'e-1',
        accountId: 'acc-4020',
        accountName: 'Guru Ka Langar Ration & Provisions',
        accountCode: '4020',
        debit: 65000,
        credit: 0,
        particulars: 'Passed Bill for Wheat Flour & Desi Ghee',
      },
      {
        id: 'e-2',
        accountId: 'acc-2010',
        accountName: 'Sundry Creditors (Approved Vendor Bills)',
        accountCode: '2010',
        debit: 0,
        credit: 65000,
        particulars: 'Credit to M/s Guru Kirpa Traders',
      },
    ],
    totalDebit: 65000,
    totalCredit: 65000,
    status: 'Approved',
    preparedBy: 'Chief Accountant',
    approvedBy: 'Internal Auditor, SGPC',
    createdAt: '2026-09-22T10:30:00Z',
  },
  {
    id: 'jv-2026-002',
    voucherNumber: 'JV-2026-002',
    date: '2026-09-23',
    referenceNumber: 'FEE-CONC-082',
    narration: 'Being student fee concession sanctioned for merit and economically weaker section admitted under SGPC Sikligar Sikh scholarship quota.',
    entries: [
      {
        id: 'e-3',
        accountId: 'acc-4060',
        accountName: 'Office Stationery, Software & Audit Fees',
        accountCode: '4060',
        debit: 35000,
        credit: 0,
        particulars: 'Student Welfare & Concession Subvention',
      },
      {
        id: 'e-4',
        accountId: 'acc-3030',
        accountName: 'Tuition & College Admission Fees',
        accountCode: '3030',
        debit: 0,
        credit: 35000,
        particulars: 'Fee ledger adjustment',
      },
    ],
    totalDebit: 35000,
    totalCredit: 35000,
    status: 'Approved',
    preparedBy: 'Accounts Clerk',
    approvedBy: 'Secretary (Education)',
    createdAt: '2026-09-23T11:15:00Z',
  },
  {
    id: 'jv-2026-003',
    voucherNumber: 'JV-2026-003',
    date: '2026-09-24',
    referenceNumber: 'BANK-INT-SBI-Q2',
    narration: 'Being quarterly savings interest credited by State Bank of India into Treasury Current Account.',
    entries: [
      {
        id: 'e-5',
        accountId: 'acc-1020',
        accountName: 'State Bank of India (Treasury A/c 30129)',
        accountCode: '1020',
        debit: 48600,
        credit: 0,
        particulars: 'Net interest credited per bank statement',
      },
      {
        id: 'e-6',
        accountId: 'acc-3040',
        accountName: 'Special Endowment & Trust Grants',
        accountCode: '3040',
        debit: 0,
        credit: 48600,
        particulars: 'Quarterly interest revenue',
      },
    ],
    totalDebit: 48600,
    totalCredit: 48600,
    status: 'Posted',
    preparedBy: 'Senior Accountant',
    approvedBy: 'Internal Auditor, SGPC',
    createdAt: '2026-09-24T09:00:00Z',
  },
  {
    id: 'jv-2026-004',
    voucherNumber: 'JV-2026-004',
    date: '2026-09-24',
    referenceNumber: 'EPF-AUG-DEP',
    narration: 'Being transfer of EPF deduction amount from SBI Bank to Government EPFO Portal for August payroll.',
    entries: [
      {
        id: 'e-7',
        accountId: 'acc-2030',
        accountName: 'EPF & ESI Statutory Deductions Payable',
        accountCode: '2030',
        debit: 95000,
        credit: 0,
        particulars: 'Clearance of monthly EPF statutory dues',
      },
      {
        id: 'e-8',
        accountId: 'acc-1020',
        accountName: 'State Bank of India (Treasury A/c 30129)',
        accountCode: '1020',
        debit: 0,
        credit: 95000,
        particulars: 'NEFT Transfer to EPFO Treasury',
      },
    ],
    totalDebit: 95000,
    totalCredit: 95000,
    status: 'Posted',
    preparedBy: 'Payroll Officer',
    approvedBy: 'Internal Auditor, SGPC',
    createdAt: '2026-09-24T10:00:00Z',
  },
];

// ==========================================
// PRE-SEEDED DAY BOOK TRANSACTIONS
// ==========================================
export const DEFAULT_DAY_BOOK_ENTRIES: DayBookEntry[] = [
  {
    id: 'db-01',
    date: '2026-09-24',
    time: '08:30 AM',
    voucherNumber: 'REC-2026-081',
    voucherType: 'Receipt',
    debitAccount: 'Cash in Hand (General Golak & Counter)',
    creditAccount: 'Golak & Gurdwara Offerings (ਗੋਲਕ ਭੇਟਾ)',
    particulars: 'Morning Diwan Golak count and devotee offerings',
    paymentMode: 'Cash',
    chequeOrRefNo: 'GLK-2409-A',
    amount: 42500,
    sourceType: 'manual',
  },
  {
    id: 'db-02',
    date: '2026-09-24',
    time: '09:45 AM',
    voucherNumber: 'REC-2026-082',
    voucherType: 'Receipt',
    debitAccount: 'HDFC Bank (Fee Collection 4099)',
    creditAccount: 'Tuition & College Admission Fees',
    particulars: 'Student B.A. & B.Sc 1st semester fee installments online portal receipt',
    paymentMode: 'Online',
    chequeOrRefNo: 'PAYU-982144',
    amount: 115000,
    sourceType: 'fee',
  },
  {
    id: 'db-03',
    date: '2026-09-24',
    time: '11:15 AM',
    voucherNumber: 'PAY-2026-104',
    voucherType: 'Payment',
    debitAccount: 'Guru Ka Langar Ration & Provisions',
    creditAccount: 'Cash in Hand (General Golak & Counter)',
    particulars: 'Daily fresh milk (250 Liters) and seasonal vegetables purchase for Langar',
    paymentMode: 'Cash',
    chequeOrRefNo: 'CASH-VCH-412',
    amount: 18200,
    sourceType: 'expense',
  },
  {
    id: 'db-04',
    date: '2026-09-24',
    time: '12:30 PM',
    voucherNumber: 'PAY-2026-105',
    voucherType: 'Payment',
    debitAccount: 'Electricity, Water & Generator Diesel',
    creditAccount: 'State Bank of India (Treasury A/c 30129)',
    particulars: 'Payment of commercial PSPCL power tariff bill for current billing cycle',
    paymentMode: 'Bank',
    chequeOrRefNo: 'NEFT-5582910',
    amount: 48900,
    sourceType: 'expense',
  },
  {
    id: 'db-05',
    date: '2026-09-24',
    time: '02:00 PM',
    voucherNumber: 'REC-2026-083',
    voucherType: 'Receipt',
    debitAccount: 'Cash in Hand (General Golak & Counter)',
    creditAccount: 'Akhand Path & Ardas Bheta Bookings',
    particulars: 'Booking advance for Sri Akhand Path Sahib (S. Gurpreet Singh)',
    paymentMode: 'Cash',
    chequeOrRefNo: 'BK-9912',
    amount: 8100,
    sourceType: 'manual',
  },
  {
    id: 'db-06',
    date: '2026-09-24',
    time: '03:30 PM',
    voucherNumber: 'CTR-2026-021',
    voucherType: 'Contra',
    debitAccount: 'State Bank of India (Treasury A/c 30129)',
    creditAccount: 'Cash in Hand (General Golak & Counter)',
    particulars: 'Cash deposited from Gurdwara counter safe into SBI Bank treasury account',
    paymentMode: 'Bank',
    chequeOrRefNo: 'CHQ-882190',
    amount: 35000,
    sourceType: 'manual',
  },
  {
    id: 'db-07',
    date: '2026-09-24',
    time: '04:15 PM',
    voucherNumber: 'JV-2026-004',
    voucherType: 'Journal',
    debitAccount: 'EPF & ESI Statutory Deductions Payable',
    creditAccount: 'State Bank of India (Treasury A/c 30129)',
    particulars: 'EPF payment to Govt treasury via online portal',
    paymentMode: 'Journal',
    chequeOrRefNo: 'EPF-AUG-DEP',
    amount: 95000,
    sourceType: 'voucher',
  },
];

// ==========================================
// PRE-SEEDED ARCHIVED DAY BOOK (OLD)
// ==========================================
export const DEFAULT_ARCHIVED_DAY_BOOK: ArchivedDayBookEntry[] = [
  {
    id: 'arc-01',
    financialYear: '2024-2025',
    date: '2025-03-31',
    voucherNo: 'OLD-VCH-8901',
    voucherType: 'Year-End Closing',
    accountHead: 'Staff Payroll & Gratuity',
    particulars: 'FY 2024-25 Final Staff Arrears and DA balancing entry',
    inflow: 0,
    outflow: 485000,
    balance: 14200000,
    sourceFile: 'SGPC_LEDGER_FY2425_MASTER.XLS',
  },
  {
    id: 'arc-02',
    financialYear: '2024-2025',
    date: '2025-03-28',
    voucherNo: 'OLD-VCH-8842',
    voucherType: 'Golak Collection',
    accountHead: 'Golak & Offerings',
    particulars: 'Hola Mohalla celebrations 3-day special golak accumulation',
    inflow: 382400,
    outflow: 0,
    balance: 14685000,
    sourceFile: 'SGPC_LEDGER_FY2425_MASTER.XLS',
  },
  {
    id: 'arc-03',
    financialYear: '2024-2025',
    date: '2025-02-15',
    voucherNo: 'OLD-VCH-7910',
    voucherType: 'Building Renovation',
    accountHead: 'Building & Renovations',
    particulars: 'Marble flooring contractor running bill payment (Phase 2)',
    inflow: 0,
    outflow: 250000,
    balance: 14302600,
    sourceFile: 'SGPC_LEDGER_FY2425_MASTER.XLS',
  },
  {
    id: 'arc-04',
    financialYear: '2023-2024',
    date: '2024-03-31',
    voucherNo: 'OLD-VCH-6500',
    voucherType: 'Corpus Addition',
    accountHead: 'SGPC Central Board Remittance',
    particulars: 'Annual statutory central audit surplus transfer',
    inflow: 0,
    outflow: 720000,
    balance: 12850000,
    sourceFile: 'SGPC_LEDGER_FY2324_FINAL.CSV',
  },
  {
    id: 'arc-05',
    financialYear: '2023-2024',
    date: '2023-11-27',
    voucherNo: 'OLD-VCH-5120',
    voucherType: 'Gurpurab Samagam',
    accountHead: 'Gurpurab Celebrations',
    particulars: 'Parkash Purab Sri Guru Nanak Dev Ji public langar provisions',
    inflow: 0,
    outflow: 180000,
    balance: 13570000,
    sourceFile: 'SGPC_LEDGER_FY2324_FINAL.CSV',
  },
  {
    id: 'arc-06',
    financialYear: '2022-2023',
    date: '2023-03-31',
    voucherNo: 'OLD-VCH-4100',
    voucherType: 'Annual Closing',
    accountHead: 'Corpus Endowment Fund',
    particulars: 'Net annual operating surplus added to General Capital Fund',
    inflow: 1250000,
    outflow: 0,
    balance: 11400000,
    sourceFile: 'SGPC_HISTORICAL_2022_23.XLSX',
  },
];

// ==========================================
// PRE-SEEDED EVENTS (33. EVENT PLANNER)
// ==========================================
export const DEFAULT_EVENTS: EventPlan[] = [
  {
    id: 'evt-01',
    title: 'Parkash Purab Sri Guru Nanak Dev Ji Celebrations',
    punjabiTitle: 'ਪ੍ਰਕਾਸ਼ ਪੁਰਬ ਸ੍ਰੀ ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ',
    eventType: 'Gurpurab',
    startDate: '2026-11-20',
    endDate: '2026-11-24',
    venue: 'Main Gurdwara Darbar Hall & Community Grounds',
    allocatedBudget: 500000,
    estimatedExpense: 475000,
    actualExpense: 125000,
    coordinatorName: 'S. Harpreet Singh (General Secretary)',
    coordinatorContact: '98765-43210',
    status: 'Upcoming',
    description: '3-day Akhand Path Sahib, Grand Nagar Kirtan with Gatka exhibition, Amrit Sanchar, and 24-hour Guru Ka Langar.',
    notes: 'Volunteers team formed for traffic management, langar sewa, and floral decorations.',
    createdAt: '2026-09-01',
  },
  {
    id: 'evt-02',
    title: 'Annual Academic Convocation & Merit Award Ceremony',
    punjabiTitle: 'ਸਲਾਨਾ ਕਾਨਵੋਕੇਸ਼ਨ ਅਤੇ ਮੈਰਿਟ ਸਨਮਾਨ ਸਮਾਰੋਹ',
    eventType: 'Annual Function',
    startDate: '2026-10-15',
    endDate: '2026-10-15',
    venue: 'Bhai Gurdas Memorial Auditorium',
    allocatedBudget: 250000,
    estimatedExpense: 230000,
    actualExpense: 0,
    coordinatorName: 'Dr. Paramjit Kaur (Dean Academics)',
    coordinatorContact: '98140-55678',
    status: 'Upcoming',
    description: 'Degree conferment for graduating undergraduate and postgraduate batches, gold medal awards to university toppers.',
    notes: 'Chief Guest invitation dispatched to SGPC President and Education Director.',
    createdAt: '2026-09-10',
  },
  {
    id: 'evt-03',
    title: 'Inter-College Gurmat Sangeet & Shabad Gayan Competition',
    punjabiTitle: 'ਅੰਤਰ-ਕਾਲਜ ਗੁਰਮਤਿ ਸੰਗੀਤ ਮੁਕਾਬਲਾ',
    eventType: 'Seminar / Conference',
    startDate: '2026-09-28',
    endDate: '2026-09-29',
    venue: 'Gurmat Sangeet Bhawan',
    allocatedBudget: 120000,
    estimatedExpense: 110000,
    actualExpense: 45000,
    coordinatorName: 'Prof. Gurinder Singh (Music Dept)',
    coordinatorContact: '94172-88990',
    status: 'In Progress',
    description: 'State-level classical string instrument (Tanti Saaz) kirtan contest with 30 participating educational institutions.',
    notes: 'Judging panel confirmed by Sikh Sangeet Academy Amritsar.',
    createdAt: '2026-09-12',
  },
  {
    id: 'evt-04',
    title: 'Free Community Health & Blood Donation Sewa Camp',
    punjabiTitle: 'ਮੁਫ਼ਤ ਮੈਡੀਕਲ ਅਤੇ ਖ਼ੂਨ ਦਾਨ ਕੈਂਪ',
    eventType: 'Other',
    startDate: '2026-09-15',
    endDate: '2026-09-15',
    venue: 'Yatri Sarai Ground Floor Hall',
    allocatedBudget: 80000,
    estimatedExpense: 75000,
    actualExpense: 72400,
    coordinatorName: 'Dr. Jaswant Singh (Chief Medical Officer)',
    coordinatorContact: '97811-22334',
    status: 'Completed',
    description: 'Specialist eye, cardiac, and general health checkup conducted in partnership with Sri Guru Ram Das Hospital.',
    notes: '420 patients examined, 115 blood units donated, and free generic medicines dispensed.',
    createdAt: '2026-09-05',
  },
];

// ==========================================
// LOCAL STORAGE PERSISTENCE HELPERS
// ==========================================
const ACCOUNTS_STORAGE_KEY = 'sgpc_accounts_heads_v1';
const JV_STORAGE_KEY = 'sgpc_journal_vouchers_v1';
const DAY_BOOK_STORAGE_KEY = 'sgpc_day_book_v1';
const ARCHIVED_DAY_BOOK_STORAGE_KEY = 'sgpc_archived_day_book_v1';
const EVENTS_STORAGE_KEY = 'sgpc_events_planner_v1';

export function getStoredAccounts(): AccountHead[] {
  if (typeof window === 'undefined') return DEFAULT_ACCOUNTS;
  try {
    const data = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.error('Error reading stored accounts', err);
  }
  return DEFAULT_ACCOUNTS;
}

export function saveStoredAccounts(accounts: AccountHead[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch (err) {
    console.error('Error saving accounts', err);
  }
}

export function getStoredJournalVouchers(): JournalVoucher[] {
  if (typeof window === 'undefined') return DEFAULT_JOURNAL_VOUCHERS;
  try {
    const data = localStorage.getItem(JV_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.error('Error reading stored JVs', err);
  }
  return DEFAULT_JOURNAL_VOUCHERS;
}

export function saveStoredJournalVouchers(vouchers: JournalVoucher[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(JV_STORAGE_KEY, JSON.stringify(vouchers));
  } catch (err) {
    console.error('Error saving JVs', err);
  }
}

export function getStoredDayBook(): DayBookEntry[] {
  if (typeof window === 'undefined') return DEFAULT_DAY_BOOK_ENTRIES;
  try {
    const data = localStorage.getItem(DAY_BOOK_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.error('Error reading stored day book', err);
  }
  return DEFAULT_DAY_BOOK_ENTRIES;
}

export function saveStoredDayBook(entries: DayBookEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DAY_BOOK_STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.error('Error saving day book', err);
  }
}

export function getStoredArchivedDayBook(): ArchivedDayBookEntry[] {
  if (typeof window === 'undefined') return DEFAULT_ARCHIVED_DAY_BOOK;
  try {
    const data = localStorage.getItem(ARCHIVED_DAY_BOOK_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.error('Error reading stored archived day book', err);
  }
  return DEFAULT_ARCHIVED_DAY_BOOK;
}

export function saveStoredArchivedDayBook(entries: ArchivedDayBookEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ARCHIVED_DAY_BOOK_STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.error('Error saving archived day book', err);
  }
}

export function getStoredEvents(): EventPlan[] {
  if (typeof window === 'undefined') return DEFAULT_EVENTS;
  try {
    const data = localStorage.getItem(EVENTS_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.error('Error reading stored events', err);
  }
  return DEFAULT_EVENTS;
}

export function saveStoredEvents(events: EventPlan[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(events));
  } catch (err) {
    console.error('Error saving events', err);
  }
}
