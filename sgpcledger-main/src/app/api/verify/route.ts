import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { SecureDocumentLog } from '@/lib/types';

export const dynamic = 'force-dynamic';

function cleanDocumentId(rawId: string | null): string {
  if (!rawId) return '';
  let id = rawId.trim();

  // If someone passed a full URL, extract the query param
  if (id.includes('verify?id=') || id.includes('verify?docId=')) {
    try {
      const parsedUrl = new URL(id.startsWith('http') ? id : `https://sgpcledger.org/${id.replace(/^\//, '')}`);
      const extracted = parsedUrl.searchParams.get('id') || parsedUrl.searchParams.get('docId') || parsedUrl.searchParams.get('code');
      if (extracted) id = extracted.trim();
    } catch (_) {
      const match = id.match(/[?&](?:id|docId|code)=([a-zA-Z0-9_-]+)/);
      if (match && match[1]) id = match[1];
    }
  }

  // Strip prefixes like SGPC_DOC: or ID:
  id = id.replace(/^(SGPC_DOC:|DOC:|ID:)/i, '').trim();

  return id;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rawId = url.searchParams.get('id') || url.searchParams.get('docId') || url.searchParams.get('code');
    const docId = cleanDocumentId(rawId);

    if (!docId) {
      return NextResponse.json(
        { success: false, error: 'Document ID or QR code signature is required.' },
        { status: 400 }
      );
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json(
        { success: false, error: 'Database service is currently initializing. Please try again.' },
        { status: 503 }
      );
    }

    // 1. Direct document lookup by exact docId
    const docRef = adminDb.collection('secure_documents').doc(docId);
    const snap = await docRef.get();

    if (snap.exists) {
      const data = snap.data() as SecureDocumentLog;
      return NextResponse.json({
        success: true,
        document: {
          ...data,
          id: snap.id || data.id,
        },
      });
    }

    // 2. Lookup by SHA-256 Checksum (if 64 hex characters)
    if (docId.length === 64) {
      const checksumQuery = await adminDb
        .collection('secure_documents')
        .where('checksum', '==', docId)
        .limit(1)
        .get();

      if (!checksumQuery.empty) {
        const foundDoc = checksumQuery.docs[0];
        const foundData = foundDoc.data() as SecureDocumentLog;
        return NextResponse.json({
          success: true,
          document: {
            ...foundData,
            id: foundDoc.id || foundData.id,
          },
        });
      }
    }

    // 3. Short 8-character ID prefix lookup (as printed on document footers)
    if (docId.length >= 6 && docId.length <= 16) {
      const prefix = docId.toLowerCase();
      const prefixQuery = await adminDb
        .collection('secure_documents')
        .where('id', '>=', prefix)
        .where('id', '<=', prefix + '\uf8ff')
        .limit(5)
        .get();

      if (!prefixQuery.empty) {
        const foundDoc = prefixQuery.docs[0];
        const foundData = foundDoc.data() as SecureDocumentLog;
        return NextResponse.json({
          success: true,
          document: {
            ...foundData,
            id: foundDoc.id || foundData.id,
          },
        });
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Document record not found. This QR code may be counterfeit or the document has not yet been registered in the SGPC Ledger.',
      },
      { status: 404 }
    );
  } catch (error: any) {
    console.error('Document verification error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Verification service failed.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const logData = body.logData || body;

    if (!logData || !logData.id) {
      return NextResponse.json(
        { success: false, error: 'Valid document log data with ID is required.' },
        { status: 400 }
      );
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json(
        { success: false, error: 'Database service is currently initializing.' },
        { status: 503 }
      );
    }

    const docId = cleanDocumentId(logData.id);
    const sanitizedLog: SecureDocumentLog = {
      ...logData,
      id: docId,
      timestamp: logData.timestamp || new Date().toISOString(),
    };

    await adminDb.collection('secure_documents').doc(docId).set(sanitizedLog, { merge: true });

    return NextResponse.json({
      success: true,
      message: 'Secure document registered successfully.',
      id: docId,
    });
  } catch (error: any) {
    console.error('Document registration error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to register document.' },
      { status: 500 }
    );
  }
}
