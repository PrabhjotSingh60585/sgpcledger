'use client';

import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { firebaseApp } from '@/firebase/firebase';
import { v4 as uuidv4 } from 'uuid';

export async function uploadPurchaseDocument(
  dataUrl: string,
  fileType: string,
  branchId: string,
  userId: string,
): Promise<string> {
  const bucket = firebaseApp.options.storageBucket;
  if (!bucket) {
    throw new Error('Firebase Storage is not configured. Set NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET and deploy the project storage.rules before uploading purchase documents.');
  }
  if (!branchId || !userId) throw new Error('A branch and signed-in user are required to upload purchase documents.');

  const match = dataUrl.match(/^data:([^;,]+);base64,([\s\S]+)$/);
  if (!match) throw new Error('The purchase document could not be decoded for upload.');
  const contentType = match[1];
  if (fileType && fileType !== contentType) throw new Error('The selected file type does not match its document data.');
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(contentType)) {
    throw new Error('Purchase documents must be PDF, JPEG, or PNG files.');
  }

  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);

  const fileExtension = contentType === 'application/pdf' ? 'pdf' : contentType === 'image/png' ? 'png' : 'jpg';
  const fileRef = ref(
    getStorage(firebaseApp, `gs://${bucket}`),
    `purchase-orders/${branchId}/${userId}/${uuidv4()}.${fileExtension}`,
  );
  const uploaded = await uploadBytes(fileRef, new Blob([bytes], { type: contentType }), { contentType });
  return getDownloadURL(uploaded.ref);
}
