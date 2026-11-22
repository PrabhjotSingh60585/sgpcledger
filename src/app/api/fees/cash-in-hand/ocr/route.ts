import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return fail('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) return fail('Complete two-factor verification.', 403);
  const db = getAdminDb();
  if (!db) return fail('Database unavailable.', 503);
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return fail('Written-approval OCR is not configured.', 503);

  let body: FormData;
  try { body = await request.formData(); } catch { return fail('Expected multipart form upload.'); }
  const handoverId = String(body.get('handoverId') || '').trim().slice(0, 200);
  const image = body.get('image');
  if (!handoverId || !(image instanceof File) || !imageTypes.includes(image.type) ||
      image.size < 1 || image.size > MAX_IMAGE_BYTES) {
    return fail('Upload a JPEG, PNG or WebP copy of the signed Principal letter (max 6 MB).');
  }
  const handoverSnap = await db.collection('cash_in_hand_handovers').doc(handoverId).get();
  if (!handoverSnap.exists) return fail('Handover not found.', 404);
  const handover: any = handoverSnap.data();
  const ownBranch = String(principal.branchId || principal.profile?.branchId ||
    principal.profile?.branchCode || (principal.isBranch ? principal.uid : '')).trim();
  if (!principal.isAdmin && !principal.isSuperAdmin && !principal.isExecutive && ownBranch !== handover.branchId) {
    return fail('Cross-branch upload denied.', 403);
  }

  const bytes = Buffer.from(await image.arrayBuffer());
  const hash = createHash('sha256').update(bytes).digest('hex');
  const dataUri = 'data:' + image.type + ';base64,' + bytes.toString('base64');
  let extraction: any;
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct',
        temperature: 0,
        max_tokens: 700,
        messages: [
          { role: 'system', content: 'Read the supplied institutional Principal letter as OCR evidence. Return ONLY a JSON object with keys principalApprovalDetected (boolean), extractedText (string), principalName (string), amount (number or null), documentDate (string or null), notes (string). Principal approval is true only when explicit approval to waive or condone delayed bank cash deposit is visible and a signature/endorsement is visible. Do not infer authenticity; human review is mandatory.' },
          { role: 'user', content: [
            { type: 'text', text: 'Cash handover ID: ' + handoverId + '. Staff: ' + handover.employeeName + '. Handover cash INR ' + handover.amount + '. Extract relevant approval only.' },
            { type: 'image_url', image_url: { url: dataUri } },
          ] },
        ],
      }),
    });
    if (!response.ok) throw new Error('OCR provider refused the document.');
    const raw = await response.json();
    const answer = String(raw.choices?.[0]?.message?.content || '');
    const json = answer.match(/\{[\s\S]*\}/)?.[0];
    if (!json) throw new Error('OCR did not return readable text.');
    extraction = JSON.parse(json);
  } catch (error: any) {
    return fail(error.message || 'Approval OCR failed, no waiver has been issued.', 502);
  }

  // Private storage: documents are never made publicly downloadable.
  const extension = image.type === 'image/png' ? 'png' : image.type === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = 'cash-custody-approvals/' + handover.branchId + '/' + handoverId + '/' + hash + '.' + extension;
  try {
    await getStorage().bucket().file(storagePath).save(bytes, {
      resumable: false, contentType: image.type, metadata: { cacheControl: 'private, no-store' },
    });
  } catch (error) {
    console.error('[cash-in-hand OCR evidence storage]', error);
    return fail('Private document storage is unavailable; approval has not been recorded.', 503);
  }

  const evidenceRef = db.collection('cash_in_hand_ocr_evidence').doc();
  const evidence = {
    branchId: handover.branchId,
    handoverId,
    sha256: hash,
    storagePath,
    principalApprovalDetected: extraction.principalApprovalDetected === true,
    principalName: String(extraction.principalName || '').slice(0, 150),
    extractedText: String(extraction.extractedText || '').slice(0, 2000),
    documentDate: String(extraction.documentDate || '').slice(0, 40),
    amount: Number.isFinite(Number(extraction.amount)) ? Number(extraction.amount) : null,
    notes: String(extraction.notes || '').slice(0, 600),
    uploadedBy: principal.uid,
    createdAt: new Date().toISOString(),
    reviewStatus: 'PENDING_PRINCIPAL_REVIEW',
  };
  await evidenceRef.create(evidence);
  return NextResponse.json({
    success: true, evidenceId: evidenceRef.id, extracted: {
      principalApprovalDetected: evidence.principalApprovalDetected,
      principalName: evidence.principalName,
      extractedText: evidence.extractedText,
      documentDate: evidence.documentDate,
      amount: evidence.amount,
      notes: evidence.notes,
    },
    warning: 'OCR does not authenticate a signature. Principal or Auditor must personally confirm the letter before waiver.',
  });
}
