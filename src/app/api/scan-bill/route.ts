import { NextResponse } from 'next/server';
import { SGPC_BUDGET_HEADS, findBudgetHead } from '@/lib/sgpc-budget-heads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_OCR_CHARS = 20000;

const SYSTEM_PROMPT = `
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

interface ScanProvider {
  name: string;
  url: string;
  model: string;
  getKey: () => string | undefined;
  supportsJsonMode: boolean;
}

// Provider cascade: 1. Groq -> 2. Mistral -> 3. keyless fallback
const PROVIDERS: ScanProvider[] = [
  {
    name: 'GroqCloud',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    getKey: () => process.env.GROQ_API_KEY,
    model: 'llama-3.3-70b-versatile',
    supportsJsonMode: true,
  },
  {
    name: 'MistralFree',
    url: 'https://api.mistral.ai/v1/chat/completions',
    getKey: () => process.env.MISTRAL_API_KEY,
    model: 'mistral-small-latest',
    supportsJsonMode: true,
  },
  {
    name: 'PollinationsKeyless',
    url: 'https://text.pollinations.ai/openai',
    getKey: () => process.env.SCAN_BILL_KEYLESS_FALLBACK === 'false' ? undefined : 'free-unlimited-fallback',
    model: 'openai',
    supportsJsonMode: false,
  },
];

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

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
}

function toText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeInvoiceDate(value: unknown): string | null {
  const raw = toText(value);
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

// Keep the model honest: only codes from SGPC_BUDGET_HEADS survive.
function normalizeBill(raw: unknown): ScannedBill {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const head = findBudgetHead(toText(source.budgetHeadCode))
    || SGPC_BUDGET_HEADS.find(candidate => candidate.name === toText(source.budgetHeadName))
    || null;

  return {
    vendorName: toText(source.vendorName),
    gstin: toText(source.gstin) || null,
    invoiceNumber: toText(source.invoiceNumber),
    invoiceDate: normalizeInvoiceDate(source.invoiceDate),
    totalAmount: toNumber(source.totalAmount),
    taxAmount: toNumber(source.taxAmount),
    budgetHeadCode: head?.code ?? '',
    budgetHeadName: head?.name ?? toText(source.budgetHeadName),
    confidence: Math.max(0, Math.min(100, Math.round(toNumber(source.confidence)))),
    narration: toText(source.narration),
  };
}

function parseModelJson(content: string): unknown {
  const withoutFences = content.replace(/```json|```/gi, '').trim();
  return JSON.parse(withoutFences);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { rawOcrText?: string; branchCode?: string };
    const rawOcrText = typeof body.rawOcrText === 'string' ? body.rawOcrText : '';

    if (rawOcrText.trim().length < 5) {
      return NextResponse.json({ error: 'OCR text is empty or unreadable.' }, { status: 400 });
    }

    const ocrText = rawOcrText.slice(0, MAX_OCR_CHARS);
    let lastError: string | null = null;

    for (const provider of PROVIDERS) {
      const apiKey = provider.getKey();
      if (!apiKey) continue;

      try {
        const response = await fetch(provider.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: provider.model,
            temperature: 0.1,
            ...(provider.supportsJsonMode ? { response_format: { type: 'json_object' } } : {}),
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              {
                role: 'user',
                content: `Branch: ${body.branchCode || 'HQ'}\nRaw OCR Bill Text:\n${ocrText}`,
              },
            ],
          }),
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`${provider.name} HTTP ${response.status}: ${errText.slice(0, 300)}`);
        }

        const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
        const content = data.choices?.[0]?.message?.content;
        if (!content) throw new Error(`${provider.name} returned empty content`);

        const bill = normalizeBill(parseModelJson(content));

        if (!bill.budgetHeadCode) {
          throw new Error(`${provider.name} returned no allowed budget head`);
        }

        return NextResponse.json({ success: true, providerUsed: provider.name, data: bill });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`[SGPC-Router] ${provider.name} failed, switching to backup...`, message);
        lastError = message;
      }
    }

    return NextResponse.json(
      { error: 'All AI providers failed.', details: lastError },
      { status: 502 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to scan bill.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
