import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import { removeLinkedAccountingEntries } from './accounts-store';
import type { Expense } from './types';

export async function applyDirectExpenseAction(
  db: Firestore,
  action: 'lock' | 'delete',
  targets: Expense[],
) {
  const refs = targets.map(expense =>
    doc(db, 'users', expense.branchId || expense.userId, 'expenses', expense.id)
  );
  let changed = 0;
  for (let i = 0; i < refs.length; i += 100) {
    const chunk = refs.slice(i, i + 100);
    const ids = await runTransaction(db, async transaction => {
      const snapshots = await Promise.all(chunk.map(ref => transaction.get(ref)));
      const affected: string[] = [];
      for (const snapshot of snapshots) {
        const expense = snapshot.data();
        if (!expense || expense.poId || expense.isLocked) continue;
        if (action === 'delete') transaction.delete(snapshot.ref);
        else transaction.update(snapshot.ref, { isLocked: true });
        affected.push(snapshot.id);
      }
      return affected;
    });
    changed += ids.length;
    if (action === 'delete') ids.forEach(id => removeLinkedAccountingEntries(id));
  }
  return changed;
}
