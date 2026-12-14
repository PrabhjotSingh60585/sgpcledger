import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import type { Bill, StoreReceiptRecord, BillSupportingDocument } from '@/lib/types';
import { format } from 'date-fns';

export async function generateSingleBillDossierPdf(bill: Bill, branchName: string = 'SGPC Central Office'): Promise<jsPDF> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // --- COVER AUDIT SHEET ---
  doc.setFillColor(249, 115, 22); // Orange primary
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE', pageWidth / 2, 10, { align: 'center' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('CENTRAL PURCHASE & STORE EVIDENCE DOSSIER', pageWidth / 2, 16, { align: 'center' });
  doc.text(branchName.toUpperCase(), pageWidth / 2, 21, { align: 'center' });

  // Bill Metadata Table
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`BILL DOSSIER: #${bill.billNumber || bill.id.slice(0, 8)}`, 14, 34);

  const statusColor = bill.status === 'Passed' ? 'PASSED (VERIFIED)' : bill.status === 'Rejected' ? 'REJECTED' : 'PENDING AUDIT REVIEW';
  doc.setFontSize(10);
  doc.text(`STATUS: ${statusColor}`, pageWidth - 14, 34, { align: 'right' });

  const metadataHead = [['Attribute', 'Record Value', 'Audit Evidence']];
  const metadataBody = [
    ['Vendor / Supplier', bill.vendorName || 'N/A', 'Registered Vendor / Quotation'],
    ['Invoice / Bill No.', bill.billNumber || 'Unspecified', 'Invoice Attached'],
    ['Invoice Date', bill.billDate ? format(new Date(bill.billDate), 'dd/MM/yyyy') : 'N/A', 'Original Date'],
    ['Total Bill Amount', `INR ${Number(bill.totalAmount || bill.amount || 0).toLocaleString('en-IN')}`, 'Double Entry Reconciled'],
    ['Store GRN Status', (bill.storeReceiptStatus || 'not_received').toUpperCase().replace('_', ' '), `${(bill.storeReceipts || []).length} Goods Received Note(s)`],
    ['Supporting Documents', `${(bill.supportingDocuments || []).length} Document(s)`, 'Challans, PO & Inspection Notes'],
    ['Upload / Registered Date', bill.uploadDate ? format(new Date(bill.uploadDate), 'dd/MM/yyyy p') : 'N/A', `By: ${bill.uploadedByName || bill.uploadedBy || 'User'}`],
  ];

  (doc as any).autoTable({
    head: metadataHead,
    body: metadataBody,
    startY: 38,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  // Store Receipts / Items Table
  let currentY = (doc as any).lastAutoTable.finalY + 10;

  if (bill.storeReceipts && bill.storeReceipts.length > 0) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('STORE INVENTORY & PHYSICAL VERIFICATION BREAKDOWN', 14, currentY);
    currentY += 4;

    const storeHead = [['GRN #', 'Item Name', 'Qty Received', 'Unit', 'Rate (INR)', 'Stock Folio']];
    const storeBody: any[] = [];
    bill.storeReceipts.forEach((sr: StoreReceiptRecord) => {
      (sr.items || []).forEach(item => {
        storeBody.push([
          sr.grnNumber || 'GRN',
          item.name,
          item.receivedQuantity,
          item.unit || 'Nos',
          Number(item.rate || 0).toLocaleString('en-IN'),
          sr.stockRegisterFolio || 'N/A',
        ]);
      });
    });

    (doc as any).autoTable({
      head: storeHead,
      body: storeBody,
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [254, 243, 199], textColor: [146, 64, 14], fontStyle: 'bold' },
    });

    currentY = (doc as any).lastAutoTable.finalY + 8;
  }

  // Audit History / Signatures Checklist
  if (currentY > pageHeight - 50) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('DOCUMENT CHECKLIST & SIGN-OFF AUDIT TRAIL', 14, currentY);
  currentY += 4;

  const docHead = [['Doc Type / Stage', 'File Name', 'Uploaded Date / By']];
  const docBody: any[] = [
    ['Original Supplier Bill', bill.fileType ? `Invoice (${bill.fileType})` : 'Bill Document', `${bill.uploadDate ? format(new Date(bill.uploadDate), 'dd/MM/yyyy') : 'Yes'} | ${bill.uploadedByName || 'Staff'}`],
    ...(bill.supportingDocuments || []).map((sd: BillSupportingDocument) => [
      sd.type.toUpperCase().replace('_', ' '),
      sd.fileName || sd.label || 'Document',
      `${sd.uploadedAt ? format(new Date(sd.uploadedAt), 'dd/MM/yyyy') : 'Yes'} | ${sd.uploadedByName || 'User'}`,
    ])
  ];

  (doc as any).autoTable({
    head: docHead,
    body: docBody,
    startY: currentY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  // Footer Signatures Box
  const footerY = pageHeight - 30;
  doc.setDrawColor(203, 213, 225);
  doc.line(14, footerY, 60, footerY);
  doc.line(80, footerY, 130, footerY);
  doc.line(150, footerY, 196, footerY);

  doc.setFontSize(8);
  doc.text('Storekeeper / Receiver', 20, footerY + 5);
  doc.text('Accountant / Superintendent', 85, footerY + 5);
  doc.text('Principal / Approving Officer', 152, footerY + 5);

  // --- ATTACH ORIGINAL IMAGES AS SUBSEQUENT PAGES ---
  const imageFilesToAttach: Array<{ url: string; label: string }> = [];
  if (bill.url && !bill.url.includes('pdf')) {
    imageFilesToAttach.push({ url: bill.url, label: 'ORIGINAL SUPPLIER INVOICE' });
  }
  (bill.supportingDocuments || []).forEach(sd => {
    if (sd.url && !sd.url.includes('pdf')) {
      imageFilesToAttach.push({ url: sd.url, label: sd.label || sd.type.toUpperCase() });
    }
  });

  for (const imgFile of imageFilesToAttach) {
    try {
      const img = new (window as any).Image();
      img.src = imgFile.url;
      await new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve; // Continue gracefully if load fails
      });

      if (img.width && img.height) {
        doc.addPage();
        doc.setFillColor(241, 245, 249);
        doc.rect(0, 0, pageWidth, 12, 'F');
        doc.setFontSize(9);
        doc.setTextColor(30, 41, 59);
        doc.setFont('helvetica', 'bold');
        doc.text(`EVIDENCE ATTACHMENT: ${imgFile.label} (BILL #${bill.billNumber || bill.id.slice(0, 8)})`, 14, 8);

        const availableWidth = pageWidth - 20;
        const availableHeight = pageHeight - 25;
        const ratio = Math.min(availableWidth / img.width, availableHeight / img.height);
        const w = img.width * ratio;
        const h = img.height * ratio;
        const x = (pageWidth - w) / 2;
        const y = 16 + (availableHeight - h) / 2;

        doc.addImage(imgFile.url, 'JPEG', x, y, w, h);
      }
    } catch (e) {
      console.warn('Could not add image attachment to dossier PDF:', e);
    }
  }

  return doc;
}

