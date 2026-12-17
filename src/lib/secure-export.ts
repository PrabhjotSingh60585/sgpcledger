import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { doc, getDoc, setDoc, Firestore } from 'firebase/firestore';
import { SecureDocumentLog } from './types';

// Utility to generate a SHA-256 hash of a string
export async function generateChecksum(text: string) {
  const msgBuffer = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export function isRawId(val?: string | null): boolean {
  if (!val) return true;
  const s = val.trim();
  if (s === 'Unknown' || s === 'unknown' || s === 'system' || s === 'authorized-user' || s === 'central' || s === 'all') return true;
  if (s.includes('@')) return true; // email address
  if (s.length >= 20 && /^[a-zA-Z0-9_-]+$/.test(s) && !s.includes(' ')) return true; // Firebase UID
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return true; // UUID
  return false;
}

export async function resolveBranchName(
  db: Firestore | null,
  branchId?: string | null,
  userId?: string | null,
  explicitBranchName?: string | null
): Promise<string> {
  // 1. If explicit branch name is provided and is NOT a raw UID/email
  if (explicitBranchName && !isRawId(explicitBranchName)) {
    return explicitBranchName.trim();
  }

  // 2. Check known canonical branch identifiers (like Baba Ajapal Singh)
  const isBabaAjapal = 
    branchId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || 
    userId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' ||
    branchId === 'babaajapalsingh@gmail.com' ||
    branchId === 'babaajapalsingh@gamil.com' ||
    explicitBranchName === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' ||
    explicitBranchName === 'babaajapalsingh@gmail.com';

  if (isBabaAjapal) {
    return 'Baba Ajapal Singh Branch Desk';
  }

  // 3. Check browser localStorage for active user profile or branch name
  if (typeof window !== 'undefined') {
    try {
      const storedProfile = localStorage.getItem('currentUserProfile') || localStorage.getItem('userProfile');
      if (storedProfile) {
        const p = JSON.parse(storedProfile);
        const candidate = p.branchName || (p.role === 'branch' ? p.displayName : null) || p.name;
        if (candidate && !isRawId(candidate)) {
          return candidate.trim();
        }
      }
      const localBranch = localStorage.getItem('sgpc_branch_name') || localStorage.getItem('selectedBranchName');
      if (localBranch && !isRawId(localBranch)) {
        return localBranch.trim();
      }
    } catch {}
  }

  // 4. Query Firestore if available
  if (db) {
    // Check 'branches' collection
    if (branchId && !isRawId(branchId) && branchId !== 'Unknown') {
      return branchId;
    }
    if (branchId && branchId !== 'Unknown') {
      try {
        const branchSnap = await getDoc(doc(db, 'branches', branchId));
        if (branchSnap.exists()) {
          const bData = branchSnap.data();
          const name = bData?.name || bData?.branchName;
          if (name && !isRawId(name)) return name.trim();
        }
      } catch {}
      try {
        const userSnap = await getDoc(doc(db, 'users', branchId));
        if (userSnap.exists()) {
          const uData = userSnap.data();
          const name = uData?.branchName || uData?.displayName || uData?.name;
          if (name && !isRawId(name)) return name.trim();
        }
      } catch {}
    }

    if (userId && userId !== 'Unknown' && userId !== branchId) {
      try {
        const userSnap = await getDoc(doc(db, 'users', userId));
        if (userSnap.exists()) {
          const uData = userSnap.data();
          const name = uData?.branchName || (uData?.role === 'branch' ? uData?.displayName : null) || uData?.name;
          if (name && !isRawId(name)) return name.trim();
        }
      } catch {}
    }
  }

  // 5. Fallback for central / all
  if (branchId === 'central' || branchId === 'all') {
    return 'SGPC Central Administration';
  }

  // 6. Generic friendly default
  return 'SGPC Institutional Branch';
}

export interface SecurePdfOptions {
  verificationBaseUrl?: string;
  creatorName?: string;
  creatorEmail?: string;
  creatorRole?: string;
  branchName?: string;
  approvalStatus?: 'Draft' | 'Submitted' | 'Branch Approved' | 'Admin Sanctioned' | 'Rejected' | 'Approved' | 'Revised' | 'Cancelled' | 'Archived' | 'Superseded';
  isApproved?: boolean;
  approvedBy?: string;
  approverName?: string;
  approverRole?: string;
  approverEmail?: string;
  approvedAt?: string;
  signatoryAuthority?: string;
  approvalRemarks?: string;
  institutionName?: string;
  metadata?: Record<string, unknown>;
  suppressTopStamp?: boolean;
}

export async function generateSecurePdf(
  db: Firestore | null,
  docInstance: any, // jsPDF instance
  title: string,
  userId: string,
  branchId: string,
  optionsOrBaseUrl?: string | SecurePdfOptions
): Promise<any> {
  const docId = uuidv4();
  const timestamp = new Date().toISOString();

  // Normalize options
  const options: SecurePdfOptions =
    typeof optionsOrBaseUrl === 'string'
      ? { verificationBaseUrl: optionsOrBaseUrl }
      : optionsOrBaseUrl || {};
  
  // Resolve genuine human-readable Branch Name
  const branchDisplay = await resolveBranchName(db, branchId, userId, options.branchName);
  
  // Use a sensible default if baseUrl is empty. If running locally or desktop loopback, fallback to public verification domain
  let baseUrl = options.verificationBaseUrl;
  if (!baseUrl) {
    if (typeof window !== 'undefined') {
      const isLocal = ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(window.location.hostname);
      baseUrl = isLocal ? 'https://www.sgpcledger.org' : window.location.origin;
    } else {
      baseUrl = 'https://www.sgpcledger.org';
    }
  }
  
  const checksumString = `${docId}|${title}|${timestamp}|${userId}|${branchId}`;
  const checksum = await generateChecksum(checksumString);
  
  const qrUrl = `${baseUrl}/verify?id=${docId}`;
  
  try {
    // Generate QR Code Data URL with clean high-contrast presentation
    const qrDataUrl = await QRCode.toDataURL(qrUrl, { 
      margin: 1, 
      width: 120,
      color: {
        dark: '#081b33',
        light: '#ffffff'
      }
    });
    
    // Apply footer with QR code to all pages
    const pageCount = docInstance.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      docInstance.setPage(i);
      const pageSize = docInstance.internal.pageSize;
      const pageWidth = pageSize.width ? pageSize.width : pageSize.getWidth();
      const pageHeight = pageSize.height ? pageSize.height : pageSize.getHeight();
      
      // Draw security rule
      docInstance.setDrawColor(210, 215, 225);
      docInstance.setLineWidth(0.75);
      docInstance.line(30, pageHeight - 55, pageWidth - 30, pageHeight - 55);
      
      // Embed high-clarity QR Code in the upper side corner
      docInstance.addImage(qrDataUrl, 'PNG', pageWidth - 60, 15, 45, 45);
      
      // QR Details
      docInstance.setFontSize(6);
      docInstance.setTextColor(100, 116, 139);
      docInstance.text('SCAN TO VERIFY', pageWidth - 37.5, 64, { align: 'center' });
      docInstance.text(`ID: ${docId.substring(0, 8).toUpperCase()}`, pageWidth - 37.5, 68, { align: 'center' });
      
      // Security Meta & Real-time Verification Text (only if not suppressed by custom document headers)
      if (!options.suppressTopStamp) {
        docInstance.setFontSize(7.5);
        docInstance.setTextColor(70, 80, 95);
        
        const approvalTag = options.approvalStatus || (options.isApproved ? 'Branch Approved' : 'Real-Time Tracked');
        
        docInstance.text(`SGPC SECURE DOC ID: ${docId}`, 30, 20);
        docInstance.text(`BRANCH: ${branchDisplay}`, 30, 29);
        docInstance.text(`STATUS: [${approvalTag}]  |  DATE: ${new Date(timestamp).toLocaleString('en-IN')}`, 30, 38);
      }
    }
    
    // Save log to Firestore collection 'secure_documents' (dual strategy: client-side + server API fallback)
    const logData: SecureDocumentLog = {
      id: docId,
      type: 'PDF',
      title,
      generatedBy: userId,
      creatorName: (!isRawId(options.creatorName) ? options.creatorName : null) || branchDisplay,
      creatorEmail: options.creatorEmail || (userId.includes('@') ? userId : undefined),
      creatorRole: options.creatorRole || 'Branch User',
      branchId,
      branchName: branchDisplay,
      timestamp,
      checksum,
      approvalStatus: options.approvalStatus || (options.isApproved ? 'Branch Approved' : 'Submitted'),
      isApproved: options.isApproved !== undefined 
        ? options.isApproved 
        : (options.approvalStatus === 'Approved' || options.approvalStatus === 'Admin Sanctioned' || options.approvalStatus === 'Branch Approved'),
      approvedBy: options.approvedBy || userId,
      approverName: options.approverName || (!isRawId(options.creatorName) ? options.creatorName : null) || branchDisplay,
      approverRole: options.approverRole || 'Branch Manager / Accounts Incharge',
      approverEmail: options.approverEmail,
      approvedAt: options.approvedAt || timestamp,
      signatoryAuthority: options.signatoryAuthority || 'SGPC Institutional Authority',
      approvalRemarks: options.approvalRemarks || 'Certified authentic and registered in SGPC institutional ledger stream.',
      institutionName: options.institutionName || 'Shiromani Gurdwara Parbandhak Committee',
      metadata: options.metadata || {},
    };

    if (db) {
      try {
        await setDoc(doc(db, 'secure_documents', docId), logData);
      } catch (clientErr) {
        console.warn('Client Firestore document save notice, fallback to server API:', clientErr);
      }
    }

    // Always register with server API via Admin SDK to bypass rule/permission issues
    try {
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        await fetch('/api/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ logData }),
        }).catch((err) => console.warn('Server verify registration warning:', err));
      }
    } catch (_) {}
  } catch (error) {
    console.error("Error generating secure PDF stamp:", error);
  }
  
  return docInstance;
}

/**
 * Updates an existing secure document's approval status in real time.
 * Triggers instant real-time UI updates on any active /verify page listeners.
 */
export async function updateSecureDocumentApproval(
  db: Firestore,
  docId: string,
  approvalDetails: {
    approvalStatus: 'Draft' | 'Submitted' | 'Branch Approved' | 'Admin Sanctioned' | 'Rejected' | 'Approved' | 'Revised' | 'Cancelled' | 'Archived' | 'Superseded';
    isApproved: boolean;
    approvedBy: string;
    approverName?: string;
    approverRole?: string;
    approverEmail?: string;
    approvedAt?: string;
    signatoryAuthority?: string;
    approvalRemarks?: string;
  }
): Promise<void> {
  if (!docId) return;
  const payload = {
    ...approvalDetails,
    approvedAt: approvalDetails.approvedAt || new Date().toISOString(),
  };

  if (db) {
    try {
      const docRef = doc(db, 'secure_documents', docId);
      await setDoc(docRef, payload, { merge: true });
    } catch (e) {
      console.warn('Client updateSecureDocumentApproval error, fallback to server:', e);
    }
  }

  // Also sync via server API
  try {
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logData: { id: docId, ...payload } }),
      }).catch(() => {});
    }
  } catch (_) {}
}
