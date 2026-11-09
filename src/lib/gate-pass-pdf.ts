/**
 * SGPC Ledger — Official Gate Pass & Security Permit PDF Generator
 * ─────────────────────────────────────────────────────────────────────────────
 * Produces an official, high-resolution security gate pass / exit permit PDF
 * with Report Designer styling, SGPC insignia, QR anti-counterfeit verification,
 * and authorized sign-off blocks.
 */

import jsPDF from 'jspdf';
import { generateQrDataUrl } from '@/lib/qr-code';
import { ensureGurmukhiPdfFonts } from '@/lib/pdf-gurmukhi-fonts';
import type { GatePass } from '@/lib/types';

export interface GatePassPdfOptions {
  institutionName?: string;
  branchAddress?: string;
  contactNumber?: string;
  principalName?: string;
}

export async function generateGatePassPdf(
  pass: GatePass,
  options: GatePassPdfOptions = {}
): Promise<jsPDF> {
  // A5 Landscape (210 x 148 mm) - standard official gate pass permit size
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5',
  });

  const pageWidth = 210;
  const pageHeight = 148;
  const margin = 10;

  // 1. Double border (Official security certificate style)
  doc.setDrawColor(26, 54, 93); // Navy #1a365d
  doc.setLineWidth(1.2);
  doc.rect(margin, margin, pageWidth - 2 * margin, pageHeight - 2 * margin);

  doc.setDrawColor(217, 119, 6); // Amber #d97706
  doc.setLineWidth(0.4);
  doc.rect(margin + 1.5, margin + 1.5, pageWidth - 2 * margin - 3, pageHeight - 2 * margin - 3);

  // 2. Header banner
  doc.setFillColor(26, 54, 93);
  doc.rect(margin + 2, margin + 2, pageWidth - 2 * margin - 4, 22, 'F');

  // Title text
  const instName = (options.institutionName || 'SGPC INSTITUTIONAL CAMPUS').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(instName, pageWidth / 2, margin + 8, { align: 'center' });

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(253, 230, 138); // Pale gold
  doc.text(
    options.branchAddress || 'DIRECTORATE OF EDUCATION, SGPC SRI AMRITSAR',
    pageWidth / 2,
    margin + 13,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('OFFICIAL SECURITY GATE PASS / CAMPUS EXIT PERMIT', pageWidth / 2, margin + 19, { align: 'center' });

  // 3. Pass Number & Date badge
  const passNum = pass.passNumber || `GP-${Date.now().toString().slice(-6)}`;
  const passDate = pass.date || new Date().toISOString().split('T')[0];

  doc.setFillColor(241, 245, 249); // slate-100
  doc.roundedRect(margin + 4, margin + 27, pageWidth - 2 * margin - 8, 9, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(180, 83, 9); // Amber-700
  doc.text(`PASS NO: ${passNum}`, margin + 8, margin + 33);

  doc.setTextColor(71, 85, 105); // slate-600
  doc.setFont('helvetica', 'normal');
  doc.text(`DATE: ${passDate}`, pageWidth / 2 - 10, margin + 33);

  const status = (pass.status || 'Active').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(status === 'RETURNED' ? 16 : 5, status === 'RETURNED' ? 185 : 150, status === 'RETURNED' ? 129 : 105);
  doc.text(`STATUS: ${status}`, pageWidth - margin - 8, margin + 33, { align: 'right' });

  // 4. Details Grid (Left column: Bearer particulars; Right column: Verification QR)
  const leftX = margin + 6;
  const startY = margin + 43;
  const rowHeight = 7;

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);

  // Field 1: Person Name & Category
  doc.setFont('helvetica', 'bold');
  doc.text('Bearer Name:', leftX, startY);
  doc.setFont('helvetica', 'normal');
  doc.text(`${pass.personName || 'N/A'}  [${pass.passType || 'Student'}]`, leftX + 28, startY);

  // Field 2: Class & Section (or Department)
  doc.setFont('helvetica', 'bold');
  doc.text('Class / Dept:', leftX, startY + rowHeight);
  doc.setFont('helvetica', 'normal');
  doc.text(pass.className || 'General Institutional Wing', leftX + 28, startY + rowHeight);

  // Field 3: Reason / Purpose
  doc.setFont('helvetica', 'bold');
  doc.text('Reason / Note:', leftX, startY + 2 * rowHeight);
  doc.setFont('helvetica', 'normal');
  const splitReason = doc.splitTextToSize(pass.reason || 'Official departure / medical leave', 95);
  doc.text(splitReason, leftX + 28, startY + 2 * rowHeight);

  // Field 4: Departure Time & Expected Return
  doc.setFont('helvetica', 'bold');
  doc.text('Out Time:', leftX, startY + 4 * rowHeight);
  doc.setFont('helvetica', 'normal');
  doc.text(pass.outTime || '11:00 AM', leftX + 28, startY + 4 * rowHeight);

  doc.setFont('helvetica', 'bold');
  doc.text('Return Time:', leftX + 65, startY + 4 * rowHeight);
  doc.setFont('helvetica', 'normal');
  doc.text(pass.expectedReturnTime || (pass as any).expectedInTime || (pass as any).inTime || 'N/A (Full Day)', leftX + 88, startY + 4 * rowHeight);

  // Field 5: Escorted By / ID
  doc.setFont('helvetica', 'bold');
  doc.text('Approved By:', leftX, startY + 5 * rowHeight);
  doc.setFont('helvetica', 'normal');
  doc.text(pass.approvedByName || pass.approvedBy || (pass as any).issuedBy || 'Front Desk / Security Controller', leftX + 28, startY + 5 * rowHeight);

  // 5. QR Code block (Right side)
  try {
    const qrData = `SGPC-GATEPASS|NO:${passNum}|PERSON:${pass.personName}|CLASS:${pass.className || ''}|OUT:${pass.outTime}|DATE:${passDate}`;
    const qrUrl = await generateQrDataUrl(qrData, 180);
    const qrX = pageWidth - margin - 42;
    const qrY = margin + 40;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(qrX - 2, qrY - 2, 38, 44, 2, 2, 'FD');

    doc.addImage(qrUrl, 'PNG', qrX, qrY, 34, 34);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('SCAN TO VERIFY', qrX + 17, qrY + 39, { align: 'center' });
  } catch (err) {
    console.warn('Could not generate Gate Pass QR code:', err);
  }

  // 6. Signatures block
  const sigY = pageHeight - margin - 15;
  const sigLineWidth = 45;

  doc.setDrawColor(148, 163, 184); // slate-400
  doc.setLineWidth(0.3);

  // Security Guard Sig
  doc.line(margin + 8, sigY, margin + 8 + sigLineWidth, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text('SECURITY GUARD SIGN', margin + 8 + sigLineWidth / 2, sigY + 4, { align: 'center' });

  // Class Teacher / Incharge Sig
  doc.line(pageWidth / 2 - sigLineWidth / 2, sigY, pageWidth / 2 + sigLineWidth / 2, sigY);
  doc.text('CLASS IN-CHARGE / HOD', pageWidth / 2, sigY + 4, { align: 'center' });

  // Principal / Officer Sig
  doc.line(pageWidth - margin - 8 - sigLineWidth, sigY, pageWidth - margin - 8, sigY);
  doc.text('PRINCIPAL / HEAD OF INST.', pageWidth - margin - 8 - sigLineWidth / 2, sigY + 4, { align: 'center' });

  // 7. Security disclaimer note at bottom
  doc.setFontSize(6);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(148, 163, 184);
  doc.text(
    '* Valid strictly for single campus departure. Must be deposited at Main Gate Checkpoint upon exit.',
    pageWidth / 2,
    pageHeight - margin - 2,
    { align: 'center' }
  );

  return doc;
}

export async function downloadGatePassPdf(
  pass: GatePass,
  options: GatePassPdfOptions = {}
): Promise<void> {
  const doc = await generateGatePassPdf(pass, options);
  const cleanPassNo = (pass.passNumber || 'GP').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`GatePass_${cleanPassNo}.pdf`);
}
