import { NextRequest, NextResponse } from 'next/server';
import { requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasPermission } from '@/lib/permission-presets';
import { buildDocumentFingerprint, type FieldConfidence } from '@/lib/nextgen/document-gate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function matchesImageSignature(type: string, bytes: Buffer): boolean {
  if (type === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === 'image/webp') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

const GSTS = [
  { label: '5', cgst: 2.5, sgst: 2.5 },
  { label: '12', cgst: 6, sgst: 6 },
  { label: '18', cgst: 9, sgst: 9 },
  { label: '28', cgst: 14, sgst: 14 },
];

interface ExtractedField {
  value: string | number | null;
  confidence: 'high' | 'medium' | 'low';
}

interface BillFormExtractResult {
  vendorName: ExtractedField;
  gstin: ExtractedField;
  billNumber: ExtractedField;
  billDate: ExtractedField;
  taxableValue: ExtractedField;
  currency: ExtractedField;
  gstPercent: ExtractedField;
  cgstAmount: ExtractedField;
  sgstAmount: ExtractedField;
  igstAmount: ExtractedField;
  cessAmount: ExtractedField;
  totalAmount: ExtractedField;
  tdsApplicable: ExtractedField;
  tdsSection: ExtractedField;
  tdsRate: ExtractedField;
  tdsAmount: ExtractedField;
  suggestedBudgetHead: ExtractedField;
  rawNumbers: string[];
  systemNote: string | null;
}

function normalizeCurrency(raw: string | null): { value: number | null; currency: string } {
  if (!raw) return { value: null, currency: 'INR' };
  const cleaned = raw.replace(/[₹$€£ ,]/g, '').trim();
  const m = cleaned.match(/^(-?\d{1,3}(?:,\d{3})*(?:\.\d{2})?)$|^(-?\d+(?:\.\d{2})?)$/);
  if (!m) return { value: null, currency: 'INR' };
  const num = parseFloat((m[1] || m[2]).replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return { value: null, currency: 'INR' };
  return { value: Math.round(num * 100) / 100, currency: 'INR' };
}

function best<T>(fields: ExtractedField[], pickValue: (v: string | number | null) => T | null): T | null {
  const ranked = fields.filter(f => f.value != null) as ExtractedField[];
  ranked.sort((a, b) => (b.confidence === 'high' ? 1 : 0) - (a.confidence === 'high' ? 1 : 0));
  for (const f of ranked) {
    const v = pickValue(f.value);
    if (v != null) return v;
  }
  return null;
}

function pickString(fields: ExtractedField[]): string | null {
  return best(fields, (v): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null));
}

function pickStringValue(fields: ExtractedField[]): string | null {
  return best(fields, (v): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null));
}

function pickNumber(fields: ExtractedField[]): number | null {
  return best(fields, (v): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null));
}

function findGstPercent(fields: ExtractedField[]): number | null {
  const ranked = fields.filter(f => f.value != null) as ExtractedField[];
  ranked.sort((a, b) => (b.confidence === 'high' ? 1 : 0) - (a.confidence === 'high' ? 1 : 0));
  for (const f of ranked) {
    const raw = String(f.value);
    const exact = GSTS.find(g => String(g.label) === raw.replace(/\D/g, ''));
    if (exact) return parseInt(exact.label, 10);
    const num = parseFloat(raw.replace(/%/g, ''));
    if (Number.isFinite(num) && [5, 12, 18, 28].includes(num)) return num;
  }
  return null;
}

function deriveGstSplit(taxable: number | null, gstPercent: number | null, cgst: number | null, sgst: number | null, igst: number | null): { cgst: number; sgst: number; igst: number } {
  let cgstOut = 0;
  let sgstOut = 0;
  let igstOut = 0;
  if (igst != null && Number.isFinite(igst) && igst > 0) {
    igstOut = Math.round(igst * 100) / 100;
  } else if (taxable != null && gstPercent != null && Number.isFinite(taxable) && gstPercent > 0) {
    const half = Math.round((taxable * gstPercent) / 100 / 2 * 100) / 100;
    cgstOut = half;
    sgstOut = half;
  } else if (cgst != null && Number.isFinite(cgst)) {
    cgstOut = Math.round(cgst * 100) / 100;
    sgstOut = sgst != null && Number.isFinite(sgst) ? Math.round(sgst * 100) / 100 : cgstOut;
  }
  return { cgst: cgstOut, sgst: sgstOut, igst: igstOut };
}

