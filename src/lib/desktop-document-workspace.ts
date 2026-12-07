'use client';

import type { UniversalReportPayload } from '@/lib/reporting/report-types';
import type { PdfCustomSettings, ReportCustomizationTemplate } from '@/lib/report-designer/template-types';
import type { WorkbookModel } from '@/lib/spreadsheet/excel-formula-engine';

export type DocumentWorkspaceMode = 'pdf' | 'excel';

export type DocumentWorkspaceCommandName =
  | 'save'
  | 'save-as'
  | 'edit'
  | 'print'
  | 'undo'
  | 'redo'
  | 'find'
  | 'recalculate'
  | 'switch-pdf'
  | 'switch-excel'
  | 'toggle-designer';

export interface ActiveDocumentWorkspaceState {
  open: boolean;
  mode: DocumentWorkspaceMode | null;
  title: string;
  subtitle?: string;
  reportId?: string;
  isDirty?: boolean;
  canSaveToErp?: boolean;
  sourceKind?: 'report' | 'file' | 'salary-workbook';
}

export interface PdfDesignerLaunchPayload {
  title: string;
  subtitle?: string;
  reportId?: string;
  branchId?: string;
  canPrint?: boolean;
  authorize?: (action: 'read' | 'print') => void;
  payload?: UniversalReportPayload;
  template?: ReportCustomizationTemplate;
  initialPdfSettings?: Partial<PdfCustomSettings>;
  initialHideZeroBalance?: boolean;
  pdfBytes?: Uint8Array;
  fileName?: string;
  sourceFile?: File;
  fromWorkbook?: boolean;
}

export interface ExcelWorkspaceLaunchPayload {
  title: string;
  fileName?: string;
  reportId?: string;
  branchId?: string;
  canPrint?: boolean;
  authorize?: (action: 'read' | 'print') => void;
  workbook?: WorkbookModel;
  xlsxBytes?: Uint8Array;
  reportPayload?: UniversalReportPayload;
  editableCells?: Readonly<Record<string, readonly string[]>>;
  salaryActions?: {
    compare: (bytes: Uint8Array<ArrayBuffer>) => Promise<{
      rows: { employee: string; field: string; previous: string | number | null; proposed: string | number | null }[];
      issues: string[];
    }>;
    importDraft: (bytes: Uint8Array<ArrayBuffer>) => Promise<void>;
    onApproval?: () => void;
  };
  sourceFile?: File;
}

export type DocumentWorkspaceLaunchDetail =
  | { kind: 'pdf'; payload: PdfDesignerLaunchPayload }
  | { kind: 'excel'; payload: ExcelWorkspaceLaunchPayload };

export const DOCUMENT_WORKSPACE_OPEN_EVENT = 'sgpc:open-document-workspace';
export const DOCUMENT_WORKSPACE_CLOSE_EVENT = 'sgpc:close-document-workspace';
export const DOCUMENT_WORKSPACE_STATE_EVENT = 'sgpc:document-workspace-state';
export const DOCUMENT_WORKSPACE_COMMAND_EVENT = 'sgpc:document-workspace-command';

let currentWorkspaceState: ActiveDocumentWorkspaceState = {
  open: false,
  mode: null,
  title: '',
};

export function getActiveDocumentWorkspaceState(): ActiveDocumentWorkspaceState {
  return currentWorkspaceState;
}

export function publishDocumentWorkspaceState(state: ActiveDocumentWorkspaceState): void {
  currentWorkspaceState = state;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ActiveDocumentWorkspaceState>(DOCUMENT_WORKSPACE_STATE_EVENT, { detail: state }));
}

export function openPdfDesignerWorkspace(payload: PdfDesignerLaunchPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<DocumentWorkspaceLaunchDetail>(DOCUMENT_WORKSPACE_OPEN_EVENT, {
      detail: { kind: 'pdf', payload },
    })
  );
}

export function openExcelWorkspaceDialog(payload: ExcelWorkspaceLaunchPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<DocumentWorkspaceLaunchDetail>(DOCUMENT_WORKSPACE_OPEN_EVENT, {
      detail: { kind: 'excel', payload },
    })
  );
}

export function closeDocumentWorkspace(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(DOCUMENT_WORKSPACE_CLOSE_EVENT));
}

export function dispatchDocumentCommand(
  command: DocumentWorkspaceCommandName,
  detail?: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(DOCUMENT_WORKSPACE_COMMAND_EVENT, {
      detail: { command, ...(detail || {}) },
    })
  );
}

export async function recordDocumentWorkspaceAudit(entry: {
  action: 'pdf_print' | 'pdf_export' | 'pdf_template_save' | 'excel_export' | 'excel_import_draft' | 'excel_local_save' | 'excel_open_external' | 'sheets_export';
  title: string;
  reportId?: string;
  branchId?: string;
  idToken?: string | null;
}): Promise<void> {
  if (!entry.idToken) throw new Error('Sign in to perform this document action.');
  const { idToken, ...body } = entry;
  const response = await fetch('/api/documents/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Could not record this document action. Check your connection and permissions.');
}

