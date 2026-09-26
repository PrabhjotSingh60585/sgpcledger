const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

// Verification ID sanitization function identical to route handler
function cleanDocumentId(rawId) {
  if (!rawId) return '';
  let id = rawId.trim();

  if (id.includes('verify?') || id.includes('id=') || id.includes('docId=') || id.includes('code=')) {
    try {
      const parsedUrl = new URL(id.startsWith('http') ? id : `https://sgpcledger.org/${id.replace(/^\//, '')}`);
      const extracted = parsedUrl.searchParams.get('id') || parsedUrl.searchParams.get('docId') || parsedUrl.searchParams.get('code');
      if (extracted) id = extracted.trim();
    } catch (_) {
      const match = id.match(/[?&](?:id|docId|code)=([a-zA-Z0-9_-]+)/);
      if (match && match[1]) id = match[1];
    }
  }

  id = id.replace(/^(SGPC_DOC:|DOC:|ID:)/i, '').trim();
  return id;
}

async function runVerificationTests() {
  console.log('======================================================');
  console.log('SGPC LEDGER DOCUMENT VERIFICATION SYSTEM TEST SUITE');
  console.log('======================================================\n');

  // PART 1: Test ID Sanitization and URL Extraction
  console.log('[UNIT TEST] Testing QR Code String Sanitization...');
  const testCases = [
    { input: 'doc-uuid-12345', expected: 'doc-uuid-12345' },
    { input: '  doc-uuid-12345  ', expected: 'doc-uuid-12345' },
    { input: 'SGPC_DOC:doc-uuid-12345', expected: 'doc-uuid-12345' },
    { input: 'DOC:doc-uuid-12345', expected: 'doc-uuid-12345' },
    { input: 'https://www.sgpcledger.org/verify?id=doc-uuid-12345', expected: 'doc-uuid-12345' },
    { input: 'http://localhost:3000/verify?id=doc-uuid-12345&mode=audit', expected: 'doc-uuid-12345' },
    { input: 'verify?docId=doc-uuid-12345', expected: 'doc-uuid-12345' },
  ];

  for (const tc of testCases) {
    const cleaned = cleanDocumentId(tc.input);
    if (cleaned !== tc.expected) {
      throw new Error(`Sanitization failed for "${tc.input}". Got: "${cleaned}", Expected: "${tc.expected}"`);
    }
  }
  console.log('✓ All 7 QR string sanitization formats passed successfully!\n');

  // PART 2: Database and Admin SDK Verification
  console.log('[DATABASE TEST] Connecting to Firebase Admin SDK...');
  if (getApps().length === 0) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
    const serviceAccountPath = path.resolve(__dirname, '../service-account.json');
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    const options = { projectId };
    if (fs.existsSync(serviceAccountPath)) options.credential = cert(require(serviceAccountPath));
    else if (process.env.FIREBASE_CLIENT_EMAIL && privateKey) {
      options.credential = cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey });
    }
    initializeApp(options);
  }

  const db = getFirestore();
  const testDocId = 'test-audit-' + Date.now();
  const testChecksum = 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890';

  const testPayload = {
    id: testDocId,
    title: 'Automated Audit Verification Test Document',
    type: 'PDF',
    checksum: testChecksum,
    generatedBy: 'system-test@sgpcledger.org',
    creatorName: 'Automated Test Runner',
    creatorEmail: 'auditor@sgpcledger.org',
    branchId: 'branch-amritsar-main',
    branchName: 'Amritsar Central Branch',
    approvalStatus: 'Branch Approved',
    isApproved: true,
    approverName: 'Secretary Accounts',
    approverRole: 'Branch Incharge',
    timestamp: new Date().toISOString(),
    approvedAt: new Date().toISOString()
  };

  try {
    // 1. Create document in secure_documents collection
    console.log(`Writing test document "${testDocId}" to secure_documents collection...`);
    await db.collection('secure_documents').doc(testDocId).set(testPayload);
    console.log('✓ Document successfully registered in secure_documents!\n');

    // 2. Query by exact ID
    console.log('Testing lookup by exact document ID...');
    const exactSnap = await db.collection('secure_documents').doc(testDocId).get();
    if (!exactSnap.exists) throw new Error('Document not found by exact ID!');
    console.log(`✓ Exact ID lookup verified. Document Title: "${exactSnap.data().title}"\n`);

    // 3. Query by 64-char Checksum
    console.log('Testing lookup by SHA-256 Checksum...');
    const checksumQuery = await db.collection('secure_documents').where('checksum', '==', testChecksum).limit(1).get();
    if (checksumQuery.empty) throw new Error('Document not found by checksum query!');
    console.log(`✓ Checksum query verified. Found document with ID: "${checksumQuery.docs[0].id}"\n`);

    // 4. Query by short prefix
    console.log('Testing lookup by short ID prefix...');
    const prefix = testDocId.slice(0, 10);
    const prefixQuery = await db.collection('secure_documents').where('id', '>=', prefix).where('id', '<=', prefix + '\uf8ff').limit(1).get();
    if (prefixQuery.empty) throw new Error('Document not found by prefix query!');
    console.log(`✓ Prefix query verified. Found document ID: "${prefixQuery.docs[0].id}"\n`);

    // 5. Cleanup test document
    console.log('Cleaning up test document...');
    await db.collection('secure_documents').doc(testDocId).delete();
    console.log('✓ Test document safely cleaned up.\n');

    console.log('======================================================');
    console.log('✓ ALL DOCUMENT VERIFICATION TESTS PASSED SUCCESSFULLY!');
    console.log('======================================================');
  } catch (err) {
    console.error('Test error:', err);
    process.exit(1);
  }
}

runVerificationTests();
