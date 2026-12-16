import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { getRequestPrincipal } from '@/lib/api-auth';
import { NextResponse } from 'next/server';
import { SGPC_BUDGET_HEADS, findBudgetHead } from '@/lib/sgpc-budget-heads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_OCR_CHARS = 20000;

type DocumentType = 'bill' | 'receipt' | 'letter' | 'payment';
const DOCUMENT_TYPES: DocumentType[] = ['bill', 'receipt', 'letter', 'payment'];

const BILL_PROMPT = `
You are an automated institutional accounting assistant for SGPC Ledger.
Extract the invoice details from the raw OCR text and map the expense to the single most accurate SGPC Budget Head from the allowed list below.

ALLOWED SGPC BUDGET HEADS:
${JSON.stringify(SGPC_BUDGET_HEADS)}

Respond ONLY with a valid JSON object matching this exact schema:
{
  "vendorName": "string",
  "gstin": "string or null",
  "invoiceNumber": "string",
  "invoiceDate": "YYYY-MM-DD or null",
  "totalAmount": number,
  "taxAmount": number,
  "budgetHeadCode": "string (must match one of the ALLOWED codes, e.g. C.5)",
  "budgetHeadName": "string",
  "confidence": number (0 to 100),
  "narration": "Short formal accounting narration for Stage-01 voucher entry"
}
`;

const RECEIPT_PROMPT = `
You are an automated stores assistant for SGPC Ledger.
Extract the goods receipt / delivery challan details from the raw OCR text.

Respond ONLY with a valid JSON object matching this exact schema:
{
  "receiptNumber": "string (GRN / receipt / challan number)",
  "receiptDate": "YYYY-MM-DD or null",
  "storeLocation": "string or null",
  "totalAmount": number,
  "items": [
    { "name": "string (item description as printed)", "quantity": number }
  ],
  "confidence": number (0 to 100),
  "narration": "Short formal note describing what was received"
}
Only include items you can actually read; never invent a line item or quantity.
`;

const LETTER_PROMPT = `
You are an automated correspondence clerk for SGPC Ledger.
Extract the letter details from the raw OCR text of an official letter or dispatch.

Respond ONLY with a valid JSON object matching this exact schema:
{
  "referenceNumber": "string (letter / dispatch reference as printed)",
  "letterDate": "YYYY-MM-DD or null",
  "subject": "string (formal subject line)",
  "senderName": "string or null",
  "recipientName": "string or null",
  "confidence": number (0 to 100),
  "narration": "One-line summary of the letter"
}
`;

const PAYMENT_PROMPT = `
You are an automated fee-counter clerk for SGPC Ledger.
Extract the payment details from the raw OCR text of a bank receipt, UPI screenshot, cheque or counter slip.

Respond ONLY with a valid JSON object matching this exact schema:
{
  "referenceNumber": "string (UTR / cheque no / transaction id / receipt no)",
  "paidOn": "YYYY-MM-DD or null",
  "amount": number,
  "payerName": "string or null",
  "payeeName": "string or null (bank or institution credited)",
  "paymentMode": "Cash | Cheque | UPI | Card | NEFT | Razorpay | Unknown",
  "narration": "Short note such as UPI ref, cheque bank and branch",
  "confidence": number (0 to 100)
}
`;

const PROMPTS: Record<DocumentType, string> = {
  bill: BILL_PROMPT,
  receipt: RECEIPT_PROMPT,
  letter: LETTER_PROMPT,
  payment: PAYMENT_PROMPT,
};

interface ScannedBill {
  vendorName: string;
  gstin: string | null;
  invoiceNumber: string;
  invoiceDate: string | null;
  totalAmount: number;
  taxAmount: number;
  budgetHeadCode: string;
  budgetHeadName: string;
  confidence: number;
  narration: string;
}

interface ScannedReceipt {
  receiptNumber: string;
  receiptDate: string | null;
  storeLocation: string | null;
  totalAmount: number;
  items: { name: string; quantity: number }[];
  confidence: number;
  narration: string;
}

interface ScannedLetter {
  referenceNumber: string;
  letterDate: string | null;
  subject: string;
  senderName: string | null;
  recipientName: string | null;
  confidence: number;
  narration: string;
}

interface ScannedPayment {
  referenceNumber: string;
  paidOn: string | null;
  amount: number;
  payerName: string | null;
  payeeName: string | null;
  paymentMode: string;
  narration: string;
  confidence: number;
}

const PAYMENT_MODES = ['Cash', 'Cheque', 'UPI', 'Card', 'NEFT', 'Razorpay'];

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
}

function toText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function toConfidence(value: unknown): number {
  return Math.max(0, Math.min(100, Math.round(toNumber(value))));
}

