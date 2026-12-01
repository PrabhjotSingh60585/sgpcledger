import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { DocumentSnapshot, Firestore, Transaction } from 'firebase-admin/firestore';
import { getAdminRequestContext, type AdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { documentAuditEntry } from '@/lib/server-document-workspace';
import {
  buildDraftWorkbookRow, DRAFT_WORKBOOK_HEADERS, draftRowFormulas, draftRowValues, recalculateBasicDraft,
} from '@/lib/salary-draft-workbook';
import type { Employee, Salary } from '@/lib/types';

const recordId = z.string().regex(/^[\w-]{1,150}$/);
const cell = z.object({ value: z.union([z.number().finite(), z.string().max(1000)]).nullable(), formula: z.string().max(250).optional() });
const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('export'), ids: z.array(recordId).min(1).max(150) }),
  z.object({
    action: z.enum(['compare', 'import']),
    rows: z.array(z.array(cell).length(DRAFT_WORKBOOK_HEADERS.length)).min(1).max(150),
  }),
]);

function ownsInstitution(caller: AdminRequestContext, branchId: string) {
  return Boolean(branchId) && [caller.uid, caller.profile.branchId, caller.profile.branchCode, caller.authEmail, caller.profile.email]
    .some((value) => value?.trim().toLowerCase() === branchId.trim().toLowerCase());
}

function revision(snapshot: DocumentSnapshot) {
  return `${snapshot.updateTime?.seconds}:${snapshot.updateTime?.nanoseconds}`;
}

async function loadDrafts(db: Firestore, tx: Transaction, caller: AdminRequestContext, ids: string[]) {
  const salaries = await tx.getAll(...ids.map((id) => db.collection('salaries').doc(id)));
  const records = salaries.map((snapshot) => {
    const salary = snapshot.data() as (Salary & { approvalRequestId?: string }) | undefined;
    if (!salary || !ownsInstitution(caller, salary.branchId) || salary.status !== 'draft' ||
        salary.isLocked || salary.isDisbursed || salary.disbursementVoucherId || salary.approvalRequestId ||
        salary.approvedAt || !recordId.safeParse(salary.employeeId).success) {
      throw new Error('A payroll row is unavailable, locked, or no longer an editable institutional draft.');
    }
    return { snapshot, salary: { ...salary, id: snapshot.id } };
  });
  const branchId = records[0].salary.branchId;
  if (records.some(({ salary }) => salary.branchId !== branchId)) throw new Error('Select drafts from one institution.');
  const employeeIds = [...new Set(records.map(({ salary }) => salary.employeeId))];
  const employees = await tx.getAll(...employeeIds.map((id) => db.collection('employees').doc(id)));
  const byId = new Map(employees.map((snapshot) => [snapshot.id, snapshot]));
  const drafts = records.map(({ snapshot, salary }) => {
    const staff = byId.get(salary.employeeId);
    const employee = staff?.data() as Employee | undefined;
    if (!employee || !staff || !ownsInstitution(caller, employee.branchId)) throw new Error('A draft employee is outside your institution.');
    const row = buildDraftWorkbookRow(salary, employee, `${revision(snapshot)}|${revision(staff)}`);
    if (employee.status?.toLowerCase() !== 'active') row.rule = null;
    return { snapshot, row };
  });
  return { branchId, drafts };
}

