const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { PDFDocument } = require('pdf-lib');

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  return origResolve.call(this, request, parent, isMain, options);
};

const source = relativePath => fs.readFileSync(path.resolve(__dirname, '..', relativePath), 'utf8');

function loadTypeScriptModule(relativePath) {
  if (!require.extensions['.ts']) {
    require.extensions['.ts'] = (loadedModule, filename) => {
      const sourceCode = fs.readFileSync(filename, 'utf8');
      const output = ts.transpileModule(sourceCode, {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText;
      loadedModule._compile(output, filename);
    };
  }
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

test('purchase requisition requires an uploaded form, OCR result, and explicit human confirmation', () => {
  const component = source('src/app/dashboard/bill-management/create-po-dialog.tsx');
  assert.match(component, /documents: z\.array\(poDocumentSchema\)\.min\(1/);
  assert.match(component, /fetch\('\/api\/requisition-ocr'/);
  assert.match(component, /setRequisitionOcrResult\(extracted as RequisitionOcrResult\)/);
  assert.match(component, /requisitionOcrResult && !requisitionOcrConfirmed/);
  assert.match(component, /Confirm requisition OCR review/);
});

test('committee assignment requires member email and notifies the assigned recipients', () => {
  const component = source('src/app/dashboard/bill-management/assign-committee-dialog.tsx');
  assert.match(component, /recipients\.length !== committeeMembers\.length/);
  assert.match(component, /valid, unique email address/);
  assert.match(component, /sendPurchaseOrderStatusNotificationAction/);
  assert.match(component, /recipientEmails:\s*recipients/);
});

test('committee invoice OCR requires review before saving extracted tax values', () => {
  const component = source('src/app/dashboard/bill-management/committee-bill-upload-dialog.tsx');
  assert.match(component, /scanBillImage/);
  assert.match(component, /ocr\.status === 'done' && !ocrConfirmed/);
  assert.match(component, /extracted\.taxAmount/);
  assert.match(component, /extracted\.totalAmount/);
});

test('store receipt requires two OCR-reviewed scans and a mapped transactional ledger post', () => {
  const component = source('src/app/dashboard/bill-management/store-receipt-dialog.tsx');
  const context = source('src/context/data-context.tsx');
  assert.match(component, /proofFront: z\.object/);
  assert.match(component, /proofBack: z\.object/);
  assert.match(component, /scanReceiptImage/);
  assert.match(component, /receiptOcr && !receiptOcrConfirmed/);
  assert.match(component, /Confirm store receipt OCR review/);
  assert.match(component, /await addPurchaseStoreLedgerEntries\(po\.id, ledgerEntries\)/);
  assert.match(context, /await runTransaction\(db, async transaction =>/);
  assert.match(context, /purchase_\$\{purchaseOrderId\}_\$\{entry\.itemId\}/);
});

test('branch dossier requires bill and supporting evidence and merges original attachments', () => {
  const component = source('src/app/dashboard/bill-management/branch-dossier-review-dialog.tsx');
  const pdf = source('src/lib/purchase-dossier-pdf.ts');
  assert.match(component, /Final Bill Form Required/);
  assert.match(component, /Supporting Document Required/);
  assert.match(component, /supportingDocs\.length === 0/);
  assert.match(pdf, /PDFDocument\.load\(doc\.output\('arraybuffer'\)\)/);
  assert.match(pdf, /copyPages\(source, source\.getPageIndices\(\)\)/);
  assert.match(pdf, /Original Store Receipt - Back/);
});

test('purchase scans use configured Firebase Storage with branch-scoped access rules', () => {
  const uploader = source('src/lib/purchase-document-storage.ts');
  const rules = source('storage.rules');
  const config = source('firebase.json');
  assert.match(uploader, /NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET/);
  assert.match(uploader, /purchase-orders\/\$\{branchId\}\/\$\{userId\}/);
  assert.match(rules, /request\.auth\.uid == uploaderId/);
  assert.match(rules, /canWriteBranch\(branchId\)/);
  assert.match(config, /"storage":\s*\{\s*"rules":\s*"storage\.rules"/);
});

test('dossier PDF contains uploaded PDF pages in addition to the purchase summary', async () => {
  const { generatePurchaseDossierPdf } = loadTypeScriptModule('src/lib/purchase-dossier-pdf.ts');
  const attachment = await PDFDocument.create();
  attachment.addPage([300, 400]);
  const attachmentUrl = await attachment.saveAsBase64({ dataUri: true });

  const generated = await generatePurchaseDossierPdf({
    id: 'purchase_12345678',
    branchId: 'branch_1',
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'branch_user',
    status: 'Pending Final Branch Verification',
    items: [],
    purpose: 'Test purchase',
    documents: [{
      id: 'support_1',
      stage: 'review',
      type: 'Supporting Document',
      url: attachmentUrl,
      fileType: 'application/pdf',
      fileName: 'quotation.pdf',
      uploadedBy: 'branch_user',
      uploadedAt: '2026-01-01T00:00:00.000Z',
    }],
  });
  const merged = await PDFDocument.load(Buffer.from(generated.dataUrl.split(',')[1], 'base64'));
  assert.ok(merged.getPageCount() >= 8, 'The output should contain the summary, attachment label, and original PDF page.');
});
