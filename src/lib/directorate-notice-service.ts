/**
 * SGPC Ledger — Directorate Inquiries & Official Notices Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * Powers Secretary Education, Assistant Director, and Head Office Secretariat:
 *  1. Inspect and Question financial & academic discrepancies
 *  2. Issue formal audit queries with tracked compliance deadlines
 *  3. Serve legally binding Directorate Notices (Show-Cause, Disbursement Freeze, Audit Summons)
 *  4. Log dispatch letters to DAK Outward registry & generate signed Directorate PDFs
 */

import { jsPDF } from 'jspdf';
import { Firestore, doc, setDoc, updateDoc, collection, getDocs, query, orderBy } from 'firebase/firestore';
import { DirectorateNotice, DirectorateQuery, DispatchLetter } from './types';
import { logAuditEvent } from './audit-log';

export function generateNoticeReferenceNumber(type: string = 'NOT'): string {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const typeCode = type.includes('Freeze') ? 'FRZ' : type.includes('Show-Cause') ? 'SCN' : 'ORD';
  return `SGPC/DES/2026-27/${typeCode}-${randomSuffix}`;
}

export function generateQueryReferenceNumber(): string {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `SGPC/DES/2026-27/QRY-${randomSuffix}`;
}

/**
 * Save an official Directorate Query to Firestore
 */
export async function submitDirectorateQuery(
  db: Firestore,
  queryData: Omit<DirectorateQuery, 'id' | 'referenceNo' | 'issuedAt' | 'status'>
): Promise<DirectorateQuery> {
  const id = `QRY_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const referenceNo = generateQueryReferenceNumber();
  const issuedAt = new Date().toISOString();

  const record: DirectorateQuery = {
    ...queryData,
    id,
    referenceNo,
    issuedAt,
    status: 'Pending Reply',
  };

  await setDoc(doc(db, 'directorate_queries', id), record);

  // Log executive audit event
  await logAuditEvent(db, {
    userId: queryData.issuedByUid,
    userName: queryData.issuedByName,
    userRole: queryData.issuedByRole,
    action: 'DIRECTORATE_QUERY_ISSUED',
    details: {
      queryId: id,
      referenceNo,
      branchId: queryData.branchId,
      branchName: queryData.branchName,
      category: queryData.category,
      observation: queryData.observation,
      deadline: queryData.deadlineDate,
    },
  });

  return record;
}

/**
 * Serve an official Directorate Notice to a branch
 * Automatically registers an outward dispatch letter in DAK and logs audit entry.
 */
export async function serveDirectorateNotice(
  db: Firestore,
  noticeData: Omit<DirectorateNotice, 'id' | 'noticeRefNo' | 'issuedAt' | 'status' | 'acknowledgementStatus'>
): Promise<DirectorateNotice & { dakSyncStatus: 'synced' | 'failed'; dakSyncError?: string }> {
  const id = `NOT_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const noticeRefNo = generateNoticeReferenceNumber(noticeData.noticeType);
  const issuedAt = new Date().toISOString();
  const dispatchId = `DISP_NOT_${id}`;

  const noticeRecord: DirectorateNotice = {
    ...noticeData,
    id,
    noticeRefNo,
    dispatchNo: noticeRefNo,
    issuedAt,
    status: 'Active',
    acknowledgementStatus: 'Dispatched',
  };

  // 1. Save to directorate_notices
  await setDoc(doc(db, 'directorate_notices', id), noticeRecord);

  // 2. Automatically register into DAK Outward Dispatch (dispatch_letters)
  const dispatchEntry: Partial<DispatchLetter> = {
    id: dispatchId,
    dispatchNo: noticeRefNo,
    date: new Date().toISOString().split('T')[0],
    recipient: `${noticeData.branchName} (Attention: Principal & Accounts Section)`,
    subject: `[DIRECTORATE DIRECTIVE] ${noticeData.noticeType}: ${noticeData.subject}`,
    content: `${noticeData.allegationDetails}\n\nDIRECTIVES ISSUED:\n${noticeData.prescribedDirectives}\n\nCompliance Deadline: ${noticeData.complianceDeadlineDate} (${noticeData.complianceDeadlineDays} days).`,
    language: 'Punjabi',
    fontFamily: 'Noto Sans Gurmukhi',
    fontSize: '14px',
    createdBy: noticeData.issuedByUid,
    branchId: noticeData.branchId,
    category: 'Executive Directive',
    priority: noticeData.noticeType.includes('Freeze') || noticeData.noticeType.includes('Show-Cause') ? 'High' : 'Normal',
    senderOffice: 'Directorate of Education, SGPC',
    senderDesignation: noticeData.issuedByRole === 'secretary_education' ? 'Secretary Education' : noticeData.issuedByRole === 'assistant_director' ? 'Assistant Director' : 'Head Office Directorate',
    senderName: noticeData.issuedByName,
    status: 'Dispatched',
    approvalStatus: 'Approved',
    approvedBy: noticeData.issuedByName,
    approvedAt: issuedAt,
    isInternal: true,
  };

  let dakSyncStatus: 'synced' | 'failed' = 'synced';
  let dakSyncError: string | undefined;

  try {
    await setDoc(doc(db, 'dispatch_letters', dispatchId), dispatchEntry);
  } catch (err: unknown) {
    dakSyncStatus = 'failed';
    dakSyncError =
      err instanceof Error && err.message
        ? err.message
        : 'Failed to mirror notice to dispatch_letters';
    console.warn('Could not mirror notice to dispatch_letters:', err);
    try {
      await updateDoc(doc(db, 'directorate_notices', id), {
        dakSyncStatus,
        dakSyncError,
      });
    } catch {
      // Surface failure via returned record even if secondary status update fails
    }
  }

  // 3. Log audit event
  await logAuditEvent(db, {
    userId: noticeData.issuedByUid,
    userName: noticeData.issuedByName,
    userRole: noticeData.issuedByRole,
    action: 'DIRECTORATE_NOTICE_SERVED',
    details: {
      noticeId: id,
      noticeRefNo,
      branchId: noticeData.branchId,
      branchName: noticeData.branchName,
      noticeType: noticeData.noticeType,
      subject: noticeData.subject,
      complianceDeadline: noticeData.complianceDeadlineDate,
      freezeAccountHeads: noticeData.freezeAccountHeads,
      dakSyncStatus,
      ...(dakSyncError ? { dakSyncError } : {}),
    },
  });

  return {
    ...noticeRecord,
    dakSyncStatus,
    ...(dakSyncError ? { dakSyncError } : {}),
  };
}

