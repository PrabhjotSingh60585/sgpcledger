'use client';

import type { User } from 'firebase/auth';
import * as XLSX from 'xlsx';
import { openExcelWorkspaceDialog } from '@/lib/desktop-document-workspace';
import { buildSalaryDraftWorkbook, DRAFT_WORKBOOK_DETAILS_SHEET, DRAFT_WORKBOOK_HEADERS, DRAFT_WORKBOOK_SHEET, type DraftWorkbookRow } from './salary-draft-workbook';

function readDraftCells(bytes: Uint8Array<ArrayBuffer>) {
  const workbook = XLSX.read(bytes, { type: 'array', cellFormula: true });
  const sheet = workbook.Sheets[DRAFT_WORKBOOK_SHEET];
  if (workbook.SheetNames.some((name) => name !== DRAFT_WORKBOOK_SHEET && name !== DRAFT_WORKBOOK_DETAILS_SHEET) || !sheet?.['!ref']) {
    throw new Error('Open a workbook exported from Draft Inputs.');
  }
  const range = XLSX.utils.decode_range(sheet['!ref']);
  if (range.e.r > 150 || range.e.c > DRAFT_WORKBOOK_HEADERS.length - 1 || !range.e.r ||
      !DRAFT_WORKBOOK_HEADERS.every((header, column) => sheet[XLSX.utils.encode_cell({ r: 0, c: column })]?.v === header)) {
    throw new Error('The draft workbook headers or dimensions changed. Export a fresh copy from Draft Inputs.');
  }
  return Array.from({ length: range.e.r }, (_, index) => DRAFT_WORKBOOK_HEADERS.map((_, column) => {
    const cell = sheet[XLSX.utils.encode_cell({ r: index + 1, c: column })];
    const value = cell?.v;
    return {
      value: typeof value === 'number' || typeof value === 'string' ? value : null,
      formula: cell?.f,
    };
  }));
}

export async function openSalaryDraftWorkspace(
  user: User, ids: string[],
  onApprovalResult: (message: string, failed: boolean) => void,
  schoolName?: string,
) {
  async function requestDrafts(body: unknown) {
    const token = await user.getIdToken();
    const response = await fetch('/api/salary/draft-workbook', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not open salary drafts.');
    return result;
  }
  if (ids.length > 150) throw new Error('Use the employee or month filters to select up to 150 draft records.');
  const { branchId, drafts } = await requestDrafts({ action: 'export', ids }) as { branchId: string; drafts: DraftWorkbookRow[] };
  const { workbook, editableCells } = buildSalaryDraftWorkbook(drafts, schoolName);
  let awaitingApproval: string[] = [];
  let submitting = false;
  openExcelWorkspaceDialog({
    title: 'Salary Draft Inputs',
    fileName: 'Salary_Draft_Inputs.xlsx',
    branchId, workbook, editableCells,
    salaryActions: {
      compare: (bytes) => requestDrafts({ action: 'compare', rows: readDraftCells(bytes) }),
      importDraft: async (bytes) => {
        const result = await requestDrafts({ action: 'import', rows: readDraftCells(bytes) });
        if (result.issues?.length) throw new Error(result.issues[0]);
        if (!result.importedIds?.length) throw new Error('There are no draft changes to import.');
        awaitingApproval = result.importedIds;
      },
      onApproval: async () => {
        if (submitting || !awaitingApproval.length) return;
        if (!window.confirm(`Submit ${awaitingApproval.length} imported salary draft(s) for approval?`)) return;
        submitting = true;
        const failed: string[] = [];
        for (const salaryId of awaitingApproval) {
          try {
            const token = await user.getIdToken();
            const response = await fetch('/api/approval-requests/submit-salary', {
              method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ salaryId }),
            });
            if (!response.ok) failed.push(salaryId);
          } catch {
            failed.push(salaryId);
          }
        }
        const count = awaitingApproval.length - failed.length;
        awaitingApproval = failed;
        submitting = false;
        onApprovalResult(failed.length
          ? `${count} draft(s) submitted. ${failed.length} could not be submitted and are available to retry.`
          : `${count} draft(s) submitted to the existing approval workflow.`, Boolean(failed.length));
      },
    },
  });
}
