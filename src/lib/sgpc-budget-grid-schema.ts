/**
 * Official SGPC Budget Portal Schema & Calculation Engine
 * Reverse-engineered from https://budget.sgpcaccounts.com/BudgetEntries/CreateGrid
 *
 * Exact hierarchy: 3 Categories, 28 Heads, 77 Subheads
 *   - INCOME (ਆਮਦਨ): 5 Heads, 12 Subheads
 *   - P/L (SGPC Financial Assistance): 4 Heads, 4 Subheads
 *   - EXPENSE (ਖਰਚ): 19 Heads, 61 Subheads
 *
 * Fixes two live-site bugs present on budget.sgpcaccounts.com:
 *   1. Bottom Summary by Category & Head table computes accurate Head-level `FY Total` (no longer 0).
 *   2. Excel export always preserves the selected `financialYear`.
 */

export type SgpcGridCategoryId = 'INCOME' | 'PL' | 'EXPENSE';

export interface SgpcGridSubheadDef {
  id: string;
  printSNo: number;
  category: SgpcGridCategoryId;
  headId: string;
  namePa: string;
  nameEn?: string;
  isCustom?: boolean;
}

export interface SgpcGridHeadDef {
  id: string;
  printSNo: number;
  category: SgpcGridCategoryId;
  titlePa: string;
  titleEn?: string;
  displayTitle: string;
  isCustom?: boolean;
}

export interface SgpcGridCategoryDef {
  id: SgpcGridCategoryId;
  gridLabel: string;
  printLabel: string;
  totalLabelPa: string;
}

export interface SgpcGridValues {
  y1: number;         // e.g. 2023-24 (read-only historical)
  y2: number;         // e.g. 2024-25 (read-only historical)
  prevQ4: number;     // e.g. 2025-26 (Q4) (editable on CreateGrid; omitted on Print views)
  y3: number;         // e.g. 2025-26 full year (read-only historical)
  q1: number;         // Current FY Q1 (editable)
  q2: number;         // Current FY Q2 (editable)
  q3: number;         // Current FY Q3 (editable)
  q4: number;         // Current FY Q4 (editable)
  approved: number;   // Approved Budget for current FY (HQ locked / admin editable)
  demandNext: number; // Demand Next Year (editable)
}

export interface SgpcGridComputedColumns extends SgpcGridValues {
  q123: number;       // Q1 + Q2 + Q3 (shown on Print views)
  fyTotal: number;    // Q1 + Q2 + Q3 + Q4
}

export interface SgpcOfficialGridState {
  financialYearStart: number; // e.g. 2026 => current FY 2026-27, report title 2027-2028
  entries: Record<string, SgpcGridValues>;
  customHeads?: SgpcGridHeadDef[];
  customSubheads?: SgpcGridSubheadDef[];
  updatedAt?: string;
  sourceInstituteId?: string;
}

export interface SgpcGridYearLabels {
  fyStart: number;
  y1: string;         // 2023-24
  y2: string;         // 2024-25
  prevQ4: string;     // 2025-26 (Q4)
  y3: string;         // 2025-26
  currentFY: string;  // 2026-27
  demandFY: string;   // 2027-28
  reportTitleFY: string; // 2027-2028 (matches live PrintBudgetReport header)
}

export const SGPC_GRID_NUMERIC_KEYS: Array<keyof SgpcGridComputedColumns> = [
  'y1',
  'y2',
  'y3',
  'q1',
  'q2',
  'q3',
  'q123',
  'q4',
  'fyTotal',
  'approved',
  'demandNext',
];

export const SGPC_GRID_CATEGORIES: SgpcGridCategoryDef[] = [
  {
    id: 'INCOME',
    gridLabel: 'Category: ਆਮਦਨ',
    printLabel: 'INCOME',
    totalLabelPa: 'ਆਮਦਨ ਜੋੜ',
  },
  {
    id: 'PL',
    gridLabel: 'Category: P/L',
    printLabel: 'P/L',
    totalLabelPa: 'ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋ',
  },
  {
    id: 'EXPENSE',
    gridLabel: 'Category: ਖਰਚ',
    printLabel: 'EXPENSE',
    totalLabelPa: 'ਜੋੜ',
  },
];

