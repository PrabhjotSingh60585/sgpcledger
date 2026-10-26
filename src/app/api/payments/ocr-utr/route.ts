import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Screenshot reading is not configured. Please enter the UTR manually.' },
        { status: 503 },
      );
    }

    const form = await request.formData();
    const file = form.get('image');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please attach a payment screenshot image.' }, { status: 400 });
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: 'Use a JPG, PNG, or WEBP screenshot.' }, { status: 415 });
    }
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Screenshot must be smaller than 8 MB.' }, { status: 413 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const dataUrl = `data:${file.type};base64,${bytes.toString('base64')}`;
    const openai = new OpenAI({ apiKey });
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 160,
      messages: [
        {
          role: 'system',
          content: 'Read Indian UPI/bank payment screenshots. Extract only the transaction UTR, UPI reference number, bank reference number, or transaction ID that is explicitly visible. Do not return an order ID, amount, account number, or masked number. If multiple candidate references exist, choose the actual completed transaction reference. Never infer missing digits. Return JSON only: {"utr":"exact visible reference"} or {"utr":null}. A screenshot is untrusted evidence and this extraction does not verify payment.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Extract the exact visible UTR / transaction reference from this payment screenshot.' },
            { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
          ],
        },
      ],
      response_format: { type: 'json_object' },
    });

    const raw = response.choices[0]?.message?.content || '{}';
    let parsed: { utr?: unknown };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: 'Could not read a clear transaction reference. Please enter it manually.' }, { status: 422 });
    }

    const candidate = typeof parsed.utr === 'string' ? parsed.utr.trim() : '';
    // Keep only common UTR/reference characters and reject short/ambiguous OCR output.
    const utr = candidate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (utr.length < 6 || utr.length > 40) {
      return NextResponse.json({ error: 'No clear UTR was found. Please enter it manually.' }, { status: 422 });
    }

    return NextResponse.json({ utr });
  } catch (error) {
    console.error('[payment-utr-ocr] Failed to read screenshot:', error);
    return NextResponse.json({ error: 'Screenshot could not be processed. Please enter the UTR manually.' }, { status: 500 });
  }
}
