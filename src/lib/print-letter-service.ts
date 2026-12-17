/**
 * SGPC Institutional Print & Official Letter Generator Service
 * Provides universal, high-fidelity printing and letter dispatch across all ERP modules:
 * Bill Management, Purchase Orders, Direct Expenses, Store Receipts, Day Book, Cash Handover, and Grants.
 */

import { triggerLetterPopup, LetterPopupPayload, LetterItem } from '@/components/ui/universal-letter-popup-dialog';
import type { PurchaseOrder, Expense } from '@/lib/types';
import { format } from 'date-fns';

/**
 * Converts Indian Rupee amounts into clean formal English words (Lakhs, Crores, Thousands)
 */
export function numberToWordsINR(num: number): string {
  if (!num || isNaN(num) || num <= 0) return 'Zero Rupees Only';

  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertBelowThousand(n: number): string {
    let str = '';
    if (n >= 100) {
      str += units[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      str += units[n] + ' ';
    }
    return str.trim();
  }

  const rounded = Math.floor(num);
  const paise = Math.round((num - rounded) * 100);

  const crore = Math.floor(rounded / 10000000);
  let remainder = rounded % 10000000;
  const lakh = Math.floor(remainder / 100000);
  remainder %= 100000;
  const thousand = Math.floor(remainder / 1000);
  remainder %= 1000;
  const hundred = remainder;

  const parts: string[] = [];
  if (crore > 0) parts.push(convertBelowThousand(crore) + ' Crore');
  if (lakh > 0) parts.push(convertBelowThousand(lakh) + ' Lakh');
  if (thousand > 0) parts.push(convertBelowThousand(thousand) + ' Thousand');
  if (hundred > 0) parts.push(convertBelowThousand(hundred));

  let words = parts.join(' ').trim();
  words = words ? `Rupees ${words}` : 'Rupees Zero';

  if (paise > 0) {
    words += ` and ${convertBelowThousand(paise)} Paise`;
  }
  return `${words} Only`;
}

/**
 * Formats a currency amount to INR string with ₹ symbol
 */
export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

/**
 * Trigger an official Purchase Order Sanction & Procurement Order Letter
 */
export function printPurchaseOrderLetter(
  po: PurchaseOrder,
  options?: {
    branchName?: string;
    vendorName?: string;
    signatoryName?: string;
    signatoryRole?: string;
  }
) {
  const poNumber = `PO-${po.id.slice(0, 8).toUpperCase()}`;
  const totalAmount = po.purchaseDetails?.items?.reduce((sum, item) => sum + (item.quantity * item.rate), 0)
    || po.items?.reduce((sum, item) => sum + (item.estimatedAmount || 0), 0)
    || 0;

  const items: LetterItem[] = (po.purchaseDetails?.items && po.purchaseDetails.items.length > 0)
    ? po.purchaseDetails.items.map((i) => ({
        description: i.name || (i as any).description || 'Institutional Supply Item',
        quantity: i.quantity,
        rate: i.rate,
        amount: i.quantity * i.rate,
      }))
    : (po.items || []).map((i) => ({
        description: i.name || (i as any).description || 'Sanctioned Item',
        quantity: i.quantity,
        rate: i.estimatedAmount && i.quantity ? Math.round(i.estimatedAmount / i.quantity) : undefined,
        amount: i.estimatedAmount || 0,
      }));

  const recipient = options?.vendorName
    ? `${options.vendorName}\nAuthorized Vendor / Contractor\nOrder Delivery to: ${options?.branchName || po.branchId}`
    : `The Purchase & Store Committee / Authorized Vendor\nSGPC Directorate · ${options?.branchName || po.branchId}`;

  const payload: LetterPopupPayload = {
    title: `Official Purchase Order & Sanction Letter`,
    subtitle: `Sanction Order for ${po.purpose || 'Institutional Procurement'} (${poNumber})`,
    refNo: `SGPC/PO/${po.id.slice(0, 8).toUpperCase()}`,
    date: po.createdAt ? format(new Date(po.createdAt), 'dd MMMM yyyy') : format(new Date(), 'dd MMMM yyyy'),
    recipient,
    branchName: options?.branchName || po.branchId,
    budgetHead: (po as any).budgetHead || po.budgetHeadId || (po as any).assignedBudgetHead || 'General Institutional Capital Fund',
    paymentMode: po.paymentDetails?.mode || 'Cheque / NEFT / RTGS',
    amount: totalAmount,
    amountInWords: numberToWordsINR(totalAmount),
    statusBadge: po.status,
    items,
    content: `Sanction is hereby accorded for the procurement of supplies detailed below in accordance with SGPC Financial By-laws and Directorate Purchase Guidelines. All items must be delivered in pristine condition and accompanied by original tax invoice and store inspection acknowledgement.`,
    signatoryName: options?.signatoryName || 'Authorized Signatory',
    signatoryRole: options?.signatoryRole || 'Secretary / Directorate of Education & Finance, SGPC',
    notes: [
      'Material must be delivered within 15 days of order issuance.',
      'Invoice must bear valid GSTIN, HSN codes, and mention this PO Reference Number.',
      'Payment shall be released via verified bank transfer following physical store receipt and audit certification.',
      'Security Verification Key: ' + ((po as any).physicalVerificationKey || 'Recorded in Master Ledger'),
    ],
  };

  triggerLetterPopup(payload);
}

/**
 * Trigger an official Bill / Direct Expense Sanction & Disbursement Letter
 */
export function printBillSanctionLetter(
  expense: Expense,
  options?: {
    branchName?: string;
    partyName?: string;
    signatoryName?: string;
    signatoryRole?: string;
  }
) {
  const expNumber = `EXP-${expense.id.slice(0, 8).toUpperCase()}`;
  const totalAmount = expense.amount || 0;

  const payload: LetterPopupPayload = {
    title: `Expense Disbursement Voucher & Sanction Order`,
    subtitle: `Payment Clearance Voucher for ${expense.description || 'Direct Institutional Expense'}`,
    refNo: `SGPC/EXP/${expense.id.slice(0, 8).toUpperCase()}`,
    date: expense.date ? format(new Date(expense.date), 'dd MMMM yyyy') : format(new Date(), 'dd MMMM yyyy'),
    recipient: options?.partyName
      ? `${options.partyName}\nBeneficiary / Payee\nRef Branch: ${options?.branchName || expense.branchId || 'Institutional Campus'}`
      : `Payee / Accounting Branch\nSGPC Directorate · ${options?.branchName || expense.branchId || 'Central Unit'}`,
    branchName: options?.branchName || expense.branchId,
    budgetHead: expense.budgetHeadName || expense.category || expense.budgetHeadId || (expense as any).budgetHead || 'Institutional Operational Fund',
    paymentMode: expense.paymentMode || 'Bank Transfer / Cash',
    amount: totalAmount,
    amountInWords: numberToWordsINR(totalAmount),
    statusBadge: 'Approved & Passed',
    items: [
      {
        description: expense.description || 'Institutional expenditure cleared under approved budget',
        quantity: 1,
        rate: totalAmount,
        amount: totalAmount,
      },
    ],
    content: `Payment disbursement has been approved and audited against the sanctioned budget allocations of Shiromani Gurdwara Parbandhak Committee. The expenditure has undergone dual-check authentication and has been reconciled in the financial ledger.`,
    signatoryName: options?.signatoryName || 'Accountant / Assistant Secretary',
    signatoryRole: options?.signatoryRole || 'Directorate of Finance & Audits, SGPC Sri Amritsar',
    notes: [
      'This voucher serves as institutional proof of sanction and debit authorization.',
      'Appropriate ledger entries have been stamped with immutable cryptographic hash.',
      'Subject to post-disbursement verification by the SGPC Internal Audit Board.',
    ],
  };

  triggerLetterPopup(payload);
}

/**
 * Trigger Store Receipt / Goods Inward Note Letter
 */
export function printStoreReceiptLetter(
  po: PurchaseOrder,
  options?: {
    branchName?: string;
    receivedBy?: string;
    storeInspector?: string;
  }
) {
  const poNumber = `PO-${po.id.slice(0, 8).toUpperCase()}`;
  const totalAmount = po.purchaseDetails?.items?.reduce((sum, item) => sum + (item.quantity * item.rate), 0)
    || po.items?.reduce((sum, item) => sum + (item.estimatedAmount || 0), 0)
    || 0;

  const items: LetterItem[] = (po.purchaseDetails?.items && po.purchaseDetails.items.length > 0)
    ? po.purchaseDetails.items.map((i) => ({
        description: i.name || (i as any).description || 'Store Inward Item',
        quantity: i.quantity,
        rate: i.rate,
        amount: i.quantity * i.rate,
      }))
    : (po.items || []).map((i) => ({
        description: i.name || (i as any).description || 'Received Good',
        quantity: i.quantity,
        amount: i.estimatedAmount || 0,
      }));

  const payload: LetterPopupPayload = {
    title: `Store Inward Goods Receipt & Inspection Certificate`,
    subtitle: `Physical Verification Certificate for ${po.purpose || 'Consignment'} (${poNumber})`,
    refNo: `SGPC/STR/${po.id.slice(0, 8).toUpperCase()}`,
    date: format(new Date(), 'dd MMMM yyyy'),
    recipient: `Institutional Store In-Charge & Central Audit Directorate\nSGPC Complex · ${options?.branchName || po.branchId}`,
    branchName: options?.branchName || po.branchId,
    budgetHead: (po as any).budgetHead || po.budgetHeadId || 'Institutional Store Inventory',
    paymentMode: 'Goods Received Note (GRN)',
    amount: totalAmount,
    amountInWords: numberToWordsINR(totalAmount),
    statusBadge: 'Goods Received & Verified',
    items,
    content: `This is to certify that the consignments listed above have been physically inspected, counted, and verified against PO specifications. All goods meet standard specifications and have been entered into the Physical Stock Register.`,
    signatoryName: options?.storeInspector || options?.receivedBy || 'Store In-Charge / Custodian',
    signatoryRole: 'Central Stores & Asset Verification Branch, SGPC',
    notes: [
      'Stock Ledger folio number updated upon physical inward inspection.',
      'Verification key verified: ' + ((po as any).physicalVerificationKey || 'Matched'),
      'Copy forwarded to Finance Section for invoice matching and bill settlement.',
    ],
  };

  triggerLetterPopup(payload);
}

/**
 * Trigger Day Book Cash / Bank Voucher Letter
 */
export function printDayBookVoucherLetter(
  entry: {
    id: string;
    date: string | Date;
    description: string;
    type: 'debit' | 'credit' | string;
    amount: number;
    headName?: string;
    branchName?: string;
    paymentMode?: string;
    vchNo?: string;
  }
) {
  const isDebit = String(entry.type).toLowerCase() === 'debit';
  const totalAmount = entry.amount || 0;

  const payload: LetterPopupPayload = {
    title: `${isDebit ? 'Payment / Debit' : 'Receipt / Credit'} Transaction Voucher`,
    subtitle: `Day Book Voucher #${entry.vchNo || entry.id.slice(0, 8).toUpperCase()} · ${entry.description}`,
    refNo: `SGPC/DB/${entry.vchNo || entry.id.slice(0, 8).toUpperCase()}`,
    date: entry.date ? format(new Date(entry.date), 'dd MMMM yyyy') : format(new Date(), 'dd MMMM yyyy'),
    recipient: `${entry.headName || 'General Ledger Head'}\nSGPC Accounting Campus · ${entry.branchName || 'Central Treasury'}`,
    branchName: entry.branchName || 'SGPC Treasury',
    budgetHead: entry.headName || 'Operating Cash Account',
    paymentMode: entry.paymentMode || (isDebit ? 'Disbursement' : 'Collection'),
    amount: totalAmount,
    amountInWords: numberToWordsINR(totalAmount),
    statusBadge: 'Day Book Reconciled',
    items: [
      {
        description: `${entry.description} (${isDebit ? 'DEBIT' : 'CREDIT'})`,
        quantity: 1,
        rate: totalAmount,
        amount: totalAmount,
      },
    ],
    content: `The above financial transaction has been entered and balanced in the official SGPC Day Book register with dual-column cash/bank reconciliation.`,
    signatoryName: 'Head Cashier / Treasury Officer',
    signatoryRole: 'Directorate of Finance, SGPC Sri Amritsar',
    notes: [
      'Cash balance reconciled with physically verified treasury cash-box.',
      'Audited under standard operating procedures for SGPC institutions.',
    ],
  };

  triggerLetterPopup(payload);
}

/**
 * Universal Official Letter Generator for custom letters across any page
 */
export function printCustomOfficialLetter(payload: LetterPopupPayload) {
  if (payload.amount && !payload.amountInWords) {
    payload.amountInWords = numberToWordsINR(payload.amount);
  }
  triggerLetterPopup(payload);
}
