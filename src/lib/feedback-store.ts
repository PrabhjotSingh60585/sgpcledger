'use client';

import { firestore } from '@/firebase/firebase';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  where,
} from 'firebase/firestore';
import type { StaffFeedback, StaffNotice } from './types';

const LOCAL_FEEDBACK_KEY = 'sgpc_staff_feedback_cache';
const LOCAL_NOTICES_KEY = 'sgpc_staff_notices_cache';

export async function getStaffFeedbacks(): Promise<StaffFeedback[]> {
  try {
    if (firestore) {
      const q = query(collection(firestore, 'staff_feedbacks'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const items = snap.docs.map(d => ({ ...d.data(), id: d.id } as StaffFeedback));
      if (typeof window !== 'undefined') {
        localStorage.setItem(LOCAL_FEEDBACK_KEY, JSON.stringify(items));
      }
      return items;
    }
  } catch (err) {
    console.warn('[Feedback] Firestore fetch error, falling back to local cache:', err);
  }

  if (typeof window !== 'undefined') {
    const raw = localStorage.getItem(LOCAL_FEEDBACK_KEY);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (_) {}
    }
  }
  return [];
}

export async function saveStaffFeedback(feedback: StaffFeedback): Promise<void> {
  const item: StaffFeedback = {
    ...feedback,
    updatedAt: new Date().toISOString(),
  };

  try {
    if (firestore) {
      await setDoc(doc(firestore, 'staff_feedbacks', item.id), item, { merge: true });
    }
  } catch (err) {
    console.warn('[Feedback] Firestore save error:', err);
  }

  if (typeof window !== 'undefined') {
    const current = await getStaffFeedbacks();
    const idx = current.findIndex(f => f.id === item.id);
    const updated = idx >= 0 ? current.map(f => (f.id === item.id ? item : f)) : [item, ...current];
    localStorage.setItem(LOCAL_FEEDBACK_KEY, JSON.stringify(updated));
  }
}

export async function deleteStaffFeedback(id: string): Promise<void> {
  try {
    if (firestore) {
      await deleteDoc(doc(firestore, 'staff_feedbacks', id));
    }
  } catch (err) {
    console.warn('[Feedback] Firestore delete error:', err);
  }

  if (typeof window !== 'undefined') {
    const current = await getStaffFeedbacks();
    const filtered = current.filter(f => f.id !== id);
    localStorage.setItem(LOCAL_FEEDBACK_KEY, JSON.stringify(filtered));
  }
}

export async function getStaffNotices(): Promise<StaffNotice[]> {
  try {
    if (firestore) {
      const q = query(collection(firestore, 'staff_notices'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const items = snap.docs.map(d => ({ ...d.data(), id: d.id } as StaffNotice));
      if (typeof window !== 'undefined') {
        localStorage.setItem(LOCAL_NOTICES_KEY, JSON.stringify(items));
      }
      return items;
    }
  } catch (err) {
    console.warn('[Notices] Firestore fetch error, falling back to local cache:', err);
  }

  if (typeof window !== 'undefined') {
    const raw = localStorage.getItem(LOCAL_NOTICES_KEY);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (_) {}
    }
  }
  return [];
}

export async function saveStaffNotice(notice: StaffNotice): Promise<void> {
  try {
    if (firestore) {
      await setDoc(doc(firestore, 'staff_notices', notice.id), notice, { merge: true });
    }
  } catch (err) {
    console.warn('[Notices] Firestore save error:', err);
  }

  if (typeof window !== 'undefined') {
    const current = await getStaffNotices();
    const idx = current.findIndex(n => n.id === notice.id);
    const updated = idx >= 0 ? current.map(n => (n.id === notice.id ? notice : n)) : [notice, ...current];
    localStorage.setItem(LOCAL_NOTICES_KEY, JSON.stringify(updated));
  }
}

export async function markStaffNoticeRead(id: string): Promise<void> {
  try {
    if (firestore) {
      await setDoc(doc(firestore, 'staff_notices', id), { isRead: true, acknowledgedAt: new Date().toISOString() }, { merge: true });
    }
  } catch (err) {}

  if (typeof window !== 'undefined') {
    const current = await getStaffNotices();
    const updated = current.map(n => n.id === id ? { ...n, isRead: true, acknowledgedAt: new Date().toISOString() } : n);
    localStorage.setItem(LOCAL_NOTICES_KEY, JSON.stringify(updated));
  }
}
