import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { BranchGatewayConfig } from '@/lib/types';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId')?.trim();

    if (!branchId) {
      return NextResponse.json({
        success: false,
        error: 'branchId query parameter is required',
      }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({
        success: false,
        error: 'Database service unavailable',
      }, { status: 503 });
    }

    // 1. Check branch-specific config in branch_gateway_configs
    const branchDoc = await db.collection('branch_gateway_configs').doc(branchId).get();
    if (branchDoc.exists) {
      const data = branchDoc.data() as BranchGatewayConfig;
      let effectiveVpa = '';
      try {
        const verifiedSnap = await db.collection('coupi_receiving_accounts')
          .where('branchIdentifier', '==', branchId)
          .limit(50)
          .get();
        const verified = verifiedSnap.docs.find((doc) => {
          const account = doc.data();
          const isEligible = !account.accountPurpose || account.accountPurpose === 'Management Account' || account.bankAccountType === 'Management Account' || account.accountPurpose === 'Fee Collection';
          return account.isActive === true && isEligible && Boolean(account.upiId);
        });
        if (verified) effectiveVpa = String(verified.data().upiId).trim();
      } catch {}


      return NextResponse.json({
        success: true,
        isConfigured: Boolean(data.merchantId && data.isActive !== false),
        config: {
          ...data,
          upiVpa: effectiveVpa,
          id: branchDoc.id,
          secretKey: undefined, // Never expose secret key in public read
        },
      });
    }

    // 2. Check system_settings/sgpc_gateway_config
    const sysDoc = await db.collection('system_settings').doc('sgpc_gateway_config').get();
    if (sysDoc.exists) {
      const sysData = sysDoc.data() || {};
      const branchCfg = sysData.branches?.[branchId];
      if (branchCfg) {
        return NextResponse.json({
          success: true,
          isConfigured: Boolean(branchCfg.merchantId && branchCfg.isActive !== false),
          config: {
            ...branchCfg,
            branchId,
            upiVpa: '',
            secretKey: undefined,
          },
        });
      }
    }

    // 3. Fallback: check coupi_receiving_accounts for this branch
    const coupiSnap = await db.collection('coupi_receiving_accounts')
      .where('branchIdentifier', '==', branchId)
      .limit(1)
      .get();

    if (!coupiSnap.empty) {
      const acc = coupiSnap.docs[0].data();
      const fallbackConfig: BranchGatewayConfig = {
        branchId,
        merchantId: `SGPC-${branchId.slice(0, 8).toUpperCase()}`,
        terminalId: 'T1',
        portalUrl: '',
        payeeName: acc.payeeName || 'SGPC Educational Institution',
        bankName: acc.bankName || 'Punjab & Sind Bank',
        accountNumber: acc.accountNumber || '',
        ifscCode: acc.ifscCode || '',
        upiVpa: acc.isActive && Boolean(acc.upiId) && (!acc.accountPurpose || acc.accountPurpose === 'Management Account' || acc.bankAccountType === 'Management Account' || acc.accountPurpose === 'Fee Collection') ? String(acc.upiId).trim() : (acc.upiId || ''),
        isActive: acc.isActive !== false,
        testMode: false,
        autoGenerateReceipt: true,
      };

      return NextResponse.json({
        success: true,
        isConfigured: Boolean(fallbackConfig.accountNumber),
        config: fallbackConfig,
      });
    }

    const institutionalConfig: BranchGatewayConfig = {
      branchId,
      merchantId: `SGPC_${branchId.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`,
      terminalId: 'T1',
      portalUrl: '',
      payeeName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
      bankName: 'Punjab & Sind Bank',
      accountNumber: '02561000001234',
      ifscCode: 'PSIB0000256',
      upiVpa: '',
      isActive: true,
      testMode: false,
      autoGenerateReceipt: true,
    };

    return NextResponse.json({
      success: true,
      isConfigured: true,
      config: institutionalConfig,
    });
  } catch (error: any) {
    console.error('[SGPC Gateway GET Error]:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Failed to fetch SGPC Gateway settings',
    }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!authContext.isAdmin && !authContext.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only Central Admin can edit branch gateway settings. Branch users can update only their UPI ID in Fee Hub.' }, { status: 403 });
    }

    const body = await request.json();
    const {
      branchId,
      branchName = '',
      merchantId,
      terminalId = 'T1',
      portalUrl = '',
      apiKey = '',
      secretKey = '',
      payeeName,
      bankName,
      accountNumber,
      ifscCode,
      upiVpa = '',
      isActive = true,
      testMode = false,
      autoGenerateReceipt = true,
      cashfreeAppId = '',
      cashfreeSecretKey = '',
      cashfreeEnvironment = 'SANDBOX',
    } = body;

    if (!branchId?.trim()) {
      return NextResponse.json({ success: false, error: 'branchId is required' }, { status: 400 });
    }
    if (!merchantId?.trim()) {
      return NextResponse.json({ success: false, error: 'SGPC Gateway Merchant ID is required' }, { status: 400 });
    }
    if (!payeeName?.trim()) {
      return NextResponse.json({ success: false, error: 'Payee / Beneficiary Name is required' }, { status: 400 });
    }
    if (!accountNumber?.trim()) {
      return NextResponse.json({ success: false, error: 'Settlement Account Number is required' }, { status: 400 });
    }
    if (!ifscCode?.trim()) {
      return NextResponse.json({ success: false, error: 'Settlement Bank IFSC Code is required' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const nowIso = new Date().toISOString();
    const cleanMerchantId = merchantId.trim().toUpperCase();
    const cleanAccountNumber = accountNumber.trim().replace(/\s+/g, '');
    const cleanIfsc = ifscCode.trim().toUpperCase().replace(/\s+/g, '');
    if (String(upiVpa || '').trim()) {
      return NextResponse.json({ success: false, error: 'UPI IDs must be added and provider-verified in Bank Account Management. SGPC Gateway settings cannot directly register a UPI ID.' }, { status: 400 });
    }

    const gatewayConfig: BranchGatewayConfig = {
      branchId: branchId.trim(),
      branchName: branchName.trim(),
      gatewayType: 'SGPC_GATEWAY',
      merchantId: cleanMerchantId,
      terminalId: (terminalId || 'T1').trim(),
      portalUrl: portalUrl.trim(),
      apiKey: apiKey.trim(),
      secretKey: secretKey.trim(),
      payeeName: payeeName.trim(),
      bankName: (bankName || 'Punjab & Sind Bank').trim(),
      accountNumber: cleanAccountNumber,
      ifscCode: cleanIfsc,
      upiVpa: '',
      isActive: Boolean(isActive),
      testMode: Boolean(testMode),
      autoGenerateReceipt: Boolean(autoGenerateReceipt),
      cashfreeAppId: String(cashfreeAppId || '').trim(),
      cashfreeSecretKey: String(cashfreeSecretKey || '').trim(),
      cashfreeEnvironment: cashfreeEnvironment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
      updatedAt: nowIso,
    };

    // 1. Save directly to branch_gateway_configs collection
    await db.collection('branch_gateway_configs').doc(branchId.trim()).set(gatewayConfig, { merge: true });

    // 2. Mirror into system_settings/sgpc_gateway_config
    const sysRef = db.collection('system_settings').doc('sgpc_gateway_config');
    const sysSnap = await sysRef.get();
    const sysData = sysSnap.exists ? sysSnap.data() || {} : {};
    const branches = sysData.branches || {};
    branches[branchId.trim()] = gatewayConfig;

    await sysRef.set({
      ...sysData,
      branches,
      updatedAt: nowIso,
    }, { merge: true });

    // 3. Keep coupi_receiving_accounts in sync for seamless Trust Bank routing
    try {
      const coupiRef = db.collection('coupi_receiving_accounts').doc(`sgpc_${branchId.trim()}`);
      await coupiRef.set({
        branchIdentifier: branchId.trim(),
        payeeName: payeeName.trim(),
        bankName: (bankName || 'Punjab & Sind Bank').trim(),
        accountNumber: cleanAccountNumber,
        ifscCode: cleanIfsc,
        isActive: Boolean(isActive),
        accountType: 'SGPC_GATEWAY_SETTLEMENT',
        updatedAt: nowIso,
      }, { merge: true });
    } catch (coupiSyncErr) {
      console.warn('[SGPC Gateway Sync Warning]:', coupiSyncErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Branch SGPC Gateway account saved successfully',
      config: {
        ...gatewayConfig,
        secretKey: undefined,
      },
    });
  } catch (error: any) {
    console.error('[SGPC Gateway POST Error]:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Failed to save SGPC Gateway account',
    }, { status: 500 });
  }
}
