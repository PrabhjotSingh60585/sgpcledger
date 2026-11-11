import jsQR from 'jsqr';
import type { BillQrPrefill } from '@/lib/bill-qr';

export type PhysicalBillVerificationResult = {
  matched: boolean;
  extractedKey: string | null;
  reason?: string | null;
  billData?: BillQrPrefill;
};

async function extractBillQrPayload(dataUrl: string): Promise<string | null> {
  const image = new Image();
  image.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Could not read the uploaded bill image.'));
  });

  const scale = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not prepare the bill image for QR scanning.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' });
  if (!decoded) return null;

  try {
    const payload = JSON.parse(decoded.data);
    return payload?.schema === 'SGPC-BILL-V1' ? decoded.data : null;
  } catch {
    return null;
  }
}

export async function verifyPhysicalBillDocument(
  dataUrl: string,
  purchaseOrderId: string | undefined,
  idToken: string,
): Promise<PhysicalBillVerificationResult> {
  if (!purchaseOrderId) {
    throw new Error('A Purchase Order is required before uploading this document.');
  }
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!match) {
    throw new Error('Automatic key scanning currently accepts JPG, PNG or WEBP page images only. Convert each PDF page to a clear image and upload the pages individually.');
  }
  const [, fileType] = match;
  const imageBlob = await (await fetch(dataUrl)).blob();
  if (imageBlob.size > 4 * 1024 * 1024) throw new Error('Each page image must be smaller than 4 MB for secure scanning.');
  const qrPayload = await extractBillQrPayload(dataUrl);
  const form = new FormData();
  form.append('image', imageBlob, 'physical-bill-page');
  form.append('purchaseOrderId', purchaseOrderId);
  if (qrPayload) form.append('qrPayload', qrPayload);
  const response = await fetch('/api/bill-verification/verify-qr', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
    body: form,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Automatic security-key scanning failed. Upload rejected.');
  if (result.matched !== true || typeof result.extractedKey !== 'string' || !/^\d{8}$/.test(result.extractedKey)) {
    throw new Error(result.reason || 'Security key does not match this Purchase Order. Upload rejected.');
  }
  return {
    matched: true,
    extractedKey: result.extractedKey,
    reason: result.reason || null,
    ...(result.billData ? { billData: result.billData as BillQrPrefill } : {}),
  };
}
