/**
 * Server-only cash custody register reader.
 *
 * Index or transient Firestore failures must never be mistaken for an empty
 * register: cash handovers must remain auditable and never cross branch scope.
 */
import { FieldPath } from 'firebase-admin/firestore';

const COLLECTION = 'cash_in_hand_handovers';
const FALLBACK_PAGE_SIZE = 400;
const MAX_FALLBACK_SCANNED = 30000;

const codeOf = (error: unknown): string => String((error as any)?.code ?? '').toLowerCase();
const messageOf = (error: unknown): string => String((error as any)?.message || '').toLowerCase();

export function isFirestoreIndexError(error: unknown): boolean {
  const code = codeOf(error);
  const message = messageOf(error);
  return (code === '9' || code === 'failed-precondition' || code === 'failed_precondition') &&
    /index/.test(message);
}

export function isTransientCustodyReadError(error: unknown): boolean {
  const code = codeOf(error);
  return code === '4' || code === '10' || code === '14' ||
    code === 'deadline-exceeded' || code === 'deadline_exceeded' ||
    code === 'aborted' || code === 'unavailable';
}

async function readWithRetry<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!isTransientCustodyReadError(error)) throw error;
    // One immediate retry for temporary Firestore transport/availability
    // failures. Never retry permission, auth, or resource-exhaustion errors.
    return read();
  }
}

export async function readBranchCashCustody(
  db: FirebaseFirestore.Firestore,
  branchId: string
): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> {
  if (!branchId) throw new Error('Cash custody branch identifier is required.');
  const collection = db.collection(COLLECTION);

  try {
    // Firestore normally supplies a single-field branchId index.
    // Do not cap the result at 500: older active custody records matter.
    const result = await readWithRetry(() => collection.where('branchId', '==', branchId).get());
    return result.docs;
  } catch (error) {
    if (!isFirestoreIndexError(error)) throw error;

    // Recovery only for a verified missing-index error. This temporary
    // alternative uses the built-in document-ID index, then strictly filters
    // by branch on the server. It never skips authentication/2FA and never
    // returns an incomplete register as if it were verified.
    console.warn('[cash-in-hand GET] branch index missing; scanning custody registry in pages', {
      branchId, firestoreCode: codeOf(error),
    });
    const results: FirebaseFirestore.QueryDocumentSnapshot[] = [];
    let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
    let scanned = 0;

    while (true) {
      let query: FirebaseFirestore.Query = collection
        .orderBy(FieldPath.documentId())
        .limit(FALLBACK_PAGE_SIZE);
      if (last) query = query.startAfter(last);
      const page = await readWithRetry(() => query.get());
      if (page.empty) break;
      scanned += page.size;
      if (scanned > MAX_FALLBACK_SCANNED) {
        throw new Error('CUSTODY_INDEX_REQUIRED: Unindexed cash custody scan exceeds safe limit.');
      }
      for (const doc of page.docs) {
        if (doc.data()?.branchId === branchId) results.push(doc);
      }
      last = page.docs[page.docs.length - 1];
      if (page.size < FALLBACK_PAGE_SIZE) break;
    }
    return results;
  }
}
