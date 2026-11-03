export type VendorBillApprovalRecord = {
  toStatus?: string;
  actorRole?: string;
};

/** Normalize the real approval workflow actors into accounting approval roles. */
export function getCompletedVendorBillApprovals(history: VendorBillApprovalRecord[]): string[] {
  const roles = new Set<string>();
  for (const item of history || []) {
    const status = String(item?.toStatus || '').toLowerCase();
    // A return to Draft or rejection invalidates prior approvals; a fresh
    // submission must complete the full chain again.
    if (status === 'rejected' || status === 'draft' || status === 'returned for correction') {
      roles.clear();
      continue;
    }
    const role = String(item?.actorRole || '').toLowerCase();
    if (role === 'principal') roles.add('principal');
    if (['admin', 'auditor', 'accountant'].includes(role)) roles.add('admin');
    if (['secretary_education', 'executive', 'assistant_director'].includes(role)) roles.add('secretary_education');
  }
  return [...roles];
}

export function getMissingVendorBillApprovals(amount: number, completed: string[]): string[] {
  const required = amount >= 5000
    ? ['principal', 'admin', 'secretary_education']
    : ['principal', 'admin'];
  return required.filter(role => !completed.includes(role));
}
