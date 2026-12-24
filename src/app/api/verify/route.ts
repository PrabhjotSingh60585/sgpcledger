import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { SecureDocumentLog } from '@/lib/types';

export const dynamic = 'force-dynamic';

function cleanDocumentId(rawId: string | null): string {
  if (!rawId) return '';
  let id = rawId.trim();

  // Try parsing JSON if input is encoded as JSON string
  if (id.startsWith('{') && id.endsWith('}')) {
    try {
      const parsed = JSON.parse(id);
      if (parsed.id || parsed.docId || parsed.code) {
        id = String(parsed.id || parsed.docId || parsed.code).trim();
      }
    } catch (_) {}
  }

  // If input is a URL or query string, extract the target param
  if (id.includes('?') || id.startsWith('http://') || id.startsWith('https://')) {
    try {
      const urlToParse = id.startsWith('http') ? id : `https://www.sgpcledger.org/${id.replace(/^\//, '')}`;
      const parsedUrl = new URL(urlToParse);
      const extracted = parsedUrl.searchParams.get('id') || parsedUrl.searchParams.get('docId') || parsedUrl.searchParams.get('code');
      if (extracted) {
        id = extracted.trim();
      } else {
        const parts = parsedUrl.pathname.split('/').filter(Boolean);
        if (parts.length > 0 && parts[parts.length - 1] !== 'verify') {
          id = parts[parts.length - 1];
        }
      }
    } catch (_) {
      const match = id.match(/[?&](?:id|docId|code)=([a-zA-Z0-9_-]+)/i);
      if (match && match[1]) id = match[1];
    }
  }

  // Strip prefixes like SGPC_DOC:, DOC:, ID:
  id = id.replace(/^(SGPC_DOC:|DOC:|ID:|SGPC:)/i, '').trim();
  id = id.replace(/^["']|["']$/g, '').trim();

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

    // 1. Direct document lookup by exact docId and lowercase docId
    let docRef = adminDb.collection('secure_documents').doc(docId);
    let snap = await docRef.get();

    if (!snap.exists && docId !== docId.toLowerCase()) {
      docRef = adminDb.collection('secure_documents').doc(docId.toLowerCase());
      snap = await docRef.get();
    }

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

    // 2. Lookup by id field in document body
    const idFieldQuery = await adminDb
      .collection('secure_documents')
      .where('id', '==', docId)
      .limit(1)
      .get();

    if (!idFieldQuery.empty) {
      const foundDoc = idFieldQuery.docs[0];
      const foundData = foundDoc.data() as SecureDocumentLog;
      return NextResponse.json({
        success: true,
        document: {
          ...foundData,
          id: foundDoc.id || foundData.id,
        },
      });
    }

    if (docId !== docId.toLowerCase()) {
      const idLowerQuery = await adminDb
        .collection('secure_documents')
        .where('id', '==', docId.toLowerCase())
        .limit(1)
        .get();

      if (!idLowerQuery.empty) {
        const foundDoc = idLowerQuery.docs[0];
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

    // 3. Lookup by SHA-256 Checksum (if 64 hex characters)
    if (docId.length === 64) {
      const checksumQuery = await adminDb
        .collection('secure_documents')
        .where('checksum', '==', docId.toLowerCase())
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

    // 4. Short 6-to-16 character ID prefix lookup (as printed on document footers)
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

      // Also try uppercase prefix
      const prefixUpper = docId.toUpperCase();
      const prefixUpperQuery = await adminDb
        .collection('secure_documents')
        .where('id', '>=', prefixUpper)
        .where('id', '<=', prefixUpper + '\uf8ff')
        .limit(5)
        .get();

      if (!prefixUpperQuery.empty) {
        const foundDoc = prefixUpperQuery.docs[0];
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
  } catch (error: unknown) {
    console.error('Document verification error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Verification service failed.' },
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
  } catch (error: unknown) {
    console.error('Document registration error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to register document.' },
      { status: 500 }
    );
  }
}
