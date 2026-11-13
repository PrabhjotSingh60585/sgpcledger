import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const fail = (message: string, status: number) => NextResponse.json({ success: false, error: message }, { status });
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return fail('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) return fail('Complete accounting two-factor verification first.', 403);
  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) return fail('Only authorised central finance roles may create ERP masters from Tally.', 403);
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') return fail('Your account is not active.', 403);

  const db = getAdminDb();
  if (!db) return fail('Accounting database is unavailable.', 503);
  let body: any;
  try { body = await request.json(); } catch { return fail('Request body must be valid JSON.', 400); }

  const branchId = String(body.branchId || '').trim();
  const kind = String(body.kind || '').trim().toLowerCase();
  const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 240);
  const nature = String(body.nature || 'Expense').trim();
  if (!branchId || branchId.length > 180 || branchId.includes('/')) return fail('Valid branch ID is required.', 400);
  if (!['vendor', 'budget_head'].includes(kind)) return fail('Only Vendor and Budget Head ERP masters can be created here.', 400);
  if (name.length < 2) return fail('Enter a valid ERP master name.', 400);
  if (kind === 'budget_head' && !['Income', 'Expense'].includes(nature)) return fail('Budget head nature must be Income or Expense.', 400);

  const normalizedName = name.toLocaleLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();
  const id = digest('tally-import|' + branchId + '|' + kind + '|' + normalizedName).slice(0, 40);
  const partyRef = db.collection('users').doc(branchId).collection('parties').doc(id);
  const now = new Date().toISOString();
  try {
    const result = await db.runTransaction(async (tx: any) => {
      const existing = await tx.get(partyRef);
      if (existing.exists) {
        const data = existing.data() || {};
        if (String(data.name || '').toLocaleLowerCase() !== normalizedName || data.type !== (kind === 'vendor' ? 'Vendor' : 'Budget Head')) {
          return { conflict: true };
        }
        return { created: false, party: { id, name: data.name, type: data.type, nature: data.nature || nature, branchId } };
      }
      const party = {
        id, name, type: kind === 'vendor' ? 'Vendor' : 'Budget Head',
        nature: kind === 'budget_head' ? nature : undefined,
        category: 'Tally Chart of Accounts',
        userId: principal.uid, branchId, isActive: true,
        status: 'Approved', createdAt: now, createdBy: principal.uid,
        source: 'TALLY_LEDGER_MAPPING',
      };
      tx.create(partyRef, party);
      const auditRef = db.collection('audit_logs').doc();
      tx.create(auditRef, {
        action: 'TALLY_ERP_MASTER_CREATED', module: 'tally_ledger_mapping',
        recordId: id, branchId, actorUid: principal.uid, actorRole: role,
        createdAt: now, details: { kind, name, nature: kind === 'budget_head' ? nature : null },
      });
      return { created: true, party: { id, name, type: party.type, nature, branchId } };
    });
    if (result.conflict) return fail('A conflicting ERP master already uses this generated identity. Review the existing master before proceeding.', 409);
    return NextResponse.json({ success: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Tally ERP master] Create failed', error);
    return fail('Unable to create the ERP master. No ledger mapping was saved.', 500);
  }
}
