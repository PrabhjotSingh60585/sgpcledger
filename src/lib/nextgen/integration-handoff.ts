/**
 * SGPC Ledger — NextGen Integration 2.0 canonical cross-module handoffs.
 *
 * All cross-feature handoffs produce deterministic, idempotent draft records in
 * existing ERP collections (`purchase_orders`) without bypassing approvals,
 * placing orders, or posting accounting vouchers.
 *
 * Framework-free for direct node:test verification.
 */

export interface CanonicalHandoffMeta {
  handoffKey: string;
  sourceModule: 'market' | 'contract' | 'maint';
  sourceId: string;
  sourceRevision: string;
  targetCollection: 'purchase_orders';
  createdBy: string;
  branchId: string;
  createdAt: string;
}

function sanitizeIdPart(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'unknown';
}

export function buildCanonicalHandoffKey(
  sourceModule: 'market' | 'contract' | 'maint',
  sourceId: string,
  targetModule: string,
  revision: string = '1'
): string {
  return [
    sanitizeIdPart(sourceModule),
    sanitizeIdPart(sourceId),
    sanitizeIdPart(targetModule),
    sanitizeIdPart(revision),
  ].join('__');
}

export interface MarketRfqQuoteDraftInput {
  rfqId: string;
  rfqTitle: string;
  branchId: string;
  vendorId?: string | null;
  vendorName: string;
  items: Array<{ description: string; quantity: number; unit?: string; unitRate?: number }>;
  quoteTotal: number;
  actorUid: string;
  nowIso?: string;
}

export function buildPurchaseRequestDraftFromQuote(input: MarketRfqQuoteDraftInput) {
  const nowIso = input.nowIso || new Date().toISOString();
  const handoffKey = buildCanonicalHandoffKey('market', input.rfqId, 'purchase_request', 'v1');
  const draftId = `pr_rfq_${sanitizeIdPart(input.rfqId)}`;
  return {
    draftId,
    handoffKey,
    payload: {
      id: draftId,
      branchId: input.branchId,
      title: `PR from RFQ: ${input.rfqTitle}`.slice(0, 180),
      vendorId: input.vendorId || null,
      vendorName: input.vendorName,
      status: 'Draft',
      requiresApproval: true,
      autoOrdered: false,
      postedToLedger: false,
      sourceModule: 'market',
      sourceRfqId: input.rfqId,
      handoffKey,
      items: input.items.map((item) => {
        const qty = Math.max(0, Number(item.quantity) || 0);
        const rate = Math.max(0, Number(item.unitRate) || 0);
        return {
          name: item.description,
          quantity: qty,
          unit: item.unit || 'nos',
          estimatedAmount: Math.round(qty * rate * 100) / 100,
        };
      }),
      estimatedTotal: Math.round(Math.max(0, Number(input.quoteTotal) || 0) * 100) / 100,
      createdBy: input.actorUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export interface ContractMilestoneDraftInput {
  contractId: string;
  contractTitle: string;
  contractVersion: number;
  milestoneId: string;
  milestoneTitle: string;
  branchId: string;
  vendorId?: string | null;
  vendorName: string;
  amount: number | null | undefined;
  actorUid: string;
  nowIso?: string;
}

export function buildBillReviewDraftFromMilestone(input: ContractMilestoneDraftInput) {
  const nowIso = input.nowIso || new Date().toISOString();
  const handoffKey = buildCanonicalHandoffKey(
    'contract',
    `${input.contractId}_${input.milestoneId}`,
    'bill_review',
    `v${input.contractVersion || 1}`
  );
  const draftId = `bill_ms_${sanitizeIdPart(input.contractId)}_${sanitizeIdPart(input.milestoneId)}`;
  const safeAmount = typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount > 0 ? input.amount : 0;
  return {
    draftId,
    handoffKey,
    payload: {
      id: draftId,
      branchId: input.branchId,
      title: `Contract Payment Review: ${input.contractTitle} — ${input.milestoneTitle}`.slice(0, 180),
      vendorId: input.vendorId || null,
      vendorName: input.vendorName,
      status: 'Draft',
      requiresApproval: true,
      postedToLedger: false,
      sourceModule: 'contract',
      sourceContractId: input.contractId,
      sourceContractVersion: input.contractVersion || 1,
      sourceMilestoneId: input.milestoneId,
      handoffKey,
      items: [
        {
          name: `${input.contractTitle} (${input.milestoneTitle})`,
          quantity: 1,
          unit: 'milestone',
          estimatedAmount: Math.round(safeAmount * 100) / 100,
        },
      ],
      estimatedTotal: Math.round(safeAmount * 100) / 100,
      createdBy: input.actorUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export interface MaintenanceExpenseDraftInput {
  ticketId: string;
  title: string;
  assetId?: string | null;
  assetName?: string | null;
  branchId: string;
  estimatedAmount: number;
  actorUid: string;
  nowIso?: string;
}

export function buildExpenseDraftFromMaintenance(input: MaintenanceExpenseDraftInput) {
  const nowIso = input.nowIso || new Date().toISOString();
  const handoffKey = buildCanonicalHandoffKey('maint', input.ticketId, 'expense_draft', 'v1');
  const draftId = `exp_maint_${sanitizeIdPart(input.ticketId)}`;
  const safeAmount = Number.isFinite(Number(input.estimatedAmount)) && Number(input.estimatedAmount) > 0
    ? Math.round(Number(input.estimatedAmount) * 100) / 100
    : 0;
  return {
    draftId,
    handoffKey,
    payload: {
      id: draftId,
      branchId: input.branchId,
      title: `Repair Expense Draft: ${input.title}`.slice(0, 180),
      status: 'Draft',
      requiresApproval: true,
      postedToLedger: false,
      sourceModule: 'maint',
      sourceTicketId: input.ticketId,
      assetId: input.assetId || null,
      assetName: input.assetName || null,
      handoffKey,
      items: [
        {
          name: input.assetName ? `${input.title} (${input.assetName})` : input.title,
          quantity: 1,
          unit: 'job',
          estimatedAmount: safeAmount,
        },
      ],
      estimatedTotal: safeAmount,
      createdBy: input.actorUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}
