export type PhysicalBillVerificationResult = {
  matched: boolean;
  extractedKey: string | null;
  reason?: string | null;
};

export async function verifyPhysicalBillDocument(
  dataUrl: string,
  expectedKey: string | undefined,
  idToken: string,
): Promise<PhysicalBillVerificationResult> {
  if (!expectedKey || !/^\d{8}$/.test(expectedKey)) {
    throw new Error('This purchase order has no valid 8-digit security key. Contact the Internal Auditor before uploading.');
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
  form.append('expectedKey', expectedKey);
  const response = await fetch('/api/bill-verification/ocr', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
    body: form,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Automatic security-key scanning failed. Upload rejected.');
  if (result.matched !== true || result.extractedKey !== expectedKey) {
    throw new Error(result.reason || 'Security key does not match this Purchase Order. Upload rejected.');
  }
  return result as PhysicalBillVerificationResult;
}
