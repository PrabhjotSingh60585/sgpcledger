'use client';

import * as React from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FirebaseContext } from '@/firebase/provider';
import {
  HR_RECORD_COLLECTIONS,
  type HrRecordKind,
} from '@/lib/hr/hr-record-integrity';
import type { EmployeeServiceBookEntry, HrTask, NonTeachingDuty } from '@/lib/types';

/**
 * Persistent HR records for the existing HR Hub.
 *
 * Duties, tasks and service-book entries used to live in React state only, so
 * they disappeared on reload. This hook reads them from the branch-scoped
 * `hr_duties`, `hr_tasks` and `employee_service_events` collections and writes
 * validated payloads built by the HR record integrity engine.
 */

export interface HrRecordsState {
  duties: NonTeachingDuty[];
  tasks: HrTask[];
  serviceEntries: EmployeeServiceBookEntry[];
  loading: boolean;
  error: string | null;
  storageAvailable: boolean;
  /** A new document id for the given record kind, or null when storage is offline. */
  newRecordId: (kind: HrRecordKind) => string | null;
  saveRecord: (kind: HrRecordKind, payload: Record<string, any>) => Promise<void>;
  updateRecord: (kind: HrRecordKind, id: string, patch: Record<string, any>) => Promise<void>;
}

function sortNewestFirst<T extends { createdAt?: string }>(rows: T[]): T[] {
  return [...rows].sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
}

export function useHrRecords(branchIds: string[]): HrRecordsState {
  const firebase = React.useContext(FirebaseContext);
  const db = firebase?.firestore ?? null;
  const scopeKey = React.useMemo(
    () => Array.from(new Set((branchIds || []).map((id) => String(id || '').trim()).filter(Boolean)))
      .sort()
      .join('|'),
    [branchIds],
  );

  const [state, setState] = React.useState<{
    duties: NonTeachingDuty[];
    tasks: HrTask[];
    serviceEntries: EmployeeServiceBookEntry[];
    loading: boolean;
    error: string | null;
  }>({ duties: [], tasks: [], serviceEntries: [], loading: true, error: null });

  React.useEffect(() => {
    if (!db || !scopeKey) {
      setState({ duties: [], tasks: [], serviceEntries: [], loading: false, error: null });
      return;
    }

    const ids = scopeKey.split('|');
    if (ids.length > 10) {
      // Firestore limits an `in`/equality scope of this shape. Do not silently
      // drop branches: show an honest limit message instead.
      setState({
        duties: [],
        tasks: [],
        serviceEntries: [],
        loading: false,
        error: `The consolidated view covers ${ids.length} branches, above the supported limit of 10. Select one branch to load saved duty, task and service records.`,
      });
      return;
    }
    const buckets: Record<HrRecordKind, Record<string, any[]>> = {
      duty: {},
      task: {},
      serviceEntry: {},
    };
    let cancelled = false;
    let pending = ids.length * 3;
    const errors: string[] = [];

    const publish = () => {
      if (cancelled) return;
      const flatten = (kind: HrRecordKind) => Object.values(buckets[kind]).flat() as any[];
      setState({
        duties: sortNewestFirst(flatten('duty')) as NonTeachingDuty[],
        tasks: sortNewestFirst(flatten('task')) as HrTask[],
        serviceEntries: sortNewestFirst(flatten('serviceEntry')) as EmployeeServiceBookEntry[],
        loading: pending > 0,
        error: errors.length ? errors.join(' ') : null,
      });
    };

    const unsubscribers = (['duty', 'task', 'serviceEntry'] as HrRecordKind[]).map((kind) => {
      const collectionName = HR_RECORD_COLLECTIONS[kind];
      const unsubs = ids.map((branchId) => onSnapshot(
        query(collection(db, collectionName), where('branchId', '==', branchId)),
        (snapshot) => {
          buckets[kind][branchId] = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
          if (pending > 0) pending -= 1;
          publish();
        },
        (error) => {
          errors.push(`Could not load ${collectionName} records: ${error?.message || 'permission denied'}.`);
          if (pending > 0) pending -= 1;
          publish();
        },
      ));
      return unsubs;
    });

    return () => {
      cancelled = true;
      unsubscribers.flat().forEach((unsubscribe) => unsubscribe());
    };
  }, [db, scopeKey]);

  const newRecordId = React.useCallback((kind: HrRecordKind) => {
    if (!db) return null;
    return doc(collection(db, HR_RECORD_COLLECTIONS[kind])).id;
  }, [db]);

  const saveRecord = React.useCallback(async (kind: HrRecordKind, payload: Record<string, any>) => {
    if (!db) throw new Error('HR storage is not available. Check the connection and try again.');
    const id = String(payload?.id || '').trim();
    if (!id) throw new Error('The record has no identity. Nothing was saved.');
    const { id: _ignored, ...body } = payload;
    await setDoc(doc(db, HR_RECORD_COLLECTIONS[kind], id), { ...body, id });
  }, [db]);

  const updateRecord = React.useCallback(async (kind: HrRecordKind, id: string, patch: Record<string, any>) => {
    if (!db) throw new Error('HR storage is not available. Check the connection and try again.');
    const cleanId = String(id || '').trim();
    if (!cleanId) throw new Error('The record has no identity. Nothing was updated.');
    await updateDoc(doc(db, HR_RECORD_COLLECTIONS[kind], cleanId), patch);
  }, [db]);

  return {
    duties: state.duties,
    tasks: state.tasks,
    serviceEntries: state.serviceEntries,
    loading: state.loading,
    error: state.error,
    storageAvailable: Boolean(db),
    newRecordId,
    saveRecord,
    updateRecord,
  };
}
