/**
 * SGPC Ledger – Digital Office File & Immutable Noting Sheet Service
 *
 * Manages traceable office files (SGPC/EDU/YYYY/NNNN), departmental movement,
 * and chronological noting sheets where previous signed notes cannot be overwritten.
 */

import type { HeadOfficeDepartmentId } from './head-office-department-service';

export interface OfficeNoteEntry {
  noteNumber: number;
  authorName: string;
  authorDesignation: string;
  departmentId: HeadOfficeDepartmentId;
  content: string;
  createdAt: string;
  signed: boolean;
}

export interface FileMovementRecord {
  fromDepartment: string;
  toDepartment: string;
  movedBy: string;
  movedAt: string;
  remarks: string;
}

export interface OfficeFileRecord {
  fileId: string;
  fileNumber: string; // e.g., SGPC/EDU/2026/0142
  subject: string;
  branchId: string;
  institutionName: string;
  assignedDepartment: HeadOfficeDepartmentId;
  responsibleOfficer?: string;
  receivedDate: string;
  priority: 'Normal' | 'Urgent' | 'Confidential';
  status: 'Under scrutiny' | 'Awaiting recommendation' | 'Returned' | 'Approved' | 'Closed';
  attachmentsCount: number;
  inwardRef?: string;
  outwardRef?: string;
  notes: OfficeNoteEntry[];
  movementHistory: FileMovementRecord[];
}

export function generateOfficeFileNumber(year: number, sequence: number): string {
  return `SGPC/EDU/${year}/${String(sequence).padStart(4, '0')}`;
}

/**
 * Appends a new note to an office file's chronological noting sheet.
 * Previous signed notes are strictly immutable and preserved.
 */
export function appendOfficeNote(
  file: OfficeFileRecord,
  newNote: Omit<OfficeNoteEntry, 'noteNumber' | 'createdAt'>
): OfficeFileRecord {
  if (!newNote.content.trim()) {
    throw new Error('Office note content cannot be empty.');
  }
  const nextNumber = file.notes.length + 1;
  const entry: OfficeNoteEntry = {
    ...newNote,
    noteNumber: nextNumber,
    createdAt: new Date().toISOString(),
  };
  return {
    ...file,
    notes: [...file.notes, entry],
  };
}

/**
 * Moves an office file to another Head Office department and records movement history.
 */
export function forwardOfficeFile(
  file: OfficeFileRecord,
  toDepartment: HeadOfficeDepartmentId,
  movedBy: string,
  remarks: string
): OfficeFileRecord {
  const movement: FileMovementRecord = {
    fromDepartment: file.assignedDepartment,
    toDepartment,
    movedBy,
    movedAt: new Date().toISOString(),
    remarks,
  };
  return {
    ...file,
    assignedDepartment: toDepartment,
    movementHistory: [...file.movementHistory, movement],
  };
}