export const SGPC_GRID_HEADS: SgpcGridHeadDef[] = [
  // INCOME — 5 Heads
  {
    id: 'INC_H1',
    printSNo: 1,
    category: 'INCOME',
    titlePa: 'ਟਿਊਸ਼ਨ ਅਤੇ ਦਾਖਲਾ ਫੀਸ',
    titleEn: 'Tuition & Admission Fees – Fees collected from students',
    displayTitle: 'ਟਿਊਸ਼ਨ ਅਤੇ ਦਾਖਲਾ ਫੀਸ Tuition & Admission Fees – Fees collected from students',
  },
  {
    id: 'INC_H2',
    printSNo: 2,
    category: 'INCOME',
    titlePa: 'ਦਾਨ ਅਤੇ ਵਿੱਤੀ ਸਹਾਇਤਾ',
    titleEn: 'Donations & Endowments – from individuals, alumni, or organizations.',
    displayTitle: 'ਦਾਨ ਅਤੇ ਵਿੱਤੀ ਸਹਾਇਤਾ Donations & Endowments – from individuals, alumni, or organizations.',
  },
  {
    id: 'INC_H3',
    printSNo: 3,
    category: 'INCOME',
    titlePa: 'ਟ੍ਰਾਂਸਪੋਰਟ ਫੀਸ',
    titleEn: 'Transport Fees – for bus or transport services.',
    displayTitle: 'ਟ੍ਰਾਂਸਪੋਰਟ ਫੀਸ Transport Fees – for bus or transport services.',
  },
  {
    id: 'INC_H4',
    printSNo: 4,
    category: 'INCOME',
    titlePa: 'ਸਟੇਸ਼ਨਰੀ, ਵਰਦੀਆਂ ਅਤੇ ਹੋਰ ਗਤੀਵਿਧੀਆਂ ਤੋਂ ਆਮਦਨ',
    titleEn: 'Income from Stationery, uniforms, and other activities.',
    displayTitle: 'ਸਟੇਸ਼ਨਰੀ, ਵਰਦੀਆਂ ਅਤੇ ਹੋਰ ਗਤੀਵਿਧੀਆਂ ਤੋਂ ਆਮਦਨ Income from Stationery, uniforms, and other activities.',
  },
  {
    id: 'INC_H5',
    printSNo: 5,
    category: 'INCOME',
    titlePa: 'ਬੈਂਕਾਂ ਤੋਂ ਵਿਆਜ (ਬਚਤ ਅਤੇ FDR)',
    titleEn: 'from fixed deposits or savings.',
    displayTitle: 'ਬੈਂਕਾਂ ਤੋਂ ਵਿਆਜ (ਬਚਤ ਅਤੇ FDR)- from fixed deposits or savings.',
  },

  // P/L (SGPC Financial Assistance) — 4 Heads
  {
    id: 'PL_H1',
    printSNo: 1,
    category: 'PL',
    titlePa: 'ਵਿੱਤੀ ਸਹਾਇਤਾ ਤਨਖਾਹਾਂ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਦੇ ਫੰਡਾਂ ਵਿਚੋਂ',
    titleEn: 'SGPC Financial Assistance – Staff Salaries',
    displayTitle: 'ਵਿੱਤੀ ਸਹਾਇਤਾ ਤਨਖਾਹਾਂ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਦੇ ਫੰਡਾਂ ਵਿਚੋਂ',
  },
  {
    id: 'PL_H2',
    printSNo: 2,
    category: 'PL',
    titlePa: 'ਸਹਾਇਤਾ ਨਵੀਨੀਕਰਨ ਅਤੇ ਇੰਫਰਾਸਟ੍ਰੱਕਚਰ ਵਾਸਤੇ',
    titleEn: 'SGPC Assistance – Renovation & Infrastructure',
    displayTitle: 'ਸਹਾਇਤਾ ਨਵੀਨੀਕਰਨ ਅਤੇ ਇੰਫਰਾਸਟ੍ਰੱਕਚਰ ਵਾਸਤੇ',
  },
  {
    id: 'PL_H3',
    printSNo: 3,
    category: 'PL',
    titlePa: 'ਸਹਾਇਤਾ ਇਮਾਰਤਾਂ ਦੀ ਸਾਂਭ-ਸੰਭਾਲ ਅਤੇ ਰੰਗ ਰੋਗਨ ਵਾਸਤੇ',
    titleEn: 'SGPC Assistance – Building Maintenance & Painting',
    displayTitle: 'ਸਹਾਇਤਾ ਇਮਾਰਤਾਂ ਦੀ ਸਾਂਭ-ਸੰਭਾਲ ਅਤੇ ਰੰਗ ਰੋਗਨ ਵਾਸਤੇ',
  },
  {
    id: 'PL_H4',
    printSNo: 4,
    category: 'PL',
    titlePa: 'ਸਹਾਇਤਾ ਨਵੀਆਂ ਇਮਾਰਤਾਂ ਅਤੇ ਤਰੱਕੀ ਇਮਾਰਤਾਂ',
    titleEn: 'SGPC Assistance – New Buildings & Development',
    displayTitle: 'ਸਹਾਇਤਾ ਨਵੀਆਂ ਇਮਾਰਤਾਂ ਅਤੇ ਤਰੱਕੀ ਇਮਾਰਤਾਂ',
  },

  // EXPENSE — 19 Heads
  {
    id: 'EXP_H1',
    printSNo: 1,
    category: 'EXPENSE',
    titlePa: 'ਤਨਖਾਹਾਂ (ਅਨਏਡਿਡ ਸਟਾਫ)',
    titleEn: 'Management staff Salaries & Wages',
    displayTitle: 'ਤਨਖਾਹਾਂ (ਅਨਏਡਿਡ ਸਟਾਫ) Management staff Salaries & Wages',
  },
  {
    id: 'EXP_H2',
    printSNo: 2,
    category: 'EXPENSE',
    titlePa: 'ਇਮਾਰਤਾਂ/ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਅਤੇ ਰੱਖ-ਰਖਾਅ ਦੇ ਖਰਚੇ',
    titleEn: 'Infrastructure & Maintenance – for building repairs',
    displayTitle: 'ਇਮਾਰਤਾਂ/ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਅਤੇ ਰੱਖ-ਰਖਾਅ ਦੇ ਖਰਚੇ Infrastructure & Maintenance – for building repairs',
  },
  {
    id: 'EXP_H3',
    printSNo: 3,
    category: 'EXPENSE',
    titlePa: 'ਫਰਨੀਚਰ ਅਤੇ ਫਿਕਸਚਰ',
    titleEn: 'Furniture and Fixtures',
    displayTitle: 'ਫਰਨੀਚਰ ਅਤੇ ਫਿਕਸਚਰ Furniture and Fixtures',
  },
  {
    id: 'EXP_H4',
    printSNo: 4,
    category: 'EXPENSE',
    titlePa: 'ਆਈ.ਟੀ. ਅਤੇ ਡਿਜੀਟਲ ਲਰਨਿੰਗ',
    titleEn: 'IT & Digital Learning – computers, software and online learning',
    displayTitle: 'ਆਈ.ਟੀ. ਅਤੇ ਡਿਜੀਟਲ ਲਰਨਿੰਗ IT & Digital Learning – computers, software and online learning',
  },
  {
    id: 'EXP_H5',
    printSNo: 5,
    category: 'EXPENSE',
    titlePa: 'PSEB/CBSE/ਯੂਨੀਵਰਸਿਟੀ ਪ੍ਰੀਖਿਆ ਫੀਸ',
    titleEn: 'Exam Fee Payable to University & Board',
    displayTitle: 'PSEB/CBSE/ਯੂਨੀਵਰਸਿਟੀ ਪ੍ਰੀਖਿਆ ਫੀਸ – Exam Fee Payable to University & Board',
  },
  {
    id: 'EXP_H6',
    printSNo: 6,
    category: 'EXPENSE',
    titlePa: 'ਆਵਾਜਾਈ ਅਤੇ ਵਾਹਨ',
    titleEn: 'Transport & Vehicles – Expenses on fuel, bus maintenance. tax/insurance etc',
    displayTitle: 'ਆਵਾਜਾਈ ਅਤੇ ਵਾਹਨ Transport & Vehicles – Expenses on fuel, bus maintenance. tax/insurance etc',
  },
  {
    id: 'EXP_H7',
    printSNo: 7,
    category: 'EXPENSE',
    titlePa: 'ਬਿਜਲੀ, ਪਾਣੀ ਅਤੇ ਇੰਟਰਨੈੱਟ',
    titleEn: 'Electricity, Water, & Internet – operational expenses for utilities.',
    displayTitle: 'ਬਿਜਲੀ, ਪਾਣੀ ਅਤੇ ਇੰਟਰਨੈੱਟ Electricity, Water, & Internet – operational expenses for utilities.',
  },
  {
    id: 'EXP_H8',
    printSNo: 8,
    category: 'EXPENSE',
    titlePa: 'ਖੇਡਾਂ, ਸੱਭਿਆਚਾਰਕ ਪ੍ਰੋਗਰਾਮਾਂ, ਅਤੇ ਵਿਦਿਅਕ ਗਤੀਵਿਧੀਆਂ',
    titleEn: 'sports, cultural programs, and field trips.',
    displayTitle: 'ਖੇਡਾਂ, ਸੱਭਿਆਚਾਰਕ ਪ੍ਰੋਗਰਾਮਾਂ, ਅਤੇ ਵਿਦਿਅਕ ਗਤੀਵਿਧੀਆਂ - sports, cultural programs, and field trips.',
  },
  {
    id: 'EXP_H9',
    printSNo: 9,
    category: 'EXPENSE',
    titlePa: 'ਸਕੂਲ ਜਾਂ ਕਾਲਜ ਦੀ ਪ੍ਰਾਈਵੇਟ ਸਕਿਉੁਰਟੀ',
    titleEn: 'Salaries for security personnel',
    displayTitle: 'ਸਕੂਲ ਜਾਂ ਕਾਲਜ ਦੀ ਪ੍ਰਾਈਵੇਟ ਸਕਿਉੁਰਟੀ– Salaries for security personnel',
  },
  {
    id: 'EXP_H10',
    printSNo: 10,
    category: 'EXPENSE',
    titlePa: 'ਅਧਿਆਪਕਾਂ ਅਤੇ ਸਟਾਫ ਲਈ ਸਿਖਲਾਈ ਅਤੇ ਵਰਕਸ਼ਾਪ',
    titleEn: 'Training and workshops for teachers and staff.',
    displayTitle: 'ਅਧਿਆਪਕਾਂ ਅਤੇ ਸਟਾਫ ਲਈ ਸਿਖਲਾਈ ਅਤੇ ਵਰਕਸ਼ਾਪ – Training and workshops for teachers and staff.',
  },
  {
    id: 'EXP_H11',
    printSNo: 11,
    category: 'EXPENSE',
    titlePa: 'ਕੇਨਟੈਂਜੈਂਸੀ, ਸੰਚਾਲਨ ਖਰਚੇ, ਜਾਂ ਪ੍ਰਬੰਧਕੀ ਖਰਚੇ',
    titleEn: 'Contingency funds or administrative costs.',
    displayTitle: 'ਕੇਨਟੈਂਜੈਂਸੀ, ਸੰਚਾਲਨ ਖਰਚੇ, ਜਾਂ ਪ੍ਰਬੰਧਕੀ ਖਰਚੇ– Contingency funds or administrative costs.',
  },
  {
    id: 'EXP_H12',
    printSNo: 12,
    category: 'EXPENSE',
    titlePa: 'ਲਾਇਬ੍ਰੇਰੀ ਦੀਆਂ ਕਿਤਾਬਾਂ',
    titleEn: 'Library Books',
    displayTitle: 'ਲਾਇਬ੍ਰੇਰੀ ਦੀਆਂ ਕਿਤਾਬਾਂ Library Books',
  },
  {
    id: 'EXP_H13',
    printSNo: 13,
    category: 'EXPENSE',
    titlePa: 'ਲਾਇਬ੍ਰੇਰੀ ਰੀਡਿੰਗ ਰੂਮ ਅਤੇ ਅਖਬਾਰ/ਰਸਾਲੇ',
    titleEn: 'Library Reading Room, Newspaper/Magazines.',
    displayTitle: 'ਲਾਇਬ੍ਰੇਰੀ ਰੀਡਿੰਗ ਰੂਮ ਅਤੇ ਅਖਬਾਰ/ਰਸਾਲੇ..Library Reading Room, Newspaper/Magazines.',
  },
  {
    id: 'EXP_H14',
    printSNo: 14,
    category: 'EXPENSE',
    titlePa: 'ਇਸ਼ਤਿਹਾਰਬਾਜ਼ੀ (Advertisement)',
    titleEn: 'Advertisement',
    displayTitle: 'ਇਸ਼ਤਿਹਾਰਬਾਜ਼ੀ (Advertisement)',
  },
  {
    id: 'EXP_H15',
    printSNo: 15,
    category: 'EXPENSE',
    titlePa: 'ਯੂਨੀਵਰਸਿਟੀ/ਬੋਰਡ ਦੀ ਮਾਨਤਾ ਅਤੇ ਨਿਰੀਖਣ ਦੇ ਖਰਚੇ',
    titleEn: 'Affiliation and Inspection expenses',
    displayTitle: 'ਯੂਨੀਵਰਸਿਟੀ/ਬੋਰਡ ਦੀ ਮਾਨਤਾ ਅਤੇ ਨਿਰੀਖਣ ਦੇ ਖਰਚੇ (Affiliation and Inspection expenses)',
  },
  {
    id: 'EXP_H16',
    printSNo: 16,
    category: 'EXPENSE',
    titlePa: 'ਡਾਇਰੈਕਟੋਰੇਟ ਆਫ ਐਜੂਕੇਸ਼ਨ ਫੰਡ',
    titleEn: 'Directorate of Education Fund',
    displayTitle: 'ਡਾਇਰੈਕਟੋਰੇਟ ਆਫ ਐਜੂਕੇਸ਼ਨ ਫੰਡ',
  },
  {
    id: 'EXP_H17',
    printSNo: 17,
    category: 'EXPENSE',
    titlePa: 'ਗ੍ਰੈਚੁਇਟੀ ਫੰਡ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)',
    titleEn: 'Gratuity Fund (SGPC)',
    displayTitle: 'ਗ੍ਰੈਚੁਇਟੀ ਫੰਡ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)',
  },
  {
    id: 'EXP_H18',
    printSNo: 18,
    category: 'EXPENSE',
    titlePa: 'ਪਿਛਲੇ ਸਾਲ ਦੀਆਂ ਤਨਖਾਹਾਂ ਦੀ ਅਦਾਇਗੀ',
    titleEn: 'Previous Year Salary Arrears',
    displayTitle: 'ਪਿਛਲੇ ਸਾਲ ਦੀਆਂ ਤਨਖਾਹਾਂ ਦੀ ਅਦਾਇਗੀ',
  },
  {
    id: 'EXP_H19',
    printSNo: 19,
    category: 'EXPENSE',
    titlePa: 'ਰਿਜ਼ਰਵ ਫੰਡ',
    titleEn: 'Reserve Fund',
    displayTitle: 'ਰਿਜ਼ਰਵ ਫੰਡ',
  },
];

