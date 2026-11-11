import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasPermission } from '@/lib/permission-presets';
import { isValid8DigitKey } from '@/lib/purchase-security-key';
import { validateBillQrPayload } from '@/lib/bill-qr';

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

export async function POST(request: NextRequest) {
  try {
    const context = await getAdminRequestContext(request);
    if (!context) return NextResponse.json({ error: 'Please sign in again before verifying this document.' }, { status: 401 });
    if (!hasPermission('canAccessPurchaseWorkflow', context.profile.role, context.profile.assignedDuties)) {
      return NextResponse.json({ error: 'You do not have permission to verify purchase documents.' }, { status: 403 });
    }

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES + 64 * 1024) {
      return NextResponse.json({ error: 'The scanned page must be smaller than 4 MB.' }, { status: 413 });
    }

    const form = await request.formData();
    const file = form.get('image');
    const purchaseOrderId = form.get('purchaseOrderId');
    if (typeof purchaseOrderId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(purchaseOrderId)) {
      return NextResponse.json({ error: 'A valid Purchase Order is required for document verification.' }, { status: 400 });
    }
    if (!(file instanceof File) || !ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: 'Upload a clear JPG, PNG or WEBP image. PDF files must be converted to page images before verification.' }, { status: 415 });
    }
    if (!file.size || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Each scanned page must be a non-empty image smaller than 4 MB.' }, { status: 413 });
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ error: 'Secure document verification is unavailable. Please contact an administrator.' }, { status: 503 });
    }
    const purchaseOrderSnapshot = await adminDb.collection('purchase_orders').doc(purchaseOrderId).get();
    const purchaseOrder = purchaseOrderSnapshot.data();
    if (!purchaseOrderSnapshot.exists || !purchaseOrder) {
      return NextResponse.json({ error: 'Purchase Order not found. Refresh the page and try again.' }, { status: 404 });
    }

    if (context.isBranch) {
      const branchIdentifiers = [
        context.uid,
        context.profile.branchId,
        context.profile.branchCode,
        context.profile.email,
        context.authEmail,
      ].filter((value): value is string => typeof value === 'string' && value.length > 0)
        .map(value => value.toLowerCase());
      if (!branchIdentifiers.includes(String(purchaseOrder.branchId || '').toLowerCase())) {
        return NextResponse.json({ error: 'You can only verify documents for your own branch.' }, { status: 403 });
      }
    }

    const expectedKey = purchaseOrder.physicalVerificationKey;
    if (typeof expectedKey !== 'string' || !isValid8DigitKey(expectedKey)) {
      return NextResponse.json({ error: 'This purchase order does not have a valid 8-digit audit key.' }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesImageSignature(file.type, bytes)) {
      return NextResponse.json({ error: 'The uploaded file content does not match its image type. Choose a valid JPG, PNG or WEBP scan.' }, { status: 415 });
    }

    const qrPayload = form.get('qrPayload');
    if (typeof qrPayload === 'string') {
      const billData = validateBillQrPayload(qrPayload, purchaseOrderId, expectedKey);
      if (!billData) {
        return NextResponse.json({ error: 'The bill QR code is invalid or does not match this Purchase Order and security key.' }, { status: 422 });
      }
      return NextResponse.json({
        matched: true,
        extractedKey: expectedKey,
        reason: null,
        billData,
      });
    }

    return NextResponse.json({ error: 'A printed PO QR code is required. Attach the QR label to the bill, then upload or scan the page again.' }, { status: 422 });
  } catch (error) {
    console.error('[physical-bill-qr] Verification failed:', error);
    return NextResponse.json({ error: 'The document could not be verified. Upload is blocked; please retry with a clearer image.' }, { status: 500 });
  }
}