function normalizeDate(value: unknown): string | null {
  const raw = toText(value);
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function asRecord(raw: unknown): Record<string, unknown> {
  return (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
}

// Keep the model honest: only codes from SGPC_BUDGET_HEADS survive.
function normalizeBill(raw: unknown): ScannedBill {
  const source = asRecord(raw);
  const head = findBudgetHead(toText(source.budgetHeadCode))
    || SGPC_BUDGET_HEADS.find(candidate => candidate.name === toText(source.budgetHeadName))
    || null;

  return {
    vendorName: toText(source.vendorName),
    gstin: toText(source.gstin) || null,
    invoiceNumber: toText(source.invoiceNumber),
    invoiceDate: normalizeDate(source.invoiceDate),
    totalAmount: toNumber(source.totalAmount),
    taxAmount: toNumber(source.taxAmount),
    budgetHeadCode: head?.code ?? '',
    budgetHeadName: head?.name ?? toText(source.budgetHeadName),
    confidence: toConfidence(source.confidence),
    narration: toText(source.narration),
  };
}

function normalizeReceipt(raw: unknown): ScannedReceipt {
  const source = asRecord(raw);
  const items = Array.isArray(source.items) ? source.items : [];

  return {
    receiptNumber: toText(source.receiptNumber),
    receiptDate: normalizeDate(source.receiptDate),
    storeLocation: toText(source.storeLocation) || null,
    totalAmount: toNumber(source.totalAmount),
    items: items
      .map(item => asRecord(item))
      .map(item => ({ name: toText(item.name), quantity: toNumber(item.quantity) }))
      .filter(item => item.name.length > 0 && item.quantity > 0),
    confidence: toConfidence(source.confidence),
    narration: toText(source.narration),
  };
}

function normalizeLetter(raw: unknown): ScannedLetter {
  const source = asRecord(raw);

  return {
    referenceNumber: toText(source.referenceNumber),
    letterDate: normalizeDate(source.letterDate),
    subject: toText(source.subject),
    senderName: toText(source.senderName) || null,
    recipientName: toText(source.recipientName) || null,
    confidence: toConfidence(source.confidence),
    narration: toText(source.narration),
  };
}

function normalizePayment(raw: unknown): ScannedPayment {
  const source = asRecord(raw);
  const requestedMode = toText(source.paymentMode);
  const mode = PAYMENT_MODES.find(candidate => candidate.toLowerCase() === requestedMode.toLowerCase());

  return {
    referenceNumber: toText(source.referenceNumber),
    paidOn: normalizeDate(source.paidOn),
    amount: toNumber(source.amount),
    payerName: toText(source.payerName) || null,
    payeeName: toText(source.payeeName) || null,
    paymentMode: mode || 'Unknown',
    narration: toText(source.narration),
    confidence: toConfidence(source.confidence),
  };
}

function parseModelJson(content: string): unknown {
  const withoutFences = content.replace(/```json|```/gi, '').trim();
  return JSON.parse(withoutFences);
}

function parseDocumentType(value: unknown): DocumentType {
  const requested = toText(value).toLowerCase() as DocumentType;
  return DOCUMENT_TYPES.includes(requested) ? requested : 'bill';
}

export async function POST(req: Request) {
  if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
    const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
    const remote = await forwardDesktopAiRequest(req, '/api/scan-bill');
    if (remote) return remote;
  }

  try {
    const p=await getRequestPrincipal(req);
    if (!p || (!p.isStaff && !p.isManagement) || !await hasCompletedAccountingTwoFactor(req,p)) return NextResponse.json({error:'Institutional sign-in required.'},{status:403});
    const body = (await req.json().catch(() => ({}))) as {
      rawOcrText?: string;
      branchCode?: string;
      documentType?: string;
    };
    const rawOcrText = typeof body.rawOcrText === 'string' ? body.rawOcrText : '';
    const documentType = parseDocumentType(body.documentType);

    if (rawOcrText.trim().length < 5) {
      return NextResponse.json({ error: 'OCR text is empty or unreadable.' }, { status: 400 });
    }

    const ocrText = rawOcrText.slice(0, MAX_OCR_CHARS);
    const result=await requestAdvisoryChatCompletion({module:'ocr',actor:p.uid,institution:p.branchId || (p.isBranch ? p.uid : undefined),systemPrompt:PROMPTS[documentType],userPayload:ocrText});
    if (!result.text) return NextResponse.json({error:result.fallbackReason},{status:503});
    const parsed=parseModelJson(result.text);
    const normalize={bill:normalizeBill,receipt:normalizeReceipt,payment:normalizePayment,letter:normalizeLetter};
    const data=normalize[documentType](parsed);
    if ('budgetHeadCode' in data && !data.budgetHeadCode) return NextResponse.json({error:'No matching budget head. Review the bill manually.'},{status:422});
    return NextResponse.json({success:true,providerUsed:result.provider,documentType,data});
  } catch (error) {
    const message = 'Unable to extract valid document fields.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
