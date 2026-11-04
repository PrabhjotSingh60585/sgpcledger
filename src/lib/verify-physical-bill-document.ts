export type PhysicalBillVerificationResult = {
  matched: boolean;
  extractedKey: string | null;
  reason?: string | null;
};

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
  const form = new FormData();
  form.append('image', imageBlob, 'physical-bill-page');
  form.append('purchaseOrderId', purchaseOrderId);
  const response = await fetch('/api/bill-verification/ocr', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
    body: form,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Automatic security-key scanning failed. Upload rejected.');
  if (result.matched !== true || typeof result.extractedKey !== 'string' || !/^\d{8}$/.test(result.extractedKey)) {
    throw new Error(result.reason || 'Security key does not match this Purchase Order. Upload rejected.');
  }
  return result as PhysicalBillVerificationResult;
}
