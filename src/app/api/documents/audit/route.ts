import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { canAccessDocumentBranch, writeDocumentAudit } from '@/lib/server-document-workspace';

const actionRequest = z.object({
  action: z.enum(['pdf_print', 'pdf_export', 'excel_export', 'excel_local_save', 'excel_open_external']),
  title: z.string().trim().min(1).max(240),
  branchId: z.string(),
  reportId: z.string().max(150).optional(),
});

export async function POST(request: Request) {
  const caller = await getAdminRequestContext(request);
  if (!caller) return NextResponse.json({ error: 'Sign in to Ledger.' }, { status: 401 });
  const input = actionRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Invalid document action.' }, { status: 400 });
  const { action, title, branchId, reportId } = input.data;
  if (!canAccessDocumentBranch(caller, branchId)) return NextResponse.json({ error: 'This institution is outside your access.' }, { status: 403 });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Audit service is unavailable.' }, { status: 503 });
  try {
    await writeDocumentAudit(db, caller, branchId, action, title, reportId);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Could not record the document action.' }, { status: 503 });
  }
}