export async function POST(request: Request) {
  const caller = await getAdminRequestContext(request);
  if (!caller || !['principal', 'branch'].includes(caller.canonicalRole || '')) {
    return NextResponse.json({ error: 'A branch or principal sign-in is required to edit salary drafts.' }, { status: 403 });
  }
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Select up to 150 valid payroll drafts.' }, { status: 400 });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Salary drafts are unavailable.' }, { status: 503 });
  const data = input.data;
  const ids = data.action === 'export' ? data.ids : data.rows.map((row) => row[0].value);
  const validIds = z.array(recordId).safeParse(ids);
  if (!validIds.success || new Set(ids).size !== ids.length) {
    return NextResponse.json({ error: 'Salary IDs must be valid and unique.' }, { status: 400 });
  }

  try {
    const audit = db.collection('audit_logs').doc();
    const result = await db.runTransaction(async (tx) => {
      const { branchId, drafts } = await loadDrafts(db, tx, caller, validIds.data);
      if (data.action === 'export') {
        tx.create(audit, documentAuditEntry(caller, branchId, 'excel_export', 'Salary Draft Inputs'));
        return { branchId, drafts: drafts.map(({ row }) => row) };
      }

      const issues: string[] = [];
      const rows: { employee: string; field: string; previous: string | number; proposed: string | number }[] = [];
      const updates: { snapshot: DocumentSnapshot; patch: Partial<Salary> }[] = [];
      drafts.forEach(({ snapshot, row }, index) => {
        const values = data.rows[index];
        const expected = draftRowValues(row);
        const expectedFormulas = draftRowFormulas(row, index);
        const mismatch = values.some((item, column) => {
          const formula = expectedFormulas[String.fromCharCode(65 + column)];
          if (formula) return item.formula?.replace(/^=/, '').toUpperCase() !== formula;
          if (item.formula) return true;
          if (column === 13 || (column === 8 && row.rule)) return false;
          return (item.value ?? '') !== expected[column];
        });
        const position = index + 2;
        if (mismatch) {
          issues.push(`Row ${position} changed a protected cell, or its ERP source has changed. Export a fresh draft workbook.`);
          return;
        }
        const description = values[13].value ?? '';
        const lwp = values[8].value;
        if (typeof description !== 'string' || description.length > 500 || /^\s*[=+@]/.test(description)) {
          issues.push(`Row ${position} needs a plain text description of up to 500 characters.`);
          return;
        }
        const patch: Partial<Salary> = {};
        if (description !== row.description) {
          patch.description = description;
          rows.push({ employee: row.employee, field: 'Description', previous: row.description, proposed: description });
        }
        if (row.rule && lwp !== row.lwp) {
          if (typeof lwp !== 'number' || lwp < 0 || lwp > row.days - row.breaks || Math.abs(lwp * 100 - Math.round(lwp * 100)) > 1e-7) {
            issues.push(`Row ${position} has invalid leave without pay days.`);
            return;
          }
          const { payable, amount } = recalculateBasicDraft(row, lwp);
          Object.assign(patch, { lwp, payableDays: payable, basicSalary: amount, grossSalary: amount, totalEarnings: amount, netSalary: amount, netPayable: amount });
          rows.push(
            { employee: row.employee, field: 'LWP days', previous: row.lwp, proposed: lwp },
            { employee: row.employee, field: 'Payable days', previous: row.payable, proposed: payable },
            { employee: row.employee, field: 'Gross salary', previous: row.gross, proposed: amount },
            { employee: row.employee, field: 'Net salary', previous: row.net, proposed: amount },
          );
        }
        if (Object.keys(patch).length) updates.push({ snapshot, patch });
      });
      if (data.action === 'import' && !issues.length && updates.length) {
        const updatedAt = new Date().toISOString();
        updates.forEach(({ snapshot, patch }) => tx.update(snapshot.ref, { ...patch, updatedAt }));
        tx.create(audit, {
          ...documentAuditEntry(caller, branchId, 'excel_import_draft', 'Salary Draft Inputs'),
          details: { salaryIds: updates.map(({ snapshot }) => snapshot.id), changeCount: rows.length },
        });
      }
      return { rows, issues, importedIds: data.action === 'import' && !issues.length ? updates.map(({ snapshot }) => snapshot.id) : [] };
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const known = /^A payroll row|^A draft employee|^Select drafts/.test(message);
    return NextResponse.json({ error: known ? message : 'Could not process the salary draft workbook.' }, { status: known ? 409 : 503 });
  }
}
