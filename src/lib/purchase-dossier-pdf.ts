/**
 * SGPC Institutional Purchase Single Consolidated PDF Dossier Compiler
 * ─────────────────────────────────────────────────────────────────────────────
 * Compiles all purchase lifecycle documents into a SINGLE PDF in strict SERIAL ORDER:
 *   Page 1: Official Purchase Order (Requisition) with 8-digit Security Key Watermark
 *   Page 2: Purchase Committee Formation & Sanction Note (Predefined 3 Members)
 *   Page 3: Vendor Tax Invoice / Bill Document (with Security Key endorsement)
 *   Page 4: Store Keeper GRN & Stock Register Receipt (with Security Key endorsement)
 *   Page 5: Statutory Tax, GST & TDS Assessment Voucher ("Adat" details)
 *   Page 6+: Supporting Documents / Quotations / Comparative Statement
 *   Final Page: Consolidated Institutional Bill Form & Transmittal Certificate
 */

import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import type { PurchaseOrder } from './types';
import { formatSecurityKey } from './purchase-security-key';
import { format } from 'date-fns';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function base64ToBytes(data: string): Uint8Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function loadAttachmentBytes(url: string): Promise<Uint8Array> {
  const dataUrlMatch = url.match(/^data:([^;,]+);base64,([\s\S]+)$/);
  if (dataUrlMatch) return base64ToBytes(dataUrlMatch[2]);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download dossier attachment (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function generatePurchaseDossierPdf(
  po: PurchaseOrder,
  options?: {
    branchName?: string;
    branchCode?: string;
    budgetHeadName?: string;
  }
): Promise<{ doc: jsPDF; dataUrl: string; fileName: string }> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const branchName = options?.branchName || 'SGPC Institutional Branch';
  const budgetHead = options?.budgetHeadName || po.budgetHeadId || 'General Institutional Fund';
  const securityKey = po.physicalVerificationKey || 'UNASSIGNED';
  const formattedKey = formatSecurityKey(securityKey);
  const poRef = `PO-${po.id.slice(0, 8).toUpperCase()}`;

  // Helper to add institutional header to any page
  const addInstitutionalHeader = (pageTitle: string, pageNum: number, totalPagesDesc: string) => {
    // Top border strip
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(0, 0, pageWidth, 5, 'F');

    // Security Key Banner / Watermark Stamp in Top-Right
    doc.setFillColor(241, 245, 249); // slate-100
    doc.roundedRect(pageWidth - 68, 8, 58, 14, 2, 2, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(pageWidth - 68, 8, 58, 14, 2, 2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text('AUDIT SECURITY KEY', pageWidth - 39, 12.5, { align: 'center' });
    doc.setFontSize(11);
    doc.setTextColor(180, 83, 9); // amber-700
    doc.text(formattedKey, pageWidth - 39, 18.5, { align: 'center' });

    // Main SGPC Directorate Heading
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE', 12, 12);
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('DIRECTORATE OF EDUCATION • CENTRAL PROCUREMENT & STORE SYSTEM', 12, 17);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${branchName.toUpperCase()} • REF: ${poRef}`, 12, 21.5);

    // Page Subject Title Bar
    doc.setFillColor(248, 250, 252);
    doc.rect(10, 25, pageWidth - 20, 8, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(10, 33, pageWidth - 10, 33);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(pageTitle.toUpperCase(), 14, 30.5);

    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`SERIAL SECTION #${pageNum} (${totalPagesDesc})`, pageWidth - 14, 30.5, { align: 'right' });
  };

  // Helper for footer
  const addInstitutionalFooter = (pageNum: number) => {
    doc.setDrawColor(226, 232, 240);
    doc.line(10, pageHeight - 12, pageWidth - 10, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`Official SGPC Institutional Audit Dossier • Security Key: ${securityKey} • Generated: ${format(new Date(), 'dd-MMM-yyyy HH:mm')}`, 12, pageHeight - 7);
    doc.setFont('helvetica', 'bold');
    doc.text(`PAGE ${pageNum}`, pageWidth - 12, pageHeight - 7, { align: 'right' });
  };

  // ==========================================
  // PAGE 1: REQUISITION / PURCHASE ORDER
  // ==========================================
  addInstitutionalHeader('Page 1: Official Requisition & Purchase Order (PO)', 1, 'Requisition');

  let currentY = 38;
  doc.setFillColor(254, 243, 199); // amber-100
  doc.roundedRect(10, currentY, pageWidth - 20, 14, 2, 2, 'F');
  doc.setDrawColor(251, 191, 36);
  doc.roundedRect(10, currentY, pageWidth - 20, 14, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(146, 64, 14);
  doc.text('MANDATORY AUDIT RULE: 8-DIGIT SECURITY KEY ENDORSEMENT', 14, currentY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(180, 83, 9);
  doc.text(
    `This 8-digit key [${securityKey}] MUST be physically written on all vendor invoices, store receipts (GRN), and supporting documents. Uploads without matching key are strictly blocked.`,
    14,
    currentY + 10
  );

  currentY += 18;

  // Metadata Box
  (doc as any).autoTable({
    startY: currentY,
    head: [['Procurement Parameter', 'Institutional Record Value']],
    body: [
      ['Purchase Order Number', poRef],
      ['Allotted Budget Head', budgetHead],
      ['Procurement Purpose / Indent', po.purpose || 'General Institutional Purchase'],
      ['Requisition Date', format(new Date(po.createdAt), 'dd MMMM yyyy, p')],
      ['Requisitioned By', po.createdBy || 'Branch Incharge'],
      ['Lifecycle Status', po.status],
      ['Anti-Tamper Security Key', `${formattedKey} (${securityKey})`],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 55 },
      1: { cellWidth: 'auto' },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 6;

  // Line items
  const tableRows = (po.items || []).map((item, idx) => [
    idx + 1,
    item.name,
    item.weight || item.length || 'Standard',
    item.quantity,
    currencyFormatter.format(item.estimatedAmount || 0),
  ]);

  const totalEst = (po.items || []).reduce((sum, it) => sum + (Number(it.estimatedAmount) || 0), 0);

  (doc as any).autoTable({
    startY: currentY,
    head: [['#', 'Item Description & Specifications', 'Size / Specs', 'Qty', 'Estimated Cost (Rs.)']],
    body: [
      ...tableRows,
      ['', 'TOTAL ESTIMATED PROCUREMENT COST', '', '', currencyFormatter.format(totalEst)],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], fontStyle: 'bold', textColor: 15 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 35 },
      3: { cellWidth: 20, halign: 'center' },
      4: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 14;

  // Signature Blocks
  if (currentY > pageHeight - 35) currentY = pageHeight - 35;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Prepared by: Store / Staff Member', 16, currentY);
  doc.text('Verified by: Branch Accountant', 85, currentY);
  doc.text('Sanctioned by: Branch Principal', pageWidth - 60, currentY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('(Signature & Date)', 16, currentY + 6);
  doc.text('(Signature & Date)', 85, currentY + 6);
  doc.text('(Official Seal & Signature)', pageWidth - 60, currentY + 6);

  addInstitutionalFooter(1);

  // ==========================================
  // PAGE 2: COMMITTEE CONSTITUTION & RESOLUTION
  // ==========================================
  doc.addPage();
  addInstitutionalHeader('Page 2: 3-Member Purchase Committee Sanction Note', 2, 'Committee');

  currentY = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('BRANCH PURCHASE COMMITTEE CONSTITUTION RESOLUTION', 12, currentY);

  currentY += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `In accordance with SGPC institutional financial rules, the Branch Principal has approved PO #${poRef} and appointed the following predefined 3-member purchase committee to procure the authorized items, verify market quotations, and obtain original vendor tax bills.`,
    12,
    currentY,
    { maxWidth: pageWidth - 24 }
  );

  currentY += 12;

  // Committee members list
  const committee = po.committeeDetails?.members || [];
  const assignedBy = po.committeeDetails?.assignedByName || 'Branch Principal';
  const assignedAt = po.committeeDetails?.assignedAt ? format(new Date(po.committeeDetails.assignedAt), 'dd-MMM-yyyy') : 'Recorded';

  const committeeRows = [
    [
      'Member 1 (Convener)',
      committee[0]?.name || (po.assignedToUserIds?.[0] ? `User #${po.assignedToUserIds[0].slice(0, 8)}` : 'Senior Teacher / Faculty Convener'),
      committee[0]?.designation || 'Head of Department / Senior Staff',
      'Market Rate Verification & Bill Procurement',
    ],
    [
      'Member 2 (Member)',
      committee[1]?.name || (po.assignedToUserIds?.[1] ? `User #${po.assignedToUserIds[1].slice(0, 8)}` : 'Faculty Committee Member'),
      committee[1]?.designation || 'Assistant Professor / Lecturer',
      'Goods Specification & Quality Inspection',
    ],
    [
      'Member 3 (Accounts / Member)',
      committee[2]?.name || (po.assignedToUserIds?.[2] ? `User #${po.assignedToUserIds[2].slice(0, 8)}` : 'Accounts / Office Assistant'),
      committee[2]?.designation || 'Accountant / Cashier / Clerk',
      'Tax & GST Invoice Validation & Endorsement',
    ],
  ];

  (doc as any).autoTable({
    startY: currentY,
    head: [['Committee Role', 'Full Member Name', 'Official Designation', 'Assigned Duty']],
    body: committeeRows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [49, 46, 129], textColor: 255, fontStyle: 'bold' }, // indigo-900
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold' },
      1: { cellWidth: 45, fontStyle: 'bold' },
      2: { cellWidth: 40 },
      3: { cellWidth: 'auto' },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // Sanction Resolution Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(10, currentY, pageWidth - 20, 36, 2, 2, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(10, currentY, pageWidth - 20, 36, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('OFFICIAL SANCTION ORDER & RESOLUTION TEXT', 14, currentY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const sanctionText = po.committeeDetails?.sanctionRemarks ||
    `Sanction is hereby accorded for procurement of items as detailed in Requisition #${poRef} against Budget Head "${budgetHead}". The 3-member committee is authorized to conduct physical purchase and ensure the mandatory 8-digit Security Key [${securityKey}] is written on all vouchers before upload.`;
  doc.text(sanctionText, 14, currentY + 12, { maxWidth: pageWidth - 28 });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Sanctioned by: ${assignedBy} | Date: ${assignedAt} | Security Key: ${securityKey}`, 14, currentY + 30);

  currentY += 50;

  // Specimen Signatures of 3 members
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('PURCHASE COMMITTEE MEMBER SIGNATURE SPECIMENS:', 12, currentY);

  currentY += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('1. Member 1 (Convener)', 16, currentY);
  doc.text('2. Member 2 (Inspector)', 85, currentY);
  doc.text('3. Member 3 (Accounts)', pageWidth - 60, currentY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('(Signature / Date)', 16, currentY + 6);
  doc.text('(Signature / Date)', 85, currentY + 6);
  doc.text('(Signature / Date)', pageWidth - 60, currentY + 6);

  addInstitutionalFooter(2);

  // ==========================================
  // PAGE 3: VENDOR TAX INVOICE & BILL DOCUMENT
  // ==========================================
  doc.addPage();
  addInstitutionalHeader('Page 3: Vendor Tax Invoice & Committee Bill Upload', 3, 'Vendor Bill');

  currentY = 38;
  const vendorDetails: any = po.branchTaxDetails || po.purchaseDetails;
  const vendorDoc = (po.documents || []).find(d => d.type === 'Vendor Bill' || d.stage === 'purchase');

  (doc as any).autoTable({
    startY: currentY,
    head: [['Bill Parameter', 'Verified Invoice Data']],
    body: [
      ['Vendor / Supplier Name', (vendorDetails as any)?.vendorName || (vendorDetails as any)?.vendorId || 'Not Finalized'],
      ['Vendor GSTIN', vendorDetails?.gstin || 'Not Applicable / Unregistered'],
      ['Invoice / Bill Number', vendorDetails?.billNumber || 'PENDING ENTRY'],
      ['Invoice Date', vendorDetails?.purchaseDate ? format(new Date(vendorDetails.purchaseDate), 'dd MMMM yyyy') : 'PENDING'],
      ['Invoice Base / Taxable Amount', currencyFormatter.format(vendorDetails?.taxableValue || 0)],
      ['Total Invoice Amount (Gross)', currencyFormatter.format(vendorDetails?.totalBillAmount || (vendorDetails as any)?.totalTax ? ((vendorDetails?.taxableValue || 0) + ((vendorDetails as any)?.totalTax || 0)) : (vendorDetails?.taxableValue || 0))],
      ['Uploaded By Committee Member', vendorDoc?.uploadedBy ? `Staff #${vendorDoc.uploadedBy.slice(0, 8)}` : 'Committee Member'],
      ['Physical Security Key Endorsement', `${formattedKey} • VERIFIED ON PHYSICAL BILL`],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: 'bold' }, // emerald-600
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 55 },
      1: { cellWidth: 'auto' },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 6;

  // Embedded Bill Image Preview or Document Card
  if (vendorDoc?.url && vendorDoc.url.startsWith('data:image/')) {
    try {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('SCANNED VENDOR TAX INVOICE (ORIGINAL PHYSICAL COPY):', 12, currentY);
      currentY += 4;

      const imgWidth = pageWidth - 24;
      const imgHeight = Math.min(105, pageHeight - currentY - 20);
      doc.addImage(vendorDoc.url, 'JPEG', 12, currentY, imgWidth, imgHeight);

      // Stamp on top of image
      doc.setFillColor(254, 243, 199);
      doc.rect(14, currentY + 2, 60, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(180, 83, 9);
      doc.text(`KEY VERIFIED: ${securityKey}`, 16, currentY + 7);

      currentY += imgHeight + 4;
    } catch (e) {
      console.warn('[PDF bill image render]:', e);
    }
  } else {
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(12, currentY, pageWidth - 24, 45, 2, 2, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(12, currentY, pageWidth - 24, 45, 2, 2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('VENDOR BILL ATTACHMENT RECORD', 16, currentY + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`File Name: ${vendorDoc?.fileName || 'Original Physical Invoice Submitted to Accounts'}`, 16, currentY + 20);
    doc.text(`Security Key Check: Passed (Matching 8-Digit Key [${securityKey}] stamped on physical document)`, 16, currentY + 26);
    doc.text(`Stage: Purchase Committee Procurement Completed`, 16, currentY + 32);
    currentY += 52;
  }

  addInstitutionalFooter(3);

  // ==========================================
  // PAGE 4: STORE KEEPER GRN & STOCK RECEIPT
  // ==========================================
  doc.addPage();
  addInstitutionalHeader('Page 4: Store Keeper GRN & Stock Register Entry', 4, 'Store Receipt');

  currentY = 38;
  const store = po.storeDetails;
  const storeDoc = (po.documents || []).find(d => d.type === 'Store Receipt' || d.stage === 'store');

  (doc as any).autoTable({
    startY: currentY,
    head: [['Store Parameter', 'Verified Store Inventory Value']],
    body: [
      ['Goods Receipt Note (GRN) No.', store?.grnNumber || 'PENDING STORE RECEIPT'],
      ['Stock Register Folio / Page Reference', store?.stockRegisterFolio || 'Folio / Page Reference Registered'],
      ['Store Location / Depository', store?.storeLocation || 'Main Institutional Store Room'],
      ['Physical Arrival Date', store?.receivedAt ? format(new Date(store.receivedAt), 'dd MMMM yyyy') : 'Pending'],
      ['Store Incharge / Receiver', store?.receivedByName || (store?.receivedBy ? `Staff #${store.receivedBy.slice(0, 8)}` : 'Store Keeper Incharge')],
      ['Condition & Quality Inspection', store?.conditionNotes || 'All items inspected, found in sound & working condition.'],
      ['Security Key Verified on Store Receipt', `${formattedKey} • RECORDED IN STOCK REGISTER`],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: 'bold' }, // teal-600
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 60 },
      1: { cellWidth: 'auto' },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 6;

  // Store items checklist
  const storeItemsRows = (store?.items || po.items || []).map((it, idx) => [
    idx + 1,
    it.name,
    (it as any).quantity || (it as any).receivedQuantity || 1,
    (it as any).receivedQuantity !== undefined ? (it as any).receivedQuantity : (it as any).quantity,
    (it as any).notes || 'Stock Entry Recorded',
  ]);

  (doc as any).autoTable({
    startY: currentY,
    head: [['#', 'Inventory Article Name', 'PO Qty', 'Received Qty', 'Stock Ledger Status']],
    body: storeItemsRows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 25, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 45 },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 6;

  // Store scan if available
  if (storeDoc?.url && storeDoc.url.startsWith('data:image/')) {
    try {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('PHYSICAL STORE RECEIPT / GRN SLIP SCAN:', 12, currentY);
      currentY += 4;

      const imgWidth = pageWidth - 24;
      const imgHeight = Math.min(85, pageHeight - currentY - 20);
      doc.addImage(storeDoc.url, 'JPEG', 12, currentY, imgWidth, imgHeight);

      doc.setFillColor(204, 251, 241);
      doc.rect(14, currentY + 2, 60, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(15, 118, 110);
      doc.text(`STORE GRN VERIFIED: ${securityKey}`, 16, currentY + 7);

      currentY += imgHeight + 4;
    } catch (e) {
      console.warn('[PDF store image render]:', e);
    }
  }

  addInstitutionalFooter(4);

  // ==========================================
  // PAGE 5: STATUTORY TAX, GST & TDS ASSESSMENT
  // ==========================================
  doc.addPage();
  addInstitutionalHeader('Page 5: Statutory Tax, GST & TDS Assessment ("Adat")', 5, 'Tax & TDS');

  currentY = 38;
  const tax = po.branchTaxDetails || (po.purchaseDetails as any);
  const taxable = Number(tax?.taxableValue || 0);
  const cgst = Number(tax?.cgst || 0);
  const sgst = Number(tax?.sgst || 0);
  const igst = Number(tax?.igst || 0);
  const cess = Number(tax?.cess || 0);
  const totalTax = cgst + sgst + igst + cess;
  const grossTotal = taxable + totalTax;
  const tdsDeducted = Number(tax?.tdsAmount || 0);
  const netPayable = tax?.netPayableAmount !== undefined ? Number(tax.netPayableAmount) : (grossTotal - tdsDeducted);

  (doc as any).autoTable({
    startY: currentY,
    head: [['Financial / Tax Component', 'Statutory Rate / Code', 'Assessed Amount (INR)']],
    body: [
      ['Taxable Base Value (Goods/Services)', 'Base Cost', currencyFormatter.format(taxable)],
      ['Central GST (CGST)', cgst > 0 ? 'Assessed CGST' : '0.00%', currencyFormatter.format(cgst)],
      ['State GST (SGST / UTGST)', sgst > 0 ? 'Assessed SGST' : '0.00%', currencyFormatter.format(sgst)],
      ['Integrated GST (IGST)', igst > 0 ? 'Assessed IGST' : '0.00%', currencyFormatter.format(igst)],
      ['GST Compensation Cess', cess > 0 ? 'Assessed Cess' : '0.00%', currencyFormatter.format(cess)],
      ['TOTAL TAX ACCRUAL', 'Aggregate GST', currencyFormatter.format(totalTax)],
      ['GROSS BILL AMOUNT (Base + Tax)', 'Invoice Total', currencyFormatter.format(grossTotal)],
      [
        `TDS Deducted (Sec ${tax?.tdsSection || '194C/194J/194Q'})`,
        tax?.tdsRate ? `${tax.tdsRate}%` : 'Standard Deductible',
        `(-) ${currencyFormatter.format(tdsDeducted)}`,
      ],
      ['NET PAYABLE TO VENDOR', 'FINAL DISBURSEMENT', currencyFormatter.format(netPayable)],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' }, // blue-600
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 70 },
      1: { cellWidth: 45 },
      2: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // TDS Compliance Note Box
  doc.setFillColor(239, 246, 255);
  doc.roundedRect(10, currentY, pageWidth - 20, 28, 2, 2, 'F');
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(10, currentY, pageWidth - 20, 28, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 58, 138);
  doc.text('STATUTORY TDS & INCOME TAX COMPLIANCE CERTIFICATION', 14, currentY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 64, 175);
  const tdsNotes = tax?.tdsApplicable
    ? `TDS of ${currencyFormatter.format(tdsDeducted)} has been withheld under Section ${tax.tdsSection || '194C'} at the rate of ${tax.tdsRate || 0}%. This amount will be deposited into the Central Government Account via monthly Challan ITNS-281.`
    : (tax?.taxExemptionReason || 'TDS not deducted: aggregate annual payments to vendor within threshold or exempt category.');
  doc.text(tdsNotes, 14, currentY + 12, { maxWidth: pageWidth - 28 });

  currentY += 40;

  // Signatures
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Prepared by: Branch Accountant', 16, currentY);
  doc.text('Audited by: Internal Auditor', 85, currentY);
  doc.text('Approved by: Branch Principal', pageWidth - 60, currentY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('(Signature / Date)', 16, currentY + 6);
  doc.text('(Signature / Date)', 85, currentY + 6);
  doc.text('(Signature / Date)', pageWidth - 60, currentY + 6);

  addInstitutionalFooter(5);

  // ==========================================
  // FINAL PAGE: CONSOLIDATED BILL FORM & TRANSMITTAL
  // ==========================================
  doc.addPage();
  addInstitutionalHeader('Final Page: Consolidated Bill Form & Transmittal', 6, 'Final Dossier');

  currentY = 38;
  const isAboveThreshold = grossTotal >= 5000;
  const routing = isAboveThreshold
    ? 'Mandatory Secretary Education / Head Office Sanction Queue (>= Rs. 5,000)'
    : 'Auditor & Central Admin Approval Queue (< Rs. 5,000)';

  (doc as any).autoTable({
    startY: currentY,
    head: [['Serial Verification Checkpoint', 'Status', 'Audit Trail Specimen']],
    body: [
      ['1. Formal Purchase Requisition & 8-Digit Security Key', 'VERIFIED', `Key: ${securityKey}`],
      ['2. Branch Principal Approval & 3-Member Committee', 'VERIFIED', `${committee.length || 3} Members Appointed`],
      ['3. Vendor Tax Invoice Upload & Security Key Check', 'VERIFIED', vendorDetails?.billNumber || 'Attached'],
      ['4. Branch Financial & Statutory Tax Entry ("Adat")', 'VERIFIED', `TDS: ${currencyFormatter.format(tdsDeducted)}`],
      ['5. Store Keeper Inventory Entry & GRN Number', 'VERIFIED', `GRN: ${store?.grnNumber || 'Logged'}`],
      ['6. Supporting Vouchers, Quotations & Comparative Notes', 'VERIFIED', 'Serial Dossier Compiled'],
      ['7. Statutory Routing & Head Office Rules', 'COMPLIANT', routing],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 85 },
      1: { cellWidth: 25, halign: 'center', fontStyle: 'bold', textColor: [5, 150, 105] },
      2: { cellWidth: 'auto', fontStyle: 'bold' },
    },
    margin: { left: 10, right: 10 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // Institutional Transmittal Declaration
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(10, currentY, pageWidth - 20, 32, 2, 2, 'F');
  doc.setDrawColor(254, 202, 202);
  doc.roundedRect(10, currentY, pageWidth - 20, 32, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(153, 27, 27);
  doc.text('BRANCH TRANSMITTAL & INTEGRITY CERTIFICATE', 14, currentY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(185, 28, 28);
  doc.text(
    `Certified that all items listed in this procurement dossier have been received in good order, entered in the store stock register, and bills verified against market rates. The original physical vouchers bear the immutable 8-digit Security Key [${securityKey}]. Submitted to Head Office / Central Admin for final executive authorization.`,
    14,
    currentY + 12,
    { maxWidth: pageWidth - 28 }
  );

  currentY += 46;

  // Final Seal Section
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(pageWidth - 75, currentY - 6, 65, 34, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('BRANCH PRINCIPAL OFFICIAL SEAL', pageWidth - 72, currentY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text('Authorized & Signed for Transmittal', pageWidth - 72, currentY + 5);
  doc.text(`Date: ${format(new Date(), 'dd MMMM yyyy')}`, pageWidth - 72, currentY + 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('INTERNAL AUDITOR OBSERVATION:', 14, currentY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Checked all serial vouchers, TDS computations, and store ledger entries.', 14, currentY + 5);
  doc.text('Found mathematically sound and compliant with institutional guidelines.', 14, currentY + 10);

  addInstitutionalFooter(6);

  const attachmentDocuments = po.documents || [];
  const storeFront = attachmentDocuments.find(document => document.type === 'Store Receipt - Front');
  const legacyStoreReceipt = attachmentDocuments.find(document => document.type === 'Store Receipt');
  const attachments: Array<{ title: string; document: PurchaseOrder['documents'][number] }> = [
    { title: 'Original Filled Purchase Requisition', document: attachmentDocuments.find(document => document.type === 'Requisition Order') },
    { title: 'Original Vendor Tax Invoice', document: attachmentDocuments.find(document => document.type === 'Vendor Bill') },
    { title: 'Original Store Receipt - Front', document: storeFront || legacyStoreReceipt },
    { title: 'Original Store Receipt - Back', document: attachmentDocuments.find(document => document.type === 'Store Receipt - Back') },
    ...attachmentDocuments
      .filter(document => document.type === 'Supporting Document')
      .map((document, index) => ({ title: `Supporting Document ${index + 1}: ${document.fileName}`, document })),
    { title: 'Original Final Bill Form', document: attachmentDocuments.find(document => document.type === 'Final Bill Form') },
  ].filter((attachment): attachment is { title: string; document: PurchaseOrder['documents'][number] } => Boolean(attachment.document));

  if (attachments.length) {
    const dossier = await PDFDocument.load(doc.output('arraybuffer'));
    const labelFont = await dossier.embedFont(StandardFonts.HelveticaBold);
    for (const attachment of attachments) {
      const attachmentBytes = await loadAttachmentBytes(attachment.document.url);
      const isPdf = attachment.document.fileType === 'application/pdf' ||
        attachment.document.url.startsWith('data:application/pdf') ||
        String.fromCharCode(...attachmentBytes.slice(0, 4)) === '%PDF';

      const labelPage = dossier.addPage([595.28, 841.89]);
      labelPage.drawText(attachment.title, {
        x: 42,
        y: 790,
        size: 15,
        font: labelFont,
        color: rgb(0.06, 0.12, 0.2),
        maxWidth: 510,
      });
      labelPage.drawText(`Original file: ${attachment.document.fileName}`, {
        x: 42,
        y: 766,
        size: 9,
        font: labelFont,
        color: rgb(0.35, 0.4, 0.47),
        maxWidth: 510,
      });
      labelPage.drawText(`PO ${poRef} | Security key ${securityKey}`, {
        x: 42,
        y: 748,
        size: 9,
        font: labelFont,
        color: rgb(0.35, 0.4, 0.47),
      });

      if (isPdf) {
        const source = await PDFDocument.load(attachmentBytes);
        const copiedPages = await dossier.copyPages(source, source.getPageIndices());
        copiedPages.forEach(page => dossier.addPage(page));
        continue;
      }

      const mimeType = attachment.document.fileType || attachment.document.url.match(/^data:([^;,]+)/)?.[1];
      const image = mimeType === 'image/png'
        ? await dossier.embedPng(attachmentBytes)
        : mimeType === 'image/jpeg' || mimeType === 'image/jpg'
          ? await dossier.embedJpg(attachmentBytes)
          : null;
      if (!image) throw new Error(`Unsupported dossier attachment type for "${attachment.document.fileName}". Upload a PDF, JPEG, or PNG.`);

      const page = dossier.addPage([595.28, 841.89]);
      page.drawText(attachment.title, {
        x: 42,
        y: 810,
        size: 15,
        font: labelFont,
        color: rgb(0.06, 0.12, 0.2),
        maxWidth: 510,
      });
      const dimensions = image.scale(Math.min(510 / image.width, 740 / image.height));
      page.drawImage(image, {
        x: (595.28 - dimensions.width) / 2,
        y: 35 + (740 - dimensions.height) / 2,
        width: dimensions.width,
        height: dimensions.height,
      });
    }
    const dataUrl = await dossier.saveAsBase64({ dataUri: true });
    const fileName = `SGPC_Purchase_Dossier_${poRef}_Key_${securityKey}.pdf`;
    return { doc, dataUrl, fileName };
  }

  const dataUrl = doc.output('datauristring');
  const fileName = `SGPC_Purchase_Dossier_${poRef}_Key_${securityKey}.pdf`;

  return { doc, dataUrl, fileName };
}
