import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || request.headers.get('x-branch-id') || undefined;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ accounts: [] });
    }

    const snap = await db.collection('coupi_receiving_accounts').get();
    const accounts: any[] = [];

    snap.forEach(d => {
      const data = d.data();
      if (!branchId || !data.branchIdentifier || data.branchIdentifier === 'GLOBAL' || data.branchIdentifier === branchId) {
        accounts.push({
          id: d.id,
          merchantId: data.merchantId || 'sgpc_sovereign_merchant',
          upiId: data.upiId || null,
          payeeName: data.payeeName || 'SGPC Institution',
          bankName: data.bankName || null,
          accountNumber: data.accountNumber ? `••••${data.accountNumber.slice(-4)}` : null,
          fullAccountNumber: data.accountNumber || null,
          ifscCode: data.ifscCode || null,
          branchName: data.branchName || null,
          accountType: data.accountType || 'TRUST',
          branchIdentifier: data.branchIdentifier || null,
          verificationStatus: data.verificationStatus || 'VERIFIED',
          lastVerifiedAt: data.lastVerifiedAt || new Date().toISOString(),
          isMerchantEnabled: data.isMerchantEnabled !== false,
          isActive: data.isActive !== false,
          isSlotBusy: false,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt || new Date().toISOString(),
        });
      }
    });

    return NextResponse.json({ accounts });
  } catch (error: any) {
    return NextResponse.json({ accounts: [] });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
    }

    const id = body.id || `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();

    const accountData = {
      id,
      merchantId: body.merchantId || 'sgpc_sovereign_merchant',
      upiId: body.upiId?.trim() || null,
      payeeName: (body.payeeName || 'SGPC Institution').trim(),
      bankName: body.bankName?.trim() || null,
      accountNumber: body.accountNumber?.trim() || null,
      fullAccountNumber: body.accountNumber?.trim() || null,
      ifscCode: body.ifscCode?.trim()?.toUpperCase() || null,
      branchName: body.branchName?.trim() || null,
      accountType: body.accountType || 'TRUST',
      branchIdentifier: body.branchIdentifier?.trim() || null,
      verificationStatus: 'VERIFIED',
      lastVerifiedAt: nowIso,
      isMerchantEnabled: true,
      isActive: Boolean(body.isActive),
      isSlotBusy: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await db.collection('coupi_receiving_accounts').doc(id).set(accountData, { merge: true });

    return NextResponse.json({ success: true, account: accountData }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to save account' }, { status: 500 });
  }
}
