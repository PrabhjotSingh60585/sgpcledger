import { timingSafeEqual } from 'node:crypto';

export type BillQrPrefill = {
  vendor: { id: string; name: string; gstin: string };
  bill: { number: string; date: string };
  items: Array<{ poItemId: string; name: string; quantity: number; rate: number }>;
  taxes: { taxableValue: number; cgst: number; sgst: number; igst: number; cess: number; totalTax: number };
  tds: { applicable: boolean; section: string; rate: number; amount: number };
  total: { gross: number; netPayable: number };
  taxExemptionReason: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function validateBillQrPayload(
  raw: string,
  purchaseOrderId: string,
  expectedKey: string,
): BillQrPrefill | null {
  if (raw.length > 12_000) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(payload) || payload.schema !== 'SGPC-BILL-V1' || payload.p !== purchaseOrderId) return null;
  if (typeof payload.k !== 'string' || !/^\d{8}$/.test(payload.k)) return null;

  const suppliedKey = Buffer.from(payload.k, 'ascii');
  const storedKey = Buffer.from(expectedKey, 'ascii');
  if (suppliedKey.length !== storedKey.length || !timingSafeEqual(suppliedKey, storedKey)) return null;

  const vendor = payload.v;
  const bill = payload.b;
  const billDate = Array.isArray(bill) && typeof bill[1] === 'string' ? new Date(`${bill[1]}T00:00:00Z`) : null;
  const items = payload.i;
  const taxes = payload.x;
  const tds = payload.d;
  const total = payload.t;
  if (
    !Array.isArray(vendor) || vendor.length !== 3 ||
    typeof vendor[0] !== 'string' || typeof vendor[1] !== 'string' ||
    !Array.isArray(bill) || bill.length !== 2 ||
    typeof bill[0] !== 'string' || typeof bill[1] !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(bill[1]) ||
    !billDate || !Number.isFinite(billDate.getTime()) || billDate.toISOString().slice(0, 10) !== bill[1] ||
    !Array.isArray(items) || items.length > 80 ||
    !Array.isArray(taxes) || taxes.length !== 6 || !taxes.every(isNonNegativeNumber) ||
    !Array.isArray(tds) || tds.length !== 4 || typeof tds[0] !== 'boolean' ||
    !isNonNegativeNumber(tds[2]) || !isNonNegativeNumber(tds[3]) ||
    !Array.isArray(total) || total.length !== 2 || !isNonNegativeNumber(total[0]) || !isNonNegativeNumber(total[1]) ||
    typeof payload.e !== 'string'
  ) return null;
  const calculatedTax = Number(taxes[1]) + Number(taxes[2]) + Number(taxes[3]) + Number(taxes[4]);
  if (Math.abs(calculatedTax - Number(taxes[5])) > 0.02) return null;
  const calculatedGross = Number(taxes[0]) + Number(taxes[5]);
  if (Math.abs(calculatedGross - Number(total[0])) > 1.01) return null;
  if (Math.abs(Math.max(0, Number(total[0]) - Number(tds[3])) - Number(total[1])) > 0.02) return null;

  const safeItems = items.map((item: unknown): BillQrPrefill['items'][number] | null => {
    if (
      !Array.isArray(item) || item.length !== 4 ||
      typeof item[0] !== 'string' || typeof item[1] !== 'string' ||
      !isNonNegativeNumber(item[2]) || !isNonNegativeNumber(item[3])
    ) return null;
    return {
      poItemId: item[0].slice(0, 128),
      name: item[1].slice(0, 200),
      quantity: item[2],
      rate: item[3],
    };
  });
  if (safeItems.some((item) => item === null)) return null;
  const validItems = safeItems.filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    vendor: {
      id: vendor[0].slice(0, 128),
      name: vendor[1].slice(0, 200),
      gstin: typeof vendor[2] === 'string' ? vendor[2].slice(0, 32) : '',
    },
    bill: { number: bill[0].slice(0, 100), date: bill[1] },
    items: validItems,
    taxes: {
      taxableValue: Number(taxes[0]),
      cgst: Number(taxes[1]),
      sgst: Number(taxes[2]),
      igst: Number(taxes[3]),
      cess: Number(taxes[4]),
      totalTax: Number(taxes[5]),
    },
    tds: {
      applicable: tds[0],
      section: typeof tds[1] === 'string' ? tds[1].slice(0, 20) : '',
      rate: Number(tds[2]),
      amount: Number(tds[3]),
    },
    total: { gross: Number(total[0]), netPayable: Number(total[1]) },
    taxExemptionReason: payload.e.slice(0, 300),
  };
}