/**
 * Generate official Directorate Notice PDF with SGPC letterhead & verification seal
 */
export function generateDirectorateNoticePdf(notice: DirectorateNotice): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Watermark
  doc.saveGraphicsState();
  doc.setFontSize(50);
  doc.setTextColor(230, 230, 230);
  doc.text('SGPC DIRECTORATE', pageWidth / 2, pageHeight / 2, {
    align: 'center',
    angle: 45,
  });
  doc.restoreGraphicsState();

  // Header Box
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE', pageWidth / 2, 9, { align: 'center' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('DIRECTORATE OF EDUCATION (SGPC) • HEAD OFFICE', pageWidth / 2, 16, { align: 'center' });
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('TEJA SINGH SAMUNDRI HALL, SRI AMRITSAR / BAHADURGARH PATIALA', pageWidth / 2, 22, { align: 'center' });

  // Notice Reference Ribbon
  doc.setFillColor(241, 245, 249);
  doc.rect(14, 34, pageWidth - 28, 14, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(14, 34, pageWidth - 28, 14, 'S');

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(`DISPATCH REF NO: ${notice.noticeRefNo}`, 18, 42);
  doc.text(`DATE OF ISSUE: ${new Date(notice.issuedAt).toLocaleDateString('en-GB')}`, pageWidth - 18, 42, { align: 'right' });

  // Notice Type Banner
  const isSevere = notice.noticeType.includes('Freeze') || notice.noticeType.includes('Show-Cause');
  doc.setFillColor(isSevere ? 254 : 240, isSevere ? 226 : 249, isSevere ? 226 : 255);
  doc.rect(14, 53, pageWidth - 28, 12, 'F');
  doc.setDrawColor(isSevere ? 244 : 99, isSevere ? 63 : 102, isSevere ? 94 : 241);
  doc.rect(14, 53, pageWidth - 28, 12, 'S');

  doc.setFontSize(11);
  doc.setTextColor(isSevere ? 159 : 30, isSevere ? 18 : 58, isSevere ? 57 : 138);
  doc.setFont('helvetica', 'bold');
  doc.text(`OFFICIAL DIRECTIVE: ${notice.noticeType.toUpperCase()}`, pageWidth / 2, 60.5, { align: 'center' });

  // Recipient Block
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('TO:', 14, 73);
  doc.setFont('helvetica', 'normal');
  doc.text([
    `The Principal / In-charge & Accounts Section,`,
    `${notice.branchName},`,
    `Under the Directorate of Education, SGPC.`,
  ], 22, 73);

  // Subject
  doc.setFont('helvetica', 'bold');
  doc.text('SUBJECT:', 14, 91);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  const subjectLines = doc.splitTextToSize(notice.subject, pageWidth - 46);
  doc.text(subjectLines, 34, 91);

  let currentY = 91 + (subjectLines.length * 5) + 4;

  // Allegation / Findings
  doc.setFillColor(248, 250, 252);
  doc.rect(14, currentY, pageWidth - 28, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('1. OBSERVATION & DISCREPANCY FINDINGS (ਤੱਥ ਅਤੇ ਪੜਤਾਲ):', 16, currentY + 4.5);
  currentY += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const allegationLines = doc.splitTextToSize(notice.allegationDetails, pageWidth - 32);
  doc.text(allegationLines, 16, currentY);
  currentY += (allegationLines.length * 5) + 6;

  // Prescribed Directives
  doc.setFillColor(248, 250, 252);
  doc.rect(14, currentY, pageWidth - 28, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('2. ACTION MANDATE & COMPLIANCE DIRECTIVES (ਹੁਕਮ ਅਤੇ ਨਿਰਦੇਸ਼):', 16, currentY + 4.5);
  currentY += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const directiveLines = doc.splitTextToSize(notice.prescribedDirectives, pageWidth - 32);
  doc.text(directiveLines, 16, currentY);
  currentY += (directiveLines.length * 5) + 6;

  // Disbursement Freeze details if applicable
  if (notice.freezeAccountHeads && notice.freezeAccountHeads.length > 0) {
    doc.setFillColor(254, 242, 242);
    doc.rect(14, currentY, pageWidth - 28, 12, 'F');
    doc.setDrawColor(239, 68, 68);
    doc.rect(14, currentY, pageWidth - 28, 12, 'S');
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text('DISBURSEMENT FREEZE IN EFFECT:', 18, currentY + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(`Disbursements from heads [${notice.freezeAccountHeads.join(', ')}] are FROZEN pending audit satisfaction.`, 18, currentY + 9);
    currentY += 16;
  }

  // Compliance Mandate Box
  doc.setFillColor(255, 251, 235);
  doc.rect(14, currentY, pageWidth - 28, 14, 'F');
  doc.setDrawColor(245, 158, 11);
  doc.rect(14, currentY, pageWidth - 28, 14, 'S');

  doc.setTextColor(180, 83, 9);
  doc.setFont('helvetica', 'bold');
  doc.text('STRICT COMPLIANCE DEADLINE:', 18, currentY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Written explanation with certified records must reach the Directorate by ${notice.complianceDeadlineDate} (${notice.complianceDeadlineDays} Days).`, 18, currentY + 10);

  currentY += 24;

  // Signatory Box
  const signerTitle = notice.issuedByRole === 'secretary_education'
    ? 'Secretary (Education)'
    : notice.issuedByRole === 'assistant_director'
    ? 'Assistant Director (Education)'
    : 'Head Office Secretariat';

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.text(`ISSUED BY ORDER OF THE DIRECTORATE`, pageWidth - 18, currentY, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(`Signed: ${notice.issuedByName}`, pageWidth - 18, currentY + 6, { align: 'right' });
  doc.text(`${signerTitle}`, pageWidth - 18, currentY + 11, { align: 'right' });
  doc.text(`Directorate of Education, SGPC`, pageWidth - 18, currentY + 16, { align: 'right' });

  // Verification Seal
  doc.setDrawColor(79, 70, 229);
  doc.rect(18, currentY - 2, 45, 18);
  doc.setFontSize(7);
  doc.setTextColor(79, 70, 229);
  doc.setFont('helvetica', 'bold');
  doc.text('DIRECTORATE SEAL', 22, currentY + 3);
  doc.setFont('helvetica', 'normal');
  doc.text(`Ref: ${notice.noticeRefNo}`, 22, currentY + 8);
  doc.text(`Digitally Recorded in SGPC DAK`, 22, currentY + 13);

  // Footer
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('This is an official administrative notice issued under the authority of the Directorate of Education, Shiromani Gurdwara Parbandhak Committee.', pageWidth / 2, pageHeight - 8, { align: 'center' });

  return doc;
}