function suggestBudgetHead(text: string | null, vendor: string | null): string | null {
  if (!text && !vendor) return null;
  const blob = ((text || '') + ' ' + (vendor || '')).toLowerCase();
  const mapping: Array<{ patterns: string[]; suggestion: string }> = [
    { patterns: ['fee', 'fess', 'tuition', 'admission', 'cyition'], suggestion: 'Tuition / Admission Fees' },
    { patterns: ['salary', 'sal', 'wages', 'staff'], suggestion: 'Staff Salary' },
    { patterns: ['electricity', 'power', 'energy', 'bill', 'ubl', 'mse'], suggestion: 'Electricity Bill' },
    { patterns: ['water', 'jalkrian', 'tapline'], suggestion: 'Water Bill' },
    { patterns: ['internet', 'telephone', 'mobile', ' telecommunication', 'fiber', 'broadband'], suggestion: 'Internet / Telephone' },
    { patterns: ['rent', 'lease', 'kira', 'building'], suggestion: 'Rent / Building' },
    { patterns: ['repair', 'maintenance', 'maint', 'work', 'contractor', 'civil'], suggestion: 'Building Repair / Maintenance' },
    { patterns: ['furniture', 'fixture', ' Furniture', 'roken', 'chairs', 'tables'], suggestion: 'Furniture / Fixtures' },
    { patterns: ['computer', 'laptop', 'printer', 'hardware', 'software', 'it'], suggestion: 'Computers / IT Equipment' },
    { patterns: ['stationary', 'stationery', 'copier', 'photostat', 'printing', ' Xerox', 'print'], suggestion: 'Stationery / Printing' },
    { patterns: ['bus', 'transport', 'fleet', 'van', ' diesel', 'fuel'], suggestion: 'Transport / Bus Expense' },
    { patterns: ['security', 'guard', 'cid', ' cctv', 'camera'], suggestion: 'Security / CCTV' },
    { patterns: ['medical', 'health', 'first aid', 'medicine'], suggestion: 'Medical / Health' },
    { patterns: ['meals', 'food', 'langar', 'kitchen', 'hotel', 'catering'], suggestion: 'Meals / Kitchen / Langar' },
    { patterns: ['grocery', 'store', ' consumable', 'supplies', 'material'], suggestion: 'General Supplies / Store' },
  ];
  for (const row of mapping) {
    if (row.patterns.some(p => blob.includes(p))) return row.suggestion;
  }
  return null;
}

