import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { getAdminRequestContext } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function POST(request: NextRequest) {
  try {
    const context = await getAdminRequestContext(request);
    if (!context) return NextResponse.json({ error: 'Please sign in again before verifying this document.' }, { status: 401 });

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'Automatic document verification is unavailable. Upload is blocked until OCR is configured.' }, { status: 503 });

    const form = await request.formData();
    const file = form.get('image');
    const expectedKey = form.get('expectedKey');
    if (typeof expectedKey !== 'string' || !/^\d{8}$/.test(expectedKey)) {
      return NextResponse.json({ error: 'This purchase order does not have a valid 8-digit audit key.' }, { status: 400 });
    }
    if (!(file instanceof File) || !ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: 'Upload a clear JPG, PNG or WEBP image. PDF files must be converted to page images before verification.' }, { status: 415 });
    }
    if (!file.size || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Each scanned page must be a non-empty image smaller than 4 MB.' }, { status: 413 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const dataUrl = `data:${file.type};base64,${bytes.toString('base64')}`;
    const openai = new OpenAI({ apiKey });
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 180,
      messages: [
        {
          role: 'system',
          content: 'You are a strict OCR engine for institutional physical bill security. Inspect the entire document image and transcribe every clearly visible contiguous sequence of exactly 8 digits, preserving leading zeroes. Do not infer, repair, complete, or guess digits. Ignore numbers that are not fully legible. Return JSON only: {"eightDigitSequences":["12345678"]}. If none are clearly visible return an empty array. This is OCR only; do not decide whether the document is genuine.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Read every clearly visible exact 8-digit sequence on this uploaded bill page. Do not infer obscured digits.' },
            { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
          ],
        },
      ],
      response_format: { type: 'json_object' },
    });

    const raw = response.choices[0]?.message?.content || '{}';
    let parsed: { eightDigitSequences?: unknown };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: 'OCR could not confidently read this page. Upload a clearer scan.' }, { status: 422 });
    }
    const sequences = Array.isArray(parsed.eightDigitSequences)
      ? parsed.eightDigitSequences.filter((value): value is string => typeof value === 'string' && /^\d{8}$/.test(value))
      : [];
    const matched = sequences.includes(expectedKey);

    return NextResponse.json({
      matched,
      extractedKey: matched ? expectedKey : null,
      reason: matched ? null : sequences.length ? 'The required purchase security key was not found on this page.' : 'No clearly readable 8-digit security key was found on this page.',
    });
  } catch (error) {
    console.error('[physical-bill-ocr] Verification failed:', error);
    return NextResponse.json({ error: 'The document could not be verified. Upload is blocked; please retry with a clearer image.' }, { status: 500 });
  }
}