export const SGPC_GRID_SUBHEADS: SgpcGridSubheadDef[] = [
  // INCOME (12)
  { id: 'INC_01', printSNo: 1, category: 'INCOME', headId: 'INC_H1', namePa: 'ਸਲਾਨਾ ਫੀਸ', nameEn: 'Annual Fee' },
  { id: 'INC_02', printSNo: 2, category: 'INCOME', headId: 'INC_H1', namePa: 'ਦਾਖਲਾ ਫੀਸ', nameEn: 'Admission Fee' },
  { id: 'INC_03', printSNo: 3, category: 'INCOME', headId: 'INC_H1', namePa: 'ਟਿਉਸ਼ਨ ਫੀਸ', nameEn: 'Tuition Fee' },
  { id: 'INC_04', printSNo: 4, category: 'INCOME', headId: 'INC_H1', namePa: 'ਪਿਛਲੇ ਸਾਲ ਦੀ ਬਕਾਇਆ ਫੀਸ/ਫੰਡ', nameEn: 'Previous Year Fee/Fund Arrears' },
  { id: 'INC_05', printSNo: 5, category: 'INCOME', headId: 'INC_H2', namePa: 'ਦਾਨ ਰਾਸ਼ੀ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਜਨਰਲ ਫੰਡ )', nameEn: 'Donation Cash (SGPC General Fund)' },
  { id: 'INC_06', printSNo: 6, category: 'INCOME', headId: 'INC_H2', namePa: 'ਦਾਨ (ਵਸਤੂਆਂ ਦਾ ਮੁੱਲ)', nameEn: 'Donation in Kind (Asset Value)' },
  { id: 'INC_07', printSNo: 7, category: 'INCOME', headId: 'INC_H3', namePa: 'ਪ੍ਰਾਇਵੇਟ ਬੱਸ ਕਿਰਾਇਆ', nameEn: 'Private Bus Fare' },
  { id: 'INC_08', printSNo: 8, category: 'INCOME', headId: 'INC_H4', namePa: 'ਸਟੇਸ਼ਨਰੀ ਕਾਪੀਆਂ/ਕਿਤਾਬਾਂ ਦੀ ਵਿਕਰੀ', nameEn: 'Stationery / Notebooks / Books Sale' },
  { id: 'INC_09', printSNo: 9, category: 'INCOME', headId: 'INC_H4', namePa: 'ਰੱਦੀ ਅਤੇ ਹੋਰ ਸਕ੍ਰੈਪ ਦੀ ਵਿਕਰੀ', nameEn: 'Scrap & Waste Sale' },
  { id: 'INC_10', printSNo: 10, category: 'INCOME', headId: 'INC_H4', namePa: 'ਹੋਰ ਸੋਮਿਆਂ ਤੋਂ ਆਮਦਨ', nameEn: 'Income from Other Sources' },
  { id: 'INC_11', printSNo: 11, category: 'INCOME', headId: 'INC_H4', namePa: 'ਫੋਟੋ ਸਟੇਟ ਜਾਂ ਸਟੇਸ਼ਨਰੀ ਤੋਂ ਆਮਦਨ', nameEn: 'Photostat / Stationery Income' },
  { id: 'INC_12', printSNo: 12, category: 'INCOME', headId: 'INC_H5', namePa: 'ਸੇਵਿੰਗ ਬੈਂਕ ਖਾਤੇ ਦਾ ਵਿਆਜ਼', nameEn: 'Savings Bank Interest' },

  // P/L (4)
  { id: 'PL_01', printSNo: 1, category: 'PL', headId: 'PL_H1', namePa: 'ਵਿੱਤੀ ਸਹਾਇਤਾ ਤਨਖਾਹਾਂ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਦੇ ਫੰਡਾਂ ਵਿਚੋਂ', nameEn: 'Financial Assistance – Salaries (SGPC Funds)' },
  { id: 'PL_02', printSNo: 2, category: 'PL', headId: 'PL_H2', namePa: 'ਸਹਾਇਤਾ ਨਵੀਨੀਕਰਨ ਅਤੇ ਇੰਫਰਾਸਟ੍ਰੱਕਚਰ ਵਾਸਤੇ', nameEn: 'Assistance – Renovation & Infrastructure' },
  { id: 'PL_03', printSNo: 3, category: 'PL', headId: 'PL_H3', namePa: 'ਸਹਾਇਤਾ ਇਮਾਰਤਾਂ ਦੀ ਸਾਂਭ-ਸੰਭਾਲ ਅਤੇ ਰੰਗ ਰੋਗਨ ਵਾਸਤੇ', nameEn: 'Assistance – Building Maintenance & Painting' },
  { id: 'PL_04', printSNo: 4, category: 'PL', headId: 'PL_H4', namePa: 'ਸਹਾਇਤਾ ਨਵੀਆਂ ਇਮਾਰਤਾਂ ਅਤੇ ਤਰੱਕੀ ਇਮਾਰਤਾਂ', nameEn: 'Assistance – New Buildings & Development' },

  // EXPENSE (61) — Exact CreateGrid head grouping & PrintBudgetReport printSNo (1–61)
  // EXP_H1: Salaries (2)
  { id: 'EXP_01', printSNo: 1, category: 'EXPENSE', headId: 'EXP_H1', namePa: 'ਤਨਖਾਹ ਟੀਚਿੰਗ ਸਟਾਫ (ਅਨਕਵਰਡ ਸਟਾਫ)', nameEn: 'Teaching Staff Salary (Uncovered)' },
  { id: 'EXP_02', printSNo: 2, category: 'EXPENSE', headId: 'EXP_H1', namePa: 'ਤਨਖਾਹ ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ (ਅਨਕਵਰਡ ਸਟਾਫ)', nameEn: 'Non-Teaching Staff Salary (Uncovered)' },

  // EXP_H2: Infrastructure & Maintenance (4)
  { id: 'EXP_03', printSNo: 3, category: 'EXPENSE', headId: 'EXP_H2', namePa: 'ਨਵੀਂ ਇਮਾਰਤ ਉਸਾਰੀ/ਰੈਨੋਵੇਸ਼ਨ/ਹੋਸਟਲ', nameEn: 'New Building / Renovation / Hostel' },
  { id: 'EXP_04', printSNo: 4, category: 'EXPENSE', headId: 'EXP_H2', namePa: 'ਵੱਖ-ਵੱਖ ਲੇਬਜ਼ ਦਾ ਖਰਚਾ/ ਨਵੇਂ ਉਪਕਰਣ', nameEn: 'Lab Expenses / New Equipment' },
  { id: 'EXP_05', printSNo: 5, category: 'EXPENSE', headId: 'EXP_H2', namePa: 'ਇਮਾਰਤ ਰਿਪੇਅਰ/ ਐਕਸਟੈਂਸ਼ਨ', nameEn: 'Building Repair / Extension' },
  { id: 'EXP_59', printSNo: 59, category: 'EXPENSE', headId: 'EXP_H2', namePa: 'ਮੁਰੰਮਤ (ਸੈਨੀਟੇਸ਼ਨ, ਹਾਰਡਵੇਅਰ ਆਦਿ)', nameEn: 'Repair (Sanitation, Hardware, etc.)' },

  // EXP_H3: Furniture and Fixtures (7)
  { id: 'EXP_06', printSNo: 6, category: 'EXPENSE', headId: 'EXP_H3', namePa: 'ਫਰਨੀਚਰ ਤੇ ਫਿਕਸਚਰ/ਪਲੇਅ ਸਟੇਸ਼ਨ/ਖਿਡੋਣੇ ਖਰਚ', nameEn: 'Furniture, Fixtures / Play Station / Toys' },
  { id: 'EXP_07', printSNo: 7, category: 'EXPENSE', headId: 'EXP_H3', namePa: 'ਸਮਾਰਟ ਕਲਾਸ ਰੂਮ/ਸਮਾਰਟ ਅੇਲ.ਈ.ਡੀ. ਆਦਿ', nameEn: 'Smart Classroom / Smart LED, etc.' },
  { id: 'EXP_08', printSNo: 8, category: 'EXPENSE', headId: 'EXP_H3', namePa: 'ਸੰਗੀਤ ਅਤੇ ਬੈਂਡ ਸਾਜੋ ਸਾਮਾਨ ਆਦਿ', nameEn: 'Music & Band Equipment' },
  { id: 'EXP_09', printSNo: 9, category: 'EXPENSE', headId: 'EXP_H3', namePa: 'ਬਿਜਲੀ ਉਪਕਰਣ ਖ੍ਰੀਦ', nameEn: 'Electrical Equipment Purchase' },
  { id: 'EXP_10', printSNo: 10, category: 'EXPENSE', headId: 'EXP_H3', namePa: 'ਹਾਰਡਵੇਅਰ/ ਸੈਨੀਟੇਸ਼ਨ ਖ੍ਰੀਦ', nameEn: 'Hardware / Sanitation Purchase' },
  { id: 'EXP_11', printSNo: 11, category: 'EXPENSE', headId: 'EXP_H3', namePa: 'ਡਿਜਿਟਲ/ ਸੀ.ਸੀ.ਟੀ.ਵੀ ਕੈਮਰੇ/ ਇਸ ਨਾਲ ਸਬੰਧਤ ਸਾਮਾਨ', nameEn: 'Digital / CCTV Cameras & Accessories' },
  { id: 'EXP_54', printSNo: 54, category: 'EXPENSE', headId: 'EXP_H3', namePa: 'ਫਰਨੀਚਰ ਰਿਪੇਅਰ', nameEn: 'Furniture Repair' },

  // EXP_H4: IT & Digital Learning (3)
  { id: 'EXP_12', printSNo: 12, category: 'EXPENSE', headId: 'EXP_H4', namePa: 'ਕੰਪਿਉਟਰ ਅਤੇ ਪ੍ਰਿੰਟਰ ਆਦਿ', nameEn: 'Computers & Printers' },
  { id: 'EXP_13', printSNo: 13, category: 'EXPENSE', headId: 'EXP_H4', namePa: 'ਕੰਪਿਉਟਰ ਹਾਰਡਵੇਆਰ ਅਤੇ ਸੋਫਟਵੇਅਰ ਖ੍ਰੀਦ', nameEn: 'Computer Hardware & Software Purchase' },
  { id: 'EXP_60', printSNo: 60, category: 'EXPENSE', headId: 'EXP_H4', namePa: 'ਸਮਾਰਟ ਕਲਾਸਰੂਮ/ਕੰਪਿਊਟਰ ਦੀ ਮੁਰੰਮਤ', nameEn: 'Smart Classroom / Computer Repair' },

  // EXP_H5: Exam Fee (2)
  { id: 'EXP_14', printSNo: 14, category: 'EXPENSE', headId: 'EXP_H5', namePa: 'ਪ੍ਰੀਖਿਆਂ ਸਾਖਾਂ ਪ੍ਰਿੰਟਿੰਗ ਸਟੇਸ਼ਨਰੀ', nameEn: 'Exam Branch Printing & Stationery' },
  { id: 'EXP_15', printSNo: 15, category: 'EXPENSE', headId: 'EXP_H5', namePa: 'ਹੋਰ ਯੂਨੀਵਰਸਿਟੀ ਫੀਸ', nameEn: 'Other University Fees' },

  // EXP_H6: Transport & Vehicles (5)
  { id: 'EXP_16', printSNo: 16, category: 'EXPENSE', headId: 'EXP_H6', namePa: 'ਪ੍ਰਾਇਵੇਟ ਬੱਸਾਂ ਦਾ ਖਰਚਾ/ਠੇਕਾ', nameEn: 'Private Buses Expense / Contract' },
  { id: 'EXP_17', printSNo: 17, category: 'EXPENSE', headId: 'EXP_H6', namePa: 'ਕਾਲਜ/ਸਕੂਲ ਬੱਸ ਦਾ ਡੀਜ਼ਲ ਖਰਚ', nameEn: 'Bus Diesel Expense' },
  { id: 'EXP_18', printSNo: 18, category: 'EXPENSE', headId: 'EXP_H6', namePa: 'ਕਾਲਜ/ਸਕੂਲ ਬੱਸ/ਕਾਰ ਦੀ ਰਿਪੇਅਰ ਆਦਿ ਖਰਚ', nameEn: 'Bus / Car Repair Expense' },
  { id: 'EXP_19', printSNo: 19, category: 'EXPENSE', headId: 'EXP_H6', namePa: 'ਕਾਲਜ/ਸਕੂਲ ਬੱਸ ਦਾ ਟੈਕਸ,ਬੀਮਾ,ਪਰਮਿਟ ਆਦਿ ਖਰਚ', nameEn: 'Bus Tax, Insurance, Permit' },
  { id: 'EXP_20', printSNo: 20, category: 'EXPENSE', headId: 'EXP_H6', namePa: 'ਬੱਸਾਂ ਦਾ ਹੋਰ ਖਰਚਾ', nameEn: 'Other Bus Expenses' },

  // EXP_H7: Utilities (4)
  { id: 'EXP_21', printSNo: 21, category: 'EXPENSE', headId: 'EXP_H7', namePa: 'ਬਿਲ ਬਿਜਲੀ', nameEn: 'Electricity Bill' },
  { id: 'EXP_22', printSNo: 22, category: 'EXPENSE', headId: 'EXP_H7', namePa: 'ਬਿਲ ਪਾਣੀ, ਪਾਣੀ ਦੀਆਂ ਸਹੂਲਤਾਂ ਦਾ ਖਰਚ', nameEn: 'Water Bill & Water Facilities' },
  { id: 'EXP_23', printSNo: 23, category: 'EXPENSE', headId: 'EXP_H7', namePa: 'ਬਿਲ ਇੰਟਰਨੈੱਟ.ਟੈਲੀਫੋਨ', nameEn: 'Internet & Telephone Bill' },
  { id: 'EXP_53', printSNo: 53, category: 'EXPENSE', headId: 'EXP_H7', namePa: 'ਜਰਨੇਟਰ (diesel & repairs)', nameEn: 'Generator (Diesel & Repairs)' },

  // EXP_H8: Sports & Cultural (3)
  { id: 'EXP_24', printSNo: 24, category: 'EXPENSE', headId: 'EXP_H8', namePa: 'ਧਾਰਮਿਕ/ਸਲਾਨਾ ਸਮਾਗਮ', nameEn: 'Religious / Annual Functions' },
  { id: 'EXP_25', printSNo: 25, category: 'EXPENSE', headId: 'EXP_H8', namePa: 'ਕਾਲਜ/ਸਕੂਲ ਖੇਡ ਸਮਾਗਮ', nameEn: 'Sports Functions' },
  { id: 'EXP_26', printSNo: 26, category: 'EXPENSE', headId: 'EXP_H8', namePa: 'ਖੇਡਾਂ ਦਾ ਸਮਾਨ ਅਤੇ ਹੋਰ ਖਰਚ', nameEn: 'Sports Equipment & Other Expenses' },

  // EXP_H9: Private Security (1)
  { id: 'EXP_27', printSNo: 27, category: 'EXPENSE', headId: 'EXP_H9', namePa: 'ਸਕੂਲ ਜਾਂ ਕਾਲਜ ਦੀ ਪ੍ਰਾਈਵੇਟ ਸਕਿਉੁਰਟੀ', nameEn: 'Private Security Services' },

  // EXP_H10: Staff Training (1)
  { id: 'EXP_28', printSNo: 28, category: 'EXPENSE', headId: 'EXP_H10', namePa: 'ਅਧਿਆਪਕ ਟਰੇਨਿੰਗ ਅਤੇ ਵੈਲਫੇਅਰ ਖਰਚ', nameEn: 'Teacher Training & Welfare' },

  // EXP_H11: Contingency & Administrative (17)
  { id: 'EXP_30', printSNo: 30, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਵਿਦਿਆਰਥੀਆ ਦੀ ਟ੍ਰੇਨਿੰਗ, workshop ਅਤੇ ਪਲੇਸਮੈਂਟ ਦੇ ਖਰਚੇ', nameEn: 'Student Training, Workshop & Placement' },
  { id: 'EXP_31', printSNo: 31, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਪ੍ਰਿਟਿੰਗ ਅਤੇ ਸਟੇਸ਼ਨਰੀ ਆਦਿ ਦਾ ਖਰਚ', nameEn: 'Printing & Stationery' },
  { id: 'EXP_32', printSNo: 32, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਗਾਰਡਨਿੰਗ ਅਤੇ ਬਾਗਬਾਨੀ ਸਾਂਭ-ਸੰਭਾਲ', nameEn: 'Gardening & Horticulture Maintenance' },
  { id: 'EXP_33', printSNo: 33, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਬੈਂਕ ਖਰਚੇ ਆਦਿ', nameEn: 'Bank Charges' },
  { id: 'EXP_34', printSNo: 34, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਸਫਰ ਖਰਚ', nameEn: 'Travelling Expenses' },
  { id: 'EXP_35', printSNo: 35, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਇੰਟਰਨਲ ਆਡਿਟ ਫੀਸ', nameEn: 'Internal Audit Fee' },
  { id: 'EXP_36', printSNo: 36, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਆਡਿਟ ਫੀਸ, ਐਨ.ਓ.ਸੀ. ਸਰਟੀਫਿਕੇਟ', nameEn: 'Audit Fee & NOC Certificate' },
  { id: 'EXP_37', printSNo: 37, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਪ੍ਰੋਹਣਾਚਾਰੀ ਖਰਚ', nameEn: 'Hospitality Expenses' },
  { id: 'EXP_38', printSNo: 38, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਕਲੀਨਿੰਗ (ਸਾਫ-ਸਫਾਈ) ਖਰਚ', nameEn: 'Cleaning & Sanitation' },
  { id: 'EXP_39', printSNo: 39, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਮਿਊਜਿਕ ਵਿਭਾਗ', nameEn: 'Music Department' },
  { id: 'EXP_40', printSNo: 40, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਫਿਜਿਕਸ ਵਿਭਾਗ', nameEn: 'Physics Department' },
  { id: 'EXP_41', printSNo: 41, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਮਾਣ ਭੱਤਾ', nameEn: 'Honorarium' },
  { id: 'EXP_42', printSNo: 42, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਕਾਲਜ ਬਿਲਡਿੰਗ ਸੇਫਟੀ', nameEn: 'Building Safety' },
  { id: 'EXP_55', printSNo: 55, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਡਾਕ ਖਰਚ', nameEn: 'Postage Expenses' },
  { id: 'EXP_57', printSNo: 57, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਬਿਲਡਿੰਗ ਸੇਫਟੀ ਫਾਇਰ ਸੇਫਟੀ ਉਪਕਰਨ ਅਤੇ ਫੀਸਾਂ', nameEn: 'Fire Safety Equipment & Fees' },
  { id: 'EXP_58', printSNo: 58, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਮੁਢਲੀ ਡਾਕਟਰੀ ਸਹਾਇਤਾ', nameEn: 'First Aid / Medical Support' },
  { id: 'EXP_61', printSNo: 61, category: 'EXPENSE', headId: 'EXP_H11', namePa: 'ਮੁਰੰਮਤ ਅਤੇ ਦੇਖ-ਰੇਖ', nameEn: 'Repair & Maintenance' },

  // EXP_H12: Library Books (1)
  { id: 'EXP_43', printSNo: 43, category: 'EXPENSE', headId: 'EXP_H12', namePa: 'ਵਿਸ਼ੇ ਵਾਰ ਕਿਤਾਬਾਂ', nameEn: 'Subject-wise Books' },

  // EXP_H13: Library Reading Room (1)
  { id: 'EXP_44', printSNo: 44, category: 'EXPENSE', headId: 'EXP_H13', namePa: 'ਕਿਤਾਬਾਂ', nameEn: 'Reading Room Newspapers / Magazines / Books' },

  // EXP_H14: Advertisement (3)
  { id: 'EXP_45', printSNo: 45, category: 'EXPENSE', headId: 'EXP_H14', namePa: 'ਵਿਗਿਆਪਨ', nameEn: 'Advertisement' },
  { id: 'EXP_46', printSNo: 46, category: 'EXPENSE', headId: 'EXP_H14', namePa: 'ਸੋਸ਼ਲ ਮੀਡਿਆ ਆਦਿ ਵਿਗਿਆਪਨ', nameEn: 'Social Media Advertisement' },
  { id: 'EXP_47', printSNo: 47, category: 'EXPENSE', headId: 'EXP_H14', namePa: 'ਪ੍ਰਾਸਪੈਕਟਸ ਅਤੇ ਆਈ ਕਾਰਡ', nameEn: 'Prospectus & ID Cards' },

  // EXP_H15: Affiliation & Inspection (3)
  { id: 'EXP_48', printSNo: 48, category: 'EXPENSE', headId: 'EXP_H15', namePa: 'ਲੀਜ਼ ਦੀ ਅਦਾਇਗੀ', nameEn: 'Lease Payment' },
  { id: 'EXP_49', printSNo: 49, category: 'EXPENSE', headId: 'EXP_H15', namePa: 'ਯੂਨੀਵਰਸਿਟੀ / ਬੋਰਡ ਨਾਲ ਸਬੰਧਤ ਖਰਚੇ (ਐਫੀਲੇਸਨ ਆਦਿ)', nameEn: 'University / Board Affiliation Expenses' },
  { id: 'EXP_50', printSNo: 50, category: 'EXPENSE', headId: 'EXP_H15', namePa: 'ਪੰਜਾਬ ਸਕੂਲ ਸਿਖਿਆ ਬੋਰਡ ਦੀ ਫੀਸ', nameEn: 'PSEB Fees' },

  // EXP_H16: Directorate of Education Fund (1)
  { id: 'EXP_51', printSNo: 51, category: 'EXPENSE', headId: 'EXP_H16', namePa: 'ਡਾਇਰੈਕਟੋਰੇਟ ਆਫ ਐਜੂਕੇਸ਼ਨ ਫੰਡ', nameEn: 'Directorate of Education Fund' },

  // EXP_H17: Gratuity Fund (1)
  { id: 'EXP_52', printSNo: 52, category: 'EXPENSE', headId: 'EXP_H17', namePa: 'ਗ੍ਰੈਚੁਇਟੀ ਫੰਡ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)', nameEn: 'Gratuity Fund (SGPC)' },

  // EXP_H18: Previous Year Salaries (1)
  { id: 'EXP_56', printSNo: 56, category: 'EXPENSE', headId: 'EXP_H18', namePa: 'ਪਿਛਲੇ ਸਾਲ ਦੀਆਂ ਤਨਖਾਹਾਂ ਦੀ ਅਦਾਇਗੀ', nameEn: 'Previous Year Salary Payment' },

  // EXP_H19: Reserve Fund (1)
  { id: 'EXP_29', printSNo: 29, category: 'EXPENSE', headId: 'EXP_H19', namePa: 'ਰਿਜ਼ਰਵ ਫੰਡ', nameEn: 'Reserve Fund' },
];

export function emptySgpcGridValues(): SgpcGridValues {
  return {
    y1: 0,
    y2: 0,
    prevQ4: 0,
    y3: 0,
    q1: 0,
    q2: 0,
    q3: 0,
    q4: 0,
    approved: 0,
    demandNext: 0,
  };
}

export function emptyComputedColumns(): SgpcGridComputedColumns {
  return {
    ...emptySgpcGridValues(),
    q123: 0,
    fyTotal: 0,
  };
}

export function createBlankSgpcBudgetGrid(financialYearStart = 2026): SgpcOfficialGridState {
  const entries: Record<string, SgpcGridValues> = {};
  for (const sub of SGPC_GRID_SUBHEADS) {
    entries[sub.id] = emptySgpcGridValues();
  }
  return {
    financialYearStart,
    entries,
  };
}

export function getSgpcGridYearLabels(fyStart: number): SgpcGridYearLabels {
  const fmtShort = (y: number) => `${y}-${String(y + 1).slice(-2)}`;
  return {
    fyStart,
    y1: fmtShort(fyStart - 3),
    y2: fmtShort(fyStart - 2),
    prevQ4: `${fmtShort(fyStart - 1)} (Q4)`,
    y3: fmtShort(fyStart - 1),
    currentFY: fmtShort(fyStart),
    demandFY: fmtShort(fyStart + 1),
    reportTitleFY: `${fyStart + 1}-${fyStart + 2}`,
  };
}

export function parseStartYearFromFY(financialYear?: string, fallback = 2026): number {
  if (!financialYear) return fallback;
  const match = String(financialYear).match(/(20\d{2})/);
  return match ? Number(match[1]) : fallback;
}

export function safeNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function computeSubheadColumns(values?: Partial<SgpcGridValues>): SgpcGridComputedColumns {
  const y1 = safeNum(values?.y1);
  const y2 = safeNum(values?.y2);
  const prevQ4 = safeNum(values?.prevQ4);
  const y3 = safeNum(values?.y3);
  const q1 = safeNum(values?.q1);
  const q2 = safeNum(values?.q2);
  const q3 = safeNum(values?.q3);
  const q4 = safeNum(values?.q4);
  const approved = safeNum(values?.approved);
  const demandNext = safeNum(values?.demandNext);
  const q123 = q1 + q2 + q3;
  const fyTotal = q123 + q4;
  return { y1, y2, prevQ4, y3, q1, q2, q3, q123, q4, fyTotal, approved, demandNext };
}

function addColumnsInto(target: SgpcGridComputedColumns, source: SgpcGridComputedColumns): void {
  for (const key of SGPC_GRID_NUMERIC_KEYS) {
    target[key] += source[key];
  }
  target.prevQ4 += source.prevQ4;
}

export interface SgpcGridBalanceReport {
  incomeTotal: SgpcGridComputedColumns;        // ਆਮਦਨ ਜੋੜ
  deficit: SgpcGridComputedColumns;            // ਘਾਟਾ = MAX(0, expenseTotal - incomeTotal)
  plTotal: SgpcGridComputedColumns;            // ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋ
  deficitAfterPL: SgpcGridComputedColumns;     // ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ = MAX(0, expenseTotal - incomeTotal - plTotal)
  incomeGrandTotal: SgpcGridComputedColumns;   // ਕੁੱਲ ਜੋੜ = incomeTotal + plTotal + deficitAfterPL
  expenseTotal: SgpcGridComputedColumns;       // ਜੋੜ
  surplus: SgpcGridComputedColumns;            // ਬੱਚਤ = MAX(0, incomeTotal + plTotal - expenseTotal)
  expenseGrandTotal: SgpcGridComputedColumns;  // ਕੁੱਲ ਜੋੜ = expenseTotal + surplus
  isBalancedAllColumns: boolean;
  headTotals: Record<string, SgpcGridComputedColumns>;
}

/**
 * Merge built-in 28 heads with any user-added custom heads.
 */
export function getMergedHeads(customHeads?: SgpcGridHeadDef[]): SgpcGridHeadDef[] {
  if (!customHeads || customHeads.length === 0) return SGPC_GRID_HEADS;
  return [...SGPC_GRID_HEADS, ...customHeads];
}

/**
 * Merge built-in 77 subheads with any user-added custom subheads.
 */
export function getMergedSubheads(customSubheads?: SgpcGridSubheadDef[]): SgpcGridSubheadDef[] {
  if (!customSubheads || customSubheads.length === 0) return SGPC_GRID_SUBHEADS;
  return [...SGPC_GRID_SUBHEADS, ...customSubheads];
}

export function addCustomHead(
  state: SgpcOfficialGridState,
  input: { category: SgpcGridCategoryId; titlePa: string; titleEn?: string }
): { state: SgpcOfficialGridState; head: SgpcGridHeadDef } {
  const titlePa = input.titlePa.trim();
  const titleEn = input.titleEn?.trim() || undefined;
  const allHeads = getMergedHeads(state.customHeads);
  const maxSNo = allHeads
    .filter((h) => h.category === input.category)
    .reduce((m, h) => Math.max(m, h.printSNo), 0);
  const prefix = input.category === 'INCOME' ? 'INC' : input.category === 'PL' ? 'PL' : 'EXP';
  const id = `${prefix}_CH_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
  const head: SgpcGridHeadDef = {
    id,
    printSNo: maxSNo + 1,
    category: input.category,
    titlePa,
    titleEn,
    displayTitle: titleEn ? `${titlePa} ${titleEn}` : titlePa,
    isCustom: true,
  };
  return {
    head,
    state: {
      ...state,
      customHeads: [...(state.customHeads || []), head],
    },
  };
}

export function removeCustomHead(
  state: SgpcOfficialGridState,
  headId: string
): SgpcOfficialGridState {
  // Never delete built-in official heads
  if (SGPC_GRID_HEADS.some((h) => h.id === headId)) return state;
  const remainingHeads = (state.customHeads || []).filter((h) => h.id !== headId);
  const removedSubIds = new Set(
    (state.customSubheads || []).filter((s) => s.headId === headId).map((s) => s.id)
  );
  const remainingSubs = (state.customSubheads || []).filter((s) => s.headId !== headId);
  const nextEntries = { ...state.entries };
  for (const id of removedSubIds) delete nextEntries[id];
  return {
    ...state,
    customHeads: remainingHeads,
    customSubheads: remainingSubs,
    entries: nextEntries,
  };
}

export function addCustomSubhead(
  state: SgpcOfficialGridState,
  input: { headId: string; namePa: string; nameEn?: string }
): { state: SgpcOfficialGridState; subhead: SgpcGridSubheadDef } {
  const allHeads = getMergedHeads(state.customHeads);
  const parentHead = allHeads.find((h) => h.id === input.headId);
  if (!parentHead) {
    throw new Error(`Parent head "${input.headId}" not found.`);
  }
  const allSubs = getMergedSubheads(state.customSubheads);
  const maxSNo = allSubs
    .filter((s) => s.category === parentHead.category)
    .reduce((m, s) => Math.max(m, s.printSNo), 0);
  const prefix = parentHead.category === 'INCOME' ? 'INC' : parentHead.category === 'PL' ? 'PL' : 'EXP';
  const id = `${prefix}_CS_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
  const subhead: SgpcGridSubheadDef = {
    id,
    printSNo: maxSNo + 1,
    category: parentHead.category,
    headId: parentHead.id,
    namePa: input.namePa.trim(),
    nameEn: input.nameEn?.trim() || undefined,
    isCustom: true,
  };
  return {
    subhead,
    state: {
      ...state,
      customSubheads: [...(state.customSubheads || []), subhead],
      entries: {
        ...state.entries,
        [subhead.id]: emptySgpcGridValues(),
      },
    },
  };
}

export function removeCustomSubhead(
  state: SgpcOfficialGridState,
  subheadId: string
): SgpcOfficialGridState {
  // Never delete built-in official subheads
  if (SGPC_GRID_SUBHEADS.some((s) => s.id === subheadId)) return state;
  const remainingSubs = (state.customSubheads || []).filter((s) => s.id !== subheadId);
  const nextEntries = { ...state.entries };
  delete nextEntries[subheadId];
  return {
    ...state,
    customSubheads: remainingSubs,
    entries: nextEntries,
  };
}

/**
 * Exact verified balancing engine from PrintBudgetReport & PrintBudgetReportSummary.
 * Supports built-in 28 heads / 77 subheads plus any custom heads / subheads.
 * Guarantees incomeGrandTotal === expenseGrandTotal across all 11 numeric columns.
 */
export function computeSgpcGridReport(
  entries: Record<string, SgpcGridValues>,
  customHeads?: SgpcGridHeadDef[],
  customSubheads?: SgpcGridSubheadDef[]
): SgpcGridBalanceReport {
  const incomeTotal = emptyComputedColumns();
  const plTotal = emptyComputedColumns();
  const expenseTotal = emptyComputedColumns();
  const headTotals: Record<string, SgpcGridComputedColumns> = {};

  const allHeads = getMergedHeads(customHeads);
  const allSubs = getMergedSubheads(customSubheads);

  for (const head of allHeads) {
    headTotals[head.id] = emptyComputedColumns();
  }

  for (const sub of allSubs) {
    const row = computeSubheadColumns(entries[sub.id]);
    if (!headTotals[sub.headId]) {
      headTotals[sub.headId] = emptyComputedColumns();
    }
    addColumnsInto(headTotals[sub.headId], row);
    if (sub.category === 'INCOME') addColumnsInto(incomeTotal, row);
    else if (sub.category === 'PL') addColumnsInto(plTotal, row);
    else addColumnsInto(expenseTotal, row);
  }

  const deficit = emptyComputedColumns();
  const deficitAfterPL = emptyComputedColumns();
  const incomeGrandTotal = emptyComputedColumns();
  const surplus = emptyComputedColumns();
  const expenseGrandTotal = emptyComputedColumns();

  let isBalancedAllColumns = true;

  for (const key of SGPC_GRID_NUMERIC_KEYS) {
    const inc = incomeTotal[key];
    const pl = plTotal[key];
    const exp = expenseTotal[key];
    const d = Math.max(0, exp - inc);
    const dAfter = Math.max(0, exp - inc - pl);
    const incGrand = inc + pl + dAfter;
    const surp = Math.max(0, inc + pl - exp);
    const expGrand = exp + surp;

    deficit[key] = d;
    deficitAfterPL[key] = dAfter;
    incomeGrandTotal[key] = incGrand;
    surplus[key] = surp;
    expenseGrandTotal[key] = expGrand;

    if (Math.abs(incGrand - expGrand) > 0.001) {
      isBalancedAllColumns = false;
    }
  }

  return {
    incomeTotal,
    deficit,
    plTotal,
    deficitAfterPL,
    incomeGrandTotal,
    expenseTotal,
    surplus,
    expenseGrandTotal,
    isBalancedAllColumns,
    headTotals,
  };
}

export interface SgpcGroupSummaryRow {
  head: SgpcGridHeadDef;
  subheadCount: number;
  totals: SgpcGridComputedColumns;
  sharePercent: number;       // % of parent category fyTotal
  varianceApproved: number;   // approved - fyTotal
  utilisationPercent: number; // fyTotal / approved * 100 (0 when approved === 0)
  growthPercent: number;      // (demandNext - fyTotal) / fyTotal * 100 (0 when fyTotal === 0)
}

export interface SgpcGroupSummaryCategory {
  category: SgpcGridCategoryDef;
  totals: SgpcGridComputedColumns;
  subheadCount: number;
  rows: SgpcGroupSummaryRow[];
}

export function computeGroupSummary(
  report: SgpcGridBalanceReport,
  customHeads?: SgpcGridHeadDef[],
  customSubheads?: SgpcGridSubheadDef[]
): SgpcGroupSummaryCategory[] {
  const allSubs = getMergedSubheads(customSubheads);
  const countByHead = new Map<string, number>();
  for (const sub of allSubs) {
    countByHead.set(sub.headId, (countByHead.get(sub.headId) || 0) + 1);
  }

  return SGPC_GRID_CATEGORIES.map((category) => {
    const catTotals =
      category.id === 'INCOME'
        ? report.incomeTotal
        : category.id === 'PL'
        ? report.plTotal
        : report.expenseTotal;
    const heads = getHeadsByCategory(category.id, customHeads);
    let subheadCount = 0;

    const rows: SgpcGroupSummaryRow[] = heads.map((head) => {
      const totals = report.headTotals[head.id] || emptyComputedColumns();
      const count = countByHead.get(head.id) || 0;
      subheadCount += count;
      const sharePercent =
        catTotals.fyTotal > 0 ? (totals.fyTotal / catTotals.fyTotal) * 100 : 0;
      const varianceApproved = totals.approved - totals.fyTotal;
      const utilisationPercent =
        totals.approved > 0 ? (totals.fyTotal / totals.approved) * 100 : 0;
      const growthPercent =
        totals.fyTotal > 0
          ? ((totals.demandNext - totals.fyTotal) / totals.fyTotal) * 100
          : 0;
      return {
        head,
        subheadCount: count,
        totals,
        sharePercent,
        varianceApproved,
        utilisationPercent,
        growthPercent,
      };
    });

    return {
      category,
      totals: catTotals,
      subheadCount,
      rows,
    };
  });
}

export function getSubheadsByCategorySortedForPrint(
  category: SgpcGridCategoryId,
  customSubheads?: SgpcGridSubheadDef[]
): SgpcGridSubheadDef[] {
  return getMergedSubheads(customSubheads)
    .filter((s) => s.category === category)
    .sort((a, b) => a.printSNo - b.printSNo);
}

export function getHeadsByCategory(
  category: SgpcGridCategoryId,
  customHeads?: SgpcGridHeadDef[]
): SgpcGridHeadDef[] {
  return getMergedHeads(customHeads)
    .filter((h) => h.category === category)
    .sort((a, b) => a.printSNo - b.printSNo);
}

export function formatGridDecimal(value: number): string {
  return safeNum(value).toFixed(2);
}

export function formatSummaryInteger(value: number): string {
  return Math.round(safeNum(value)).toLocaleString('en-IN');
}

export function formatPrintInteger(value: number, dashIfZero = false): string {
  const rounded = Math.round(safeNum(value));
  if (dashIfZero && rounded === 0) return '-';
  return String(rounded);
}

/**
 * Normalizes a saved grid object so every built-in and custom subhead has valid numeric keys.
 */
export function normalizeSgpcGridState(
  raw: Partial<SgpcOfficialGridState> | undefined,
  fallbackFyStart = 2026
): SgpcOfficialGridState {
  const base = createBlankSgpcBudgetGrid(
    raw?.financialYearStart && Number.isFinite(raw.financialYearStart)
      ? raw.financialYearStart
      : fallbackFyStart
  );
  const customHeads: SgpcGridHeadDef[] = Array.isArray(raw?.customHeads)
    ? raw!.customHeads
        .filter((h) => h && h.id && h.titlePa && !SGPC_GRID_HEADS.some((b) => b.id === h.id))
        .map((h) => ({ ...h, isCustom: true }))
    : [];
  const customSubheads: SgpcGridSubheadDef[] = Array.isArray(raw?.customSubheads)
    ? raw!.customSubheads
        .filter((s) => s && s.id && s.namePa && s.headId && !SGPC_GRID_SUBHEADS.some((b) => b.id === s.id))
        .map((s) => ({ ...s, isCustom: true }))
    : [];

  if (customHeads.length > 0) base.customHeads = customHeads;
  if (customSubheads.length > 0) base.customSubheads = customSubheads;

  const allSubs = getMergedSubheads(customSubheads);
  for (const sub of allSubs) {
    const existing = raw?.entries?.[sub.id];
    base.entries[sub.id] = existing
      ? {
          y1: safeNum(existing.y1),
          y2: safeNum(existing.y2),
          prevQ4: safeNum(existing.prevQ4),
          y3: safeNum(existing.y3),
          q1: safeNum(existing.q1),
          q2: safeNum(existing.q2),
          q3: safeNum(existing.q3),
          q4: safeNum(existing.q4),
          approved: safeNum(existing.approved),
          demandNext: safeNum(existing.demandNext),
        }
      : emptySgpcGridValues();
  }
  if (raw?.updatedAt) base.updatedAt = raw.updatedAt;
  if (raw?.sourceInstituteId) base.sourceInstituteId = raw.sourceInstituteId;
  return base;
}

/**
 * Hydrates a blank grid from an existing BudgetDocument's rows (best-effort Punjabi name match).
 */
export function hydrateGridFromBudgetHeads(
  heads: Array<{
    punjabiName?: string;
    historicalYears?: Record<string, number>;
    q1?: number;
    q2?: number;
    q3?: number;
    q4?: number;
    approvedAmount?: number;
    demandNextYear?: number;
  }>,
  fyStart: number
): SgpcOfficialGridState {
  const state = createBlankSgpcBudgetGrid(fyStart);
  const labels = getSgpcGridYearLabels(fyStart);
  const norm = (s?: string) => (s || '').replace(/\s+/g, '').replace(/[਼ੰਂ]/g, '').toLowerCase();

  for (const sub of SGPC_GRID_SUBHEADS) {
    const targetNorm = norm(sub.namePa);
    const match = heads.find((h) => {
      const hNorm = norm(h.punjabiName);
      return hNorm && (hNorm === targetNorm || hNorm.includes(targetNorm) || targetNorm.includes(hNorm));
    });
    if (match) {
      state.entries[sub.id] = {
        y1: safeNum(match.historicalYears?.[labels.y1]),
        y2: safeNum(match.historicalYears?.[labels.y2]),
        prevQ4: 0,
        y3: safeNum(match.historicalYears?.[labels.y3]),
        q1: safeNum(match.q1),
        q2: safeNum(match.q2),
        q3: safeNum(match.q3),
        q4: safeNum(match.q4),
        approved: safeNum(match.approvedAmount),
        demandNext: safeNum(match.demandNextYear),
      };
    }
  }
  return state;
}
