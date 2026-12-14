import type { ReportColumn } from './reporting/report-types';
import type { FeeReportCategory } from './fee-reports-dataset';

type FeeColumnSpec = Pick<ReportColumn, 'type' | 'aggregation' | 'financialRole' | 'identity'>;

export function buildFeeReportColumnContracts(
  reportId: FeeReportCategory,
  headers: readonly string[],
): ReportColumn[] {
  const specs = new Map<number, FeeColumnSpec>();
  const text = (index: number, identity = false) => specs.set(index, {
    type: 'text',
    aggregation: 'none',
    identity,
  });
  const money = (index: number, financialRole?: ReportColumn['financialRole']) => specs.set(index, {
    type: 'currency',
    aggregation: 'sum',
    financialRole,
  });
  const count = (index: number) => specs.set(index, {
    type: 'number',
    aggregation: 'count',
  });
  const rate = (index: number) => specs.set(index, {
    type: 'percentage',
    aggregation: 'weightedAverage',
    financialRole: 'recoveryRate',
  });
  const percentage = (index: number) => specs.set(index, {
    type: 'percentage',
    aggregation: 'none',
  });

  switch (reportId) {
    case 'classwise-summary':
      text(0, true); text(1);
      count(2);
      money(3, 'demand'); money(4, 'collected'); money(5, 'outstanding');
      rate(6);
      break;
    case 'sgpc-session-2024-25':
    case 'student-register':
      text(0); text(1, true);
      money(6, 'demand'); money(7, 'collected'); money(8, 'outstanding');
      for (let index = 12; index < headers.length; index += 3) {
        money(index, 'demand');
        if (index + 1 < headers.length) money(index + 1, 'collected');
        if (index + 2 < headers.length) money(index + 2, 'outstanding');
      }
      break;
    case 'paid-unpaid':
      text(0); text(1, true);
      money(6, 'demand'); money(7, 'collected'); money(8, 'outstanding');
      break;
    case 'headwise-collection':
      text(0, true);
      money(1, 'demand'); money(2, 'collected'); money(3, 'outstanding');
      rate(4);
      break;
    case 'receipt-report':
      text(0, true); money(8, 'collected');
      break;
    case 'monthly-collection':
      text(0, true); count(1);
      money(2); money(3); money(4, 'collected');
      break;
    case 'cheque-list':
      text(0); text(2, true); money(8); money(10, 'collected');
      break;
    case 'discount-register':
      text(0); text(1, true);
      money(7, 'demand'); money(8); money(9);
      break;
    case 'fee-activity':
      text(0); text(1, true); money(6);
      break;
    case 'transport-audit':
      text(0); text(1, true);
      money(6); money(7, 'demand'); money(8, 'collected');
      break;
    case 'fee-due':
      text(0); text(1, true);
      money(10, 'outstanding'); money(11); percentage(12);
      break;
    case 'reverse-fee':
      text(0); text(2, true); money(6);
      break;
    case 'monthly-pending':
      text(0, true); count(1);
      for (let index = 2; index < headers.length - 1; index += 1) specs.set(index, { type: 'currency', aggregation: 'none' });
      money(headers.length - 1, 'outstanding');
      break;
    case 'daily-collection':
      text(0); text(1, true);
      for (let index = 2; index < headers.length; index += 1) {
        money(index, index === 6 ? 'collected' : undefined);
      }
      break;
    case 'fee-collection-audit':
      text(0); text(3, true);
      for (let index = 8; index <= 11 && index < headers.length; index += 1) money(index);
      specs.set(12, { type: 'currency', aggregation: 'none' });
      text(13);
      if (headers.length > 14) money(14, 'collected');
      if (headers.length > 15) money(15);
      break;
  }

  return headers.map((header, index) => ({
    id: `col_${index}`,
    header,
    sourceField: String(index),
    required: true,
    exportable: true,
    ...(specs.get(index) || { type: 'text', aggregation: 'none' }),
  }));
}

export function buildUploadedFeeColumnContracts(
  headers: readonly string[],
  rows: readonly unknown[][],
): ReportColumn[] {
  return headers.map((header, index) => {
    const values = rows
      .map(row => row[index])
      .filter(value => value !== '' && value !== null && value !== undefined);
    const numeric = values.length > 0 && values.every(value => {
      if (typeof value === 'number') return Number.isFinite(value);
      if (typeof value !== 'string') return false;
      const normalized = value.trim().replace(/^(?:₹|INR|Rs\.?)\s*/i, '').replace(/,/g, '');
      return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized);
    });

    const isCurrencyHeader = /(amount|fee|paid|due|balance|total|concession|discount|fine|collected|demand|outstanding|rs|₹)/i.test(header);
    const hasCurrencySymbol = values.some(value => typeof value === 'string' && /(?:₹|INR|Rs\.?)/i.test(value));
    const isCurrency = numeric && (isCurrencyHeader || hasCurrencySymbol);

    return {
      id: `col_${index}`,
      header,
      sourceField: String(index),
      type: isCurrency ? 'currency' : numeric ? 'number' : 'text',
      aggregation: isCurrency ? 'sum' : 'none',
      required: false,
      exportable: true,
    };
  });
}
