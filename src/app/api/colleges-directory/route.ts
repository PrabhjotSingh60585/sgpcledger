import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { SGPC_COLLEGES } from '@/lib/sgpc-colleges-directory';

function normalizeCollege(id: string, branch: Record<string, unknown>) {
  const name = String(branch.branchName || branch.name || '').trim();
  const type = String(branch.institutionType || branch.branchType || branch.type || '').trim().toLowerCase();
  if (!name || !(/college|university|higher education/.test(type) || /college|university|institute of (management|research)/i.test(name))) return null;
  return {
    id: String(branch.id || branch.branchId || branch.uid || id),
    branchName: name,
    city: branch.city || '',
    district: branch.district || '',
    address: branch.address || branch.location || '',
    contactPhone: branch.contactPhone || branch.phone || branch.mobile || branch.principalPhone || '',
    contactEmail: branch.contactEmail || branch.email || branch.principalEmail || '',
    principalName: branch.principalName || branch.principal || '',
    headOfBranch: branch.headOfBranch || '',
    imageUrl: branch.imageUrl || branch.photoUrl || branch.collegeImage || branch.logoUrl || '',
    website: branch.website || branch.websiteUrl || '',
    universityAffiliation: branch.universityAffiliation || '',
    mainHead: branch.mainHead || '',
    region: branch.region || '',
  };
}

export async function GET() {
  try {
    const colleges = new Map<string, Record<string, unknown>>();
    // The checked-in directory is the safe baseline; Firestore enriches or adds records.
    for (const college of SGPC_COLLEGES) {
      colleges.set(college.branchId, normalizeCollege(college.branchId, college)!);
    }
    const db = getAdminDb();
    if (db) {
      const [branches, users] = await Promise.all([
        db.collection('branches').limit(2000).get(),
        db.collection('users').limit(2000).get(),
      ]);
      for (const snapshot of [branches, users]) {
        for (const doc of snapshot.docs) {
          const record = { id: doc.id, ...doc.data() } as Record<string, unknown>;
          const college = normalizeCollege(doc.id, record);
          if (!college) continue;
          const existing = colleges.get(college.id) || {};
          colleges.set(college.id, Object.fromEntries(Object.entries({ ...existing, ...college }).map(([key, value]) => [key, value || existing[key] || ''])));
        }
      }
    }
    return NextResponse.json({ success: true, colleges: [...colleges.values()] });
  } catch (error) {
    console.error('[colleges-directory] GET error:', error);
    // The committed directory stays available during Firestore outages.
    return NextResponse.json({ success: true, colleges: SGPC_COLLEGES.map(college => normalizeCollege(college.branchId, college)) });
  }
}
