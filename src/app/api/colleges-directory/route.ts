import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export async function GET() {
  try {
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: true, colleges: [] });
    const snapshot = await db.collection('branches').limit(2000).get();
    const colleges = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((branch: any) => {
        const type = String(branch.institutionType || branch.branchType || branch.type || '').trim().toLowerCase();
        const name = String(branch.branchName || branch.name || '').toLowerCase();
        return type === 'college' || type === 'university' || type === 'higher education' || (type === 'school/college' && /college|university/.test(name));
      })
      .map((branch: any) => ({
        id: String(branch.id || branch.branchId || branch.uid || ''),
        branchName: String(branch.branchName || branch.name || 'SGPC College'),
        city: branch.city || '',
        district: branch.district || '',
        address: branch.address || branch.location || '',
        contactPhone: branch.contactPhone || branch.phone || branch.principalPhone || '',
        contactEmail: branch.contactEmail || branch.email || branch.principalEmail || '',
        principalName: branch.principalName || '',
        headOfBranch: branch.headOfBranch || '',
        imageUrl: branch.imageUrl || branch.photoUrl || branch.collegeImage || branch.logoUrl || '',
        website: branch.website || branch.websiteUrl || '',
      }))
      .filter((college: any) => college.id && college.branchName);
    return NextResponse.json({ success: true, colleges });
  } catch (error) {
    console.error('[colleges-directory] GET error:', error);
    return NextResponse.json({ success: false, colleges: [] }, { status: 500 });
  }
}