export async function POST(request: NextRequest) {
  if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
    const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
    const remote = await forwardDesktopAiRequest(request, '/api/bill-ocr/extract');
    if (remote) return remote;
  }

  try {
    const context = await getAdminRequestContext(request);
    if (!context) return NextResponse.json({ error: 'Please sign in again before reading a bill form.' }, { status: 401 });
    if (!hasPermission('canAccessPurchaseWorkflow', context.profile.role, context.profile.assignedDuties)) {
      return NextResponse.json({ error: 'You do not have permission to read bill forms.' }, { status: 403 });
    }

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES + 64 * 1024) {
      return NextResponse.json({ error: 'The bill form image must be smaller than 4 MB.' }, { status: 413 });
    }

    const form = await request.formData();
    const file = form.get('image');
    if (!(file instanceof File) || !ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: 'Upload a clear JPG, PNG or WEBP bill form image.' }, { status: 415 });
    }
    if (!file.size || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Each bill form image must be a non-empty image smaller than 4 MB.' }, { status: 413 });
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ error: 'Bill form reading is unavailable. Please contact an administrator.' }, { status: 503 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesImageSignature(file.type, bytes)) {
      return NextResponse.json({ error: 'The uploaded file content does not match its image type.' }, { status: 415 });
    }

        const dataUrl = `data:${file.type};base64,${bytes.toString('base64')}`;
    // Bill reading goes through the central gateway so the saved provider policy,
    // module permissions, usage limits and activity log all apply to it.
    const completion = await requestAdvisoryChatCompletion({
      module: 'ocr',
      actor: context.uid,
      institution: context.profile.branchId || context.profile.branchCode || (context.isBranch ? context.uid : undefined),
      systemPrompt: `You are a strict OCR engine for institutional vendor bill forms. Read ONLY what is clearly printed on the image. Do not infer, complete, repair, or guess any field.
Return JSON only. Use null for anything you cannot read with confidence.
Rules:
- vendorName: the supplier/firm name as printed.
- gstin: 15-character GSTIN when clearly visible; otherwise null.
- billNumber: invoice/bill/challan number as printed.
- billDate: ISO date YYYY-MM-DD when visible; otherwise null.
- taxableValue: the taxable/base amount in numbers only.
- currency: usually 'INR'.
- gstPercent: one of 5, 12, 18, 28 if clearly printed; otherwise null.
- cgstAmount / sgstAmount / igstAmount / cessAmount: amounts as printed. igst takes priority over cgst/sgst for inter-state bills.
- totalAmount: grand total as printed.
- tdsApplicable: true only if TDS is clearly marked on the bill; otherwise false.
- tdsSection: the section code if clearly printed (for example 194C, 194J, 194I, 194Q, 194H); otherwise null.
- tdsRate: TDS percentage if clearly printed; otherwise null.
- tdsAmount: TDS amount if clearly printed; otherwise null.
- suggestedBudgetHead: a short budget head label inferred from the vendor name and item description; otherwise null.
- rawNumbers: every clearly legible number on the page, in reading order.
- systemNote: if you are not confident about any required field, explain here which fields are uncertain and why. Otherwise null.
Do not add fields beyond this schema. Do not output markdown or text outside the JSON object.`,
      userPayload: 'Read every clearly visible field on this vendor bill form. Return the JSON described in the system instructions.',
      imageUrl: dataUrl,
      jsonResponse: true,
      temperature: 0,
    });
    if (!completion.ok || !completion.text) {
      return NextResponse.json({ error: completion.fallbackReason || 'Automatic bill form reading is unavailable. Upload is blocked until an OCR provider is configured.' }, { status: 503 });
    }
    const raw = completion.text;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: 'OCR could not confidently read this page. Upload a clearer scan.' }, { status: 422 });
    }

    const asString = (value: unknown): string | null =>
      typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
    const asNumber = (value: unknown): number | null => {
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      if (typeof value === 'string') {
        const cleaned = value.replace(/[^0-9.\-]/g, '');
        if (!cleaned) return null;
        const num = Number(cleaned);
        return Number.isFinite(num) ? num : null;
      }
      return null;
    };

    const vendorField: ExtractedField = { value: asString(parsed.vendorName), confidence: 'medium' };
    const gstinField: ExtractedField = { value: asString(parsed.gstin), confidence: 'medium' };
    const billNoField: ExtractedField = { value: asString(parsed.billNumber), confidence: 'medium' };
    const dateField: ExtractedField = { value: asString(parsed.billDate), confidence: 'medium' };
    const taxableRaw = asString(parsed.taxableValue);
    const taxableNorm = normalizeCurrency(taxableRaw);
    const taxableField: ExtractedField = { value: taxableNorm.value, confidence: taxableNorm.value != null ? 'high' : 'low' };
    const currencyField: ExtractedField = { value: taxableNorm.currency, confidence: 'high' };
    const gstPercentField: ExtractedField = {
      value: findGstPercent([
        { value: asNumber(parsed.gstPercent), confidence: 'medium' },
        { value: asNumber(parsed.cgstAmount), confidence: 'low' },
        { value: asNumber(parsed.sgstAmount), confidence: 'low' },
        { value: asNumber(parsed.igstAmount), confidence: 'low' },
      ]),
      confidence: 'medium',
    };
    const cgstField: ExtractedField = { value: asNumber(parsed.cgstAmount), confidence: 'medium' };
    const sgstField: ExtractedField = { value: asNumber(parsed.sgstAmount), confidence: 'medium' };
    const igstField: ExtractedField = { value: asNumber(parsed.igstAmount), confidence: 'medium' };
    const cessField: ExtractedField = { value: asNumber(parsed.cessAmount), confidence: 'low' };
    const totalField: ExtractedField = { value: asNumber(parsed.totalAmount), confidence: 'high' };
    const tdsApplicable = parsed.tdsApplicable === true;
    const tdsSectionField: ExtractedField = { value: asString(parsed.tdsSection), confidence: 'low' };
    const tdsRateField: ExtractedField = { value: asNumber(parsed.tdsRate), confidence: 'low' };
    const tdsAmountField: ExtractedField = { value: asNumber(parsed.tdsAmount), confidence: 'low' };
    const suggestionField: ExtractedField = { value: suggestBudgetHead(asString(parsed.suggestedBudgetHead), asString(parsed.vendorName)), confidence: 'low' };
    const noteField: ExtractedField = { value: asString(parsed.systemNote), confidence: 'low' };

    const rawNumbers = Array.isArray(parsed.rawNumbers) ? parsed.rawNumbers.filter((v): v is string => typeof v === 'string') : [];

    const cgstDerived = typeof cgstField.value === 'number' ? cgstField.value : null;
    const sgstDerived = typeof sgstField.value === 'number' ? sgstField.value : null;
    const igstDerived = typeof igstField.value === 'number' ? igstField.value : null;
    const { cgst: cgstFinal, sgst: sgstFinal, igst: igstFinal } = deriveGstSplit(
      typeof taxableField.value === 'number' ? taxableField.value : null,
      typeof gstPercentField.value === 'number' ? gstPercentField.value : null,
      cgstDerived,
      sgstDerived,
      igstDerived
    );

    const note = noteField.value;

    // The gate uses the confidence this route already computed and one stable
    // fingerprint, so a repeated scan can be refused before save.
    const fieldConfidence: Record<string, FieldConfidence> = {
      vendorName: vendorField.confidence,
      gstin: gstinField.confidence,
      billNumber: billNoField.confidence,
      billDate: dateField.confidence,
      taxableValue: taxableField.confidence,
      gstPercent: gstPercentField.confidence,
      cgstAmount: cgstField.confidence,
      sgstAmount: sgstField.confidence,
      igstAmount: igstField.confidence,
      cessAmount: cessField.confidence,
      totalAmount: totalField.confidence,
      tdsSection: tdsSectionField.confidence,
      tdsRate: tdsRateField.confidence,
      tdsAmount: tdsAmountField.confidence,
      suggestedBudgetHead: suggestionField.confidence,
    };
    const documentFingerprint = buildDocumentFingerprint({
      billNumber: billNoField.value as string | null,
      billDate: dateField.value as string | null,
      totalAmount: totalField.value as number | null,
    });

    return NextResponse.json({
      vendorName: vendorField.value,
      gstin: gstinField.value,
      billNumber: billNoField.value,
      billDate: dateField.value,
      taxableValue: taxableField.value,
      currency: currencyField.value,
      gstPercent: gstPercentField.value,
      cgstAmount: cgstFinal,
      sgstAmount: sgstFinal,
      igstAmount: igstFinal,
      cessAmount: cessField.value,
      totalAmount: totalField.value,
      tdsApplicable,
      tdsSection: tdsSectionField.value,
      tdsRate: tdsRateField.value,
      tdsAmount: tdsAmountField.value,
      suggestedBudgetHead: suggestionField.value,
      rawNumbers,
      systemNote: note,
      fieldConfidence,
      documentFingerprint,
    });
  } catch (error) {
    console.error('[bill-ocr-extract] Extraction failed:', error);
    return NextResponse.json({ error: 'The bill form could not be read. Upload a clearer image.' }, { status: 500 });
  }
}
