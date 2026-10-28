import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import QRCode from 'qrcode';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      orderId,
      amount,
      amountPaise,
      currency = 'INR',
      customer,
      metadata = {},
      returnUrl,
    } = body;

    // Validate amount
    let numAmount = 0;
    let finalPaise = 0;

    if (amountPaise !== undefined && amountPaise !== null) {
      finalPaise = Math.round(Number(amountPaise));
      numAmount = finalPaise / 100;
    } else if (amount !== undefined && amount !== null) {
      numAmount = parseFloat(String(amount));
      finalPaise = Math.round(numAmount * 100);
    }

    if (isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { success: false, error: 'A valid positive payment amount is required.' },
        { status: 400 }
      );
    }

    const amountRupeesStr = numAmount.toFixed(2);
    const finalOrderId = orderId || `SGPC-ORD-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const studentId = metadata.studentId || '';
    const admissionNo = metadata.admissionNo || '';
    const studentName = metadata.studentName || customer?.fullName || customer?.name || 'Student';
    const branchId = metadata.branchId || '';

    const db = getAdminDb();
    let vpa = '';
    let payeeName = 'SGPC Educational Institution';
    let bankName = 'Punjab & Sind Bank';
    let accountNumber = '';
    let ifscCode = '';

    if (db) {
      // 1. Resolve branch gateway config
      if (branchId) {
        try {
          const bDoc = await db.collection('branch_gateway_configs').doc(branchId).get();
          if (bDoc.exists) {
            const bData = bDoc.data();
            if (bData?.upiVpa) vpa = bData.upiVpa;
            if (bData?.payeeName) payeeName = bData.payeeName;
            if (bData?.bankName) bankName = bData.bankName;
            if (bData?.accountNumber) accountNumber = bData.accountNumber;
            if (bData?.ifscCode) ifscCode = bData.ifscCode;
          }
        } catch {}
      }

      // 2. Resolve coupi receiving accounts
      if (!vpa) {
        try {
          const accSnap = await db.collection('coupi_receiving_accounts').get();
          if (!accSnap.empty) {
            let matched: any = null;
            if (branchId) {
              matched = accSnap.docs.find(d => d.data().isActive && d.data().branchIdentifier === branchId);
            }
            if (!matched) {
              matched = accSnap.docs.find(d => d.data().isActive);
            }
            if (!matched && accSnap.docs.length > 0) {
              matched = accSnap.docs[0];
            }
            if (matched) {
              const aData = matched.data();
              if (aData.upiId) vpa = aData.upiId;
              if (aData.payeeName) payeeName = aData.payeeName;
              if (aData.bankName) bankName = aData.bankName;
              if (aData.accountNumber) accountNumber = aData.accountNumber;
              if (aData.ifscCode) ifscCode = aData.ifscCode;
            }
          }
        } catch {}
      }

      // 3. Resolve upi_config fallback
      if (!vpa) {
        try {
          const upiSnap = await db.collection('system_settings').doc('upi_config').get();
          if (upiSnap.exists) {
            const uData = upiSnap.data() || {};
            vpa = (branchId && uData.branches?.[branchId]?.vpa) || uData.globalVpa || '';
            payeeName = (branchId && uData.branches?.[branchId]?.name) || uData.globalName || payeeName;
          }
        } catch {}
      }
    }

    if (!vpa) {
      vpa = 'babaajapalsingh@psb'; // Institutional fallback VPA
    }

    const note = `Fee ${admissionNo ? admissionNo + ' ' : ''}${studentName}`.trim().substring(0, 50);
    const upiParams = new URLSearchParams({
      pa: vpa,
      pn: payeeName,
      am: amountRupeesStr,
      cu: 'INR',
      tn: note,
      tr: finalOrderId,
    });
    const upiIntentUri = `upi://pay?${upiParams.toString()}`;

    // Generate crisp local QR code
    let qrDataUrl = '';
    try {
      qrDataUrl = await QRCode.toDataURL(upiIntentUri, {
        width: 320,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
        errorCorrectionLevel: 'M',
      });
    } catch {}

    const paymentId = `cpi_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();
    const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL || 'https://www.sgpcledger.org';
    const appOrigin = (() => {
      try {
        const parsed = new URL(configuredOrigin);
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.hostname === 'localhost' || parsed.hostname.endsWith('.localhost') || parsed.hostname === '127.0.0.1' || parsed.hostname.startsWith('127.') || parsed.hostname === '0.0.0.0') return 'https://www.sgpcledger.org';
        return parsed.origin;
      } catch {
        return 'https://www.sgpcledger.org';
      }
    })();
    const checkoutUrl = studentId 
      ? `${appOrigin}/pay/${studentId}?amount=${numAmount}&orderId=${encodeURIComponent(finalOrderId)}`
      : `${appOrigin}/pay/fee?amount=${numAmount}&orderId=${encodeURIComponent(finalOrderId)}`;

    // Persist payment attempt in online_fee_payments
    if (db) {
      await db.collection('online_fee_payments').doc(paymentId).set({
        id: paymentId,
        paymentId,
        orderId: finalOrderId,
        studentId,
        studentName,
        admissionNo,
        branchId,
        amount: numAmount,
        amountPaise: finalPaise,
        currency,
        status: 'pending',
        gateway: 'coupi',
        checkoutUrl,
        upiIntentUri,
        vpa,
        payeeName,
        bankName,
        accountNumber: accountNumber ? `••••${accountNumber.slice(-4)}` : null,
        ifscCode,
        period: metadata.period || 'Current Cycle',
        feeHeads: metadata.feeHeads || null,
        payerName: customer?.fullName || customer?.name || studentName,
        payerEmail: customer?.email || '',
        payerPhone: customer?.phoneNumber || customer?.phone || '',
        returnUrl: returnUrl || '',
        narration: `Dynamic UPI Payment Session: ${finalOrderId} (₹${amountRupeesStr})`,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    return NextResponse.json({
      success: true,
      paymentId,
      sessionId: paymentId,
      orderId: finalOrderId,
      amount: amountRupeesStr,
      amountPaise: finalPaise.toString(),
      payableAmount: numAmount,
      currency,
      status: 'INITIATED',
      checkoutUrl,
      portalUrl: appOrigin,
      merchantId: metadata.merchantId || 'sgpc_sovereign_merchant',
      vpa,
      payeeName,
      upiIntentUri,
      qrDataUrl,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }, { status: 201 });
  } catch (error: any) {
    console.error('[/api/v1/payments Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create payment session' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get('orderId');
    const paymentId = searchParams.get('paymentId');
    const branchId = searchParams.get('branchId');

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    if (paymentId) {
      const snap = await db.collection('online_fee_payments').doc(paymentId).get();
      if (!snap.exists) {
        return NextResponse.json({ error: `Payment not found: ${paymentId}` }, { status: 404 });
      }
      return NextResponse.json({ success: true, payment: { id: snap.id, ...snap.data() } });
    }

    if (orderId) {
      const snap = await db.collection('online_fee_payments').where('orderId', '==', orderId).limit(1).get();
      if (snap.empty) {
        return NextResponse.json({ error: `Order not found: ${orderId}` }, { status: 404 });
      }
      return NextResponse.json({ success: true, payment: { id: snap.docs[0].id, ...snap.docs[0].data() } });
    }

    let queryRef = db.collection('online_fee_payments').orderBy('createdAt', 'desc').limit(20);
    if (branchId) {
      queryRef = db.collection('online_fee_payments').where('branchId', '==', branchId).orderBy('createdAt', 'desc').limit(20) as any;
    }

    const snap = await queryRef.get();
    const payments = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    return NextResponse.json({ success: true, payments });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to list payments' }, { status: 500 });
  }
}
