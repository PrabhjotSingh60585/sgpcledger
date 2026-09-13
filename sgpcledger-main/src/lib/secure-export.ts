import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { doc, setDoc, Firestore } from 'firebase/firestore';
import { SecureDocumentLog } from './types';

// Utility to generate a SHA-256 hash of a string
export async function generateChecksum(text: string) {
  const msgBuffer = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function generateSecurePdf(
  db: Firestore | null,
  docInstance: any, // jsPDF instance
  title: string,
  userId: string,
  branchId: string,
  verificationBaseUrl: string = ''
): Promise<any> {
  const docId = uuidv4();
  const timestamp = new Date().toISOString();
  
  // Use a sensible default if baseUrl is empty
  const baseUrl = verificationBaseUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://ledger.sgpc.net');
  
  const checksumString = `${docId}|${title}|${timestamp}|${userId}`;
  const checksum = await generateChecksum(checksumString);
  
  const qrUrl = `${baseUrl}/verify?id=${docId}`;
  
  try {
    // Generate QR Code Data URL
    const qrDataUrl = await QRCode.toDataURL(qrUrl, { margin: 1, width: 100 });
    
    // Apply footer with QR code to all pages
    const pageCount = docInstance.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      docInstance.setPage(i);
      const pageSize = docInstance.internal.pageSize;
      const pageWidth = pageSize.width ? pageSize.width : pageSize.getWidth();
      const pageHeight = pageSize.height ? pageSize.height : pageSize.getHeight();
      
      // Draw line
      docInstance.setDrawColor(200, 200, 200);
      docInstance.line(40, pageHeight - 60, pageWidth - 40, pageHeight - 60);
      
      // Add QR Code
      docInstance.addImage(qrDataUrl, 'PNG', pageWidth - 90, pageHeight - 55, 40, 40);
      
      // Add Security Text
      docInstance.setFontSize(8);
      docInstance.setTextColor(100, 100, 100);
      docInstance.text(`Secure Document ID: ${docId}`, 40, pageHeight - 45);
      docInstance.text(`Generated On: ${new Date(timestamp).toLocaleString()}`, 40, pageHeight - 35);
      docInstance.text(`Scan QR code or visit ${baseUrl.replace('https://', '').replace('http://', '')}/verify to check authenticity`, 40, pageHeight - 25);
    }
    
    // Save log to Firestore
    if (db) {
      const logData: SecureDocumentLog = {
        id: docId,
        type: 'PDF',
        title,
        generatedBy: userId,
        branchId,
        timestamp,
        checksum
      };
      await setDoc(doc(db, 'secure_documents', docId), logData);
    }
  } catch (error) {
    console.error("Error generating secure PDF stamp:", error);
  }
  
  return docInstance;
}
