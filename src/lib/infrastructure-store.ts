import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { firestore } from '@/firebase';

export const INFRASTRUCTURE_CATEGORIES = [
  'Land & Property', 'Buildings', 'Classrooms', 'Laboratories', 'Library', 'Sports Facilities',
  'Hostels & Dining', 'Sanitation', 'Electricity & Water', 'Utilities & Energy', 'IT Infrastructure',
  'Safety & Security', 'Compliance', 'Compliance Rules', 'Maintenance', 'Work Orders & AMC',
  'Construction', 'BOQ & Tenders', 'Measurement Book', 'Development Plan', 'Capital Planning',
  'Benchmarking & Survey', 'Inspections', 'Documents',
] as const;

export type InfrastructureCategory = typeof INFRASTRUCTURE_CATEGORIES[number];
export type InfrastructureRecord = {
  id: string;
  branchId: string;
  category: InfrastructureCategory;
  workstreamId?: string;
  title: string;
  location?: string;
  condition?: 'Good' | 'Satisfactory' | 'Needs maintenance' | 'Unsafe' | 'Not applicable';
  status?: string;
  capacity?: number | null;
  dueDate?: string;
  notes?: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdBy?: string;
};

const recordsCollection = () => collection(firestore, 'infrastructure_records');

export async function listInfrastructureRecords(branchId?: string | null, allBranches = false) {
  const base = recordsCollection();
  const snapshot = branchId && !allBranches
    ? await getDocs(query(base, where('branchId', '==', branchId)))
    : await getDocs(base);
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as InfrastructureRecord));
}

export async function createInfrastructureRecord(input: Omit<InfrastructureRecord, 'id' | 'createdAt' | 'updatedAt'>) {
  if (!firestore) throw new Error('Infrastructure storage is unavailable. Check the connection and try again.');
  const title = input.title.trim();
  const branchId = input.branchId.trim();
  if (!branchId || !title) throw new Error('Select an institution and enter a record name.');
  if (!INFRASTRUCTURE_CATEGORIES.includes(input.category)) throw new Error('Choose a valid infrastructure category.');
  if (title.length > 160 || (input.notes || '').length > 4000 || (input.location || '').length > 240) {
    throw new Error('One or more fields exceed the allowed length.');
  }
  const { id } = await addDoc(recordsCollection(), {
    ...input,
    branchId,
    title,
    location: (input.location || '').trim(),
    notes: (input.notes || '').trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}

export async function updateInfrastructureRecord(recordId: string, patch: Partial<InfrastructureRecord>) {
  if (!firestore) throw new Error('Infrastructure storage is unavailable. Check the connection and try again.');
  const safePatch: Record<string, unknown> = { ...patch, updatedAt: serverTimestamp() };
  delete safePatch.id;
  delete safePatch.branchId;
  delete safePatch.createdAt;
  delete safePatch.createdBy;
  await updateDoc(doc(firestore, 'infrastructure_records', recordId), safePatch as any);
}

export async function deleteInfrastructureRecord(recordId: string) {
  if (!firestore) throw new Error('Infrastructure storage is unavailable. Check the connection and try again.');
  await deleteDoc(doc(firestore, 'infrastructure_records', recordId));
}
