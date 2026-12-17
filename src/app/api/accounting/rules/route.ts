import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { isSupportedAccountingSourceModule } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];

export type AccountingRuleCondition = {
  field: string;
  operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'in';
  value: any;
};

export type AccountingRuleLineTemplate = {
  accountType: 'debit' | 'credit';
  accountId: string;
  accountName?: string;
  tallyLedgerName?: string;
  amountExpression: 'event.amount' | 'custom_head';
  headId?: string;
  percentage?: number;
};

export type AccountingAutomationRule = {
  id: string;
  ruleCode: string;
  name: string;
  description: string;
  sourceModule: string;
  branchScope: string; // 'all' or specific branchId
  triggerEvent: string;
  conditions: AccountingRuleCondition[];
  lineTemplates: AccountingRuleLineTemplate[];
  version: number;
  status: 'draft' | 'pending_approval' | 'shadow' | 'active' | 'superseded' | 'disabled';
  priority: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  createdBy: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
  auditTrail: Array<{
    action: string;
    actor: string;
    role: string;
    timestamp: string;
    reason?: string;
  }>;
};

/**
 * GET /api/accounting/rules
 * Fetch versioned deterministic accounting rules.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  const isBranch = BRANCH_ROLES.includes(role);
  const isCentral = CENTRAL_ROLES.includes(role);
  if (!isBranch && !isCentral) return jsonError('Unauthorized to view accounting rules.', 403);

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  const { searchParams } = new URL(request.url);
  const branchId = isBranch ? (principal.branchId || principal.profile?.branchId || '') : searchParams.get('branchId');
  const moduleFilter = searchParams.get('sourceModule');
  const statusFilter = searchParams.get('status');

  try {
    const snap = await db.collection('accounting_automation_rules').get();
    let rules: AccountingAutomationRule[] = snap.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as any),
    }));

    if (branchId && branchId !== 'all') {
      rules = rules.filter((r) => r.branchScope === 'all' || r.branchScope === branchId);
    }
    if (moduleFilter && moduleFilter !== 'all') {
      rules = rules.filter((r) => r.sourceModule === moduleFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      rules = rules.filter((r) => r.status === statusFilter);
    }

    rules.sort((a, b) => (b.priority || 0) - (a.priority || 0) || b.version - a.version);

    return NextResponse.json({ success: true, rules }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    console.error('[Accounting Rules GET] Failed to fetch rules', err);
    return jsonError('Failed to retrieve accounting automation rules.', 500);
  }
}

/**
 * POST /api/accounting/rules
 * Rule lifecycle actions: 'draft', 'shadow_test', 'submit_for_approval', 'approve', 'disable'
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Invalid JSON payload.', 400);
  }

  const action = String(body.action || '').trim();

  // 1. SHADOW TEST SIMULATION (No writes, available to authorized staff/central)
  if (action === 'shadow_test') {
    const { rule, sampleEvent } = body;
    if (!rule || !sampleEvent) return jsonError('Both rule definition and sample event are required for shadow test.', 400);

    // Validate balance in line templates
    const debits = (rule.lineTemplates || []).filter((l: any) => l.accountType === 'debit');
    const credits = (rule.lineTemplates || []).filter((l: any) => l.accountType === 'credit');

    if (!debits.length || !credits.length) {
      return jsonError('Rule must contain at least one Debit and one Credit line.', 400);
    }

    const testAmount = Number(sampleEvent.amount || 10000);
    const simulatedJournalLines = [
      ...debits.map((d: any) => ({
        accountId: d.accountId,
        accountName: d.accountName || d.accountId,
        tallyLedgerName: d.tallyLedgerName,
        debit: testAmount,
        credit: 0,
      })),
      ...credits.map((c: any) => ({
        accountId: c.accountId,
        accountName: c.accountName || c.accountId,
        tallyLedgerName: c.tallyLedgerName,
        debit: 0,
        credit: testAmount,
      })),
    ];

    const totalDebit = simulatedJournalLines.reduce((s, l) => s + l.debit, 0);
    const totalCredit = simulatedJournalLines.reduce((s, l) => s + l.credit, 0);
    const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;

    // Check collision with existing active rules in the same scope
    const existingRulesSnap = await db.collection('accounting_automation_rules')
      .where('sourceModule', '==', rule.sourceModule)
      .where('status', '==', 'active')
      .get();

    const collisions = existingRulesSnap.docs
      .map(d => ({ id: d.id, ...d.data() as any }))
      .filter((r: any) => r.id !== rule.id && (r.branchScope === 'all' || r.branchScope === rule.branchScope));

    return NextResponse.json({
      success: true,
      simulation: {
        isBalanced,
        totalDebit,
        totalCredit,
        simulatedJournalLines,
        collisionWarning: collisions.length > 0 ? `Collides with ${collisions.length} existing active rule(s) in the same scope.` : null,
        collisions: collisions.map((c: any) => ({ id: c.id, ruleCode: c.ruleCode, name: c.name, priority: c.priority })),
      },
    });
  }

  // 2. DRAFT A NEW RULE
  if (action === 'draft') {
    if (principal.isSuperAdmin || !['admin', 'auditor', 'principal', 'secretary_education'].includes(role)) {
      return jsonError('Unauthorized to create rule drafts.', 403);
    }

    const {
      ruleCode,
      name,
      description,
      sourceModule,
      branchScope = 'all',
      triggerEvent,
      conditions = [],
      lineTemplates = [],
      priority = 10,
      effectiveFrom,
      effectiveTo = null,
    } = body;

    if (!ruleCode || !name || !sourceModule || !effectiveFrom) {
      return jsonError('ruleCode, name, sourceModule, and effectiveFrom are required.', 400);
    }

    if (!isSupportedAccountingSourceModule(sourceModule)) {
      return jsonError(`Source module '${sourceModule}' is not a recognized accounting source.`, 400);
    }

    // Validate lines balance template
    const hasDebit = lineTemplates.some((l: any) => l.accountType === 'debit');
    const hasCredit = lineTemplates.some((l: any) => l.accountType === 'credit');
    if (!hasDebit || !hasCredit) {
      return jsonError('Rule template must specify at least one Debit and one Credit account head.', 400);
    }

    const now = new Date().toISOString();
    const ruleRef = db.collection('accounting_automation_rules').doc();
    const newRule: AccountingAutomationRule = {
      id: ruleRef.id,
      ruleCode: String(ruleCode).toUpperCase().trim(),
      name: String(name).trim(),
      description: String(description || '').trim(),
      sourceModule,
      branchScope,
      triggerEvent: String(triggerEvent || 'on_source_event_received').trim(),
      conditions,
      lineTemplates,
      version: 1,
      status: 'draft',
      priority: Number(priority) || 10,
      effectiveFrom,
      effectiveTo,
      createdBy: String(principal.profile?.displayName || principal.authEmail || principal.uid),
      createdAt: now,
      updatedAt: now,
      auditTrail: [
        {
          action: 'CREATED_DRAFT',
          actor: String(principal.profile?.displayName || principal.authEmail || principal.uid),
          role,
          timestamp: now,
          reason: 'Initial deterministic rule draft',
        },
      ],
    };

    await ruleRef.set(newRule);
    return NextResponse.json({ success: true, rule: newRule });
  }

  // 3. SUBMIT FOR APPROVAL
  if (action === 'submit_for_approval') {
    const { ruleId } = body;
    if (!ruleId) return jsonError('ruleId is required.', 400);

    const ruleRef = db.collection('accounting_automation_rules').doc(ruleId);
    const snap = await ruleRef.get();
    if (!snap.exists) return jsonError('Rule not found.', 404);

    const rule = snap.data() as AccountingAutomationRule;
    if (rule.status !== 'draft' && rule.status !== 'shadow') {
      return jsonError(`Cannot submit rule in '${rule.status}' status.`, 400);
    }

    const now = new Date().toISOString();
    await ruleRef.update({
      status: 'pending_approval',
      updatedAt: now,
      auditTrail: [
        ...(rule.auditTrail || []),
        {
          action: 'SUBMITTED_FOR_APPROVAL',
          actor: String(principal.profile?.displayName || principal.authEmail || principal.uid),
          role,
          timestamp: now,
        },
      ],
    });

    return NextResponse.json({ success: true, message: 'Rule submitted for central finance approval.' });
  }

  // 4. APPROVE RULE (Central Finance Role + 2FA strictly required)
  if (action === 'approve') {
    if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) {
      return jsonError('Only authorized Central Finance roles (Admin, Auditor, Secretary) can approve accounting rules.', 403);
    }
    if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
      return jsonError('Two-factor authentication is required to approve accounting rules.', 403);
    }

    const { ruleId, reason } = body;
    if (!ruleId) return jsonError('ruleId is required.', 400);

    const ruleRef = db.collection('accounting_automation_rules').doc(ruleId);
    const snap = await ruleRef.get();
    if (!snap.exists) return jsonError('Rule not found.', 404);

    const rule = snap.data() as AccountingAutomationRule;
    const now = new Date().toISOString();

    await db.runTransaction(async (t) => {
      // Find previous active version of this rule code in this scope
      const prevActiveSnap = await t.get(
        db.collection('accounting_automation_rules')
          .where('ruleCode', '==', rule.ruleCode)
          .where('branchScope', '==', rule.branchScope)
          .where('status', '==', 'active')
      );

      for (const doc of prevActiveSnap.docs) {
        if (doc.id !== ruleId) {
          t.update(doc.ref, {
            status: 'superseded',
            updatedAt: now,
            auditTrail: [
              ...(doc.data().auditTrail || []),
              {
                action: 'SUPERSEDED',
                actor: String(principal.profile?.displayName || principal.authEmail || principal.uid),
                role,
                timestamp: now,
                reason: `Superseded by rule version ${rule.version}`,
              },
            ],
          });
        }
      }

      t.update(ruleRef, {
        status: 'active',
        approvedBy: String(principal.profile?.displayName || principal.authEmail || principal.uid),
        approvedAt: now,
        updatedAt: now,
        auditTrail: [
          ...(rule.auditTrail || []),
          {
            action: 'APPROVED_AND_ACTIVATED',
            actor: String(principal.profile?.displayName || principal.authEmail || principal.uid),
            role,
            timestamp: now,
            reason: String(reason || 'Approved by central authority').trim(),
          },
        ],
      });
    });

    return NextResponse.json({ success: true, message: `Rule ${rule.ruleCode} v${rule.version} approved and active.` });
  }

  // 5. DISABLE RULE
  if (action === 'disable') {
    if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) {
      return jsonError('Only authorized central finance roles can disable accounting rules.', 403);
    }

    const { ruleId, reason } = body;
    if (!ruleId || !reason || String(reason).trim().length < 5) {
      return jsonError('ruleId and an audit reason of at least 5 characters are required.', 400);
    }

    const ruleRef = db.collection('accounting_automation_rules').doc(ruleId);
    const snap = await ruleRef.get();
    if (!snap.exists) return jsonError('Rule not found.', 404);

    const rule = snap.data() as AccountingAutomationRule;
    const now = new Date().toISOString();

    await ruleRef.update({
      status: 'disabled',
      updatedAt: now,
      auditTrail: [
        ...(rule.auditTrail || []),
        {
          action: 'DISABLED',
          actor: String(principal.profile?.displayName || principal.authEmail || principal.uid),
          role,
          timestamp: now,
          reason: String(reason).trim(),
        },
      ],
    });

    return NextResponse.json({ success: true, message: `Rule ${rule.ruleCode} disabled.` });
  }

  return jsonError(`Unknown action '${action}'.`, 400);
}
