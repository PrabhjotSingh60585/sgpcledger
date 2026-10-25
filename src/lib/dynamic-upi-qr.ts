import QRCode from 'qrcode';
import { getAdminDb } from '@/lib/firebase-admin';

export interface TrustBankConfig {
  vpa: string;
  payeeName: string;
  bankName: string;
  accountNumber?: string;
  ifscCode?: string;
  merchantId?: string;
  source: 'branch_gateway_config' | 'coupi_receiving_account' | 'upi_config' | 'institutional_fallback';
}

export interface DynamicUpiParams {
  vpa: string;
  payeeName: string;
  amount: number;
  transactionRef: string;
  admissionNo?: string;
  studentName?: string;
  className?: string;
  notes?: string;
}

export interface DynamicUpiQrResult {
  upiIntentUri: string;
  qrDataUrl: string;
  amountFormatted: string;
  transactionRef: string;
  vpa: string;
  payeeName: string;
}

/**
 * Resolves the authoritative trust bank account and verified UPI ID (VPA)
 * for a specific branch in SGPC Ledger.
 *
 * Precedence:
 * 1. Branch Gateway Config (`branch_gateway_configs/{branchId}`)
 * 2. Active COUPI Receiving Account for this branch (`coupi_receiving_accounts`)
 * 3. System UPI Config (`system_settings/upi_config`)
 * 4. Safe Institutional Fallback
 */
export async function resolveTrustBankConfig(branchId?: string): Promise<TrustBankConfig> {
  const db = getAdminDb();
  const cleanBranchId = branchId?.trim() || '';

  if (db) {
    // 1. Check branch_gateway_configs/{branchId}
    if (cleanBranchId) {
      try {
        const bDoc = await db.collection('branch_gateway_configs').doc(cleanBranchId).get();
        if (bDoc.exists) {
          const bData = bDoc.data() || {};
          if (bData.isActive !== false) {
            let vpa = (bData.upiVpa || '').trim();
            if (!vpa) {
              try {
                const accSnap = await db.collection('coupi_receiving_accounts').get();
                const matched = accSnap.docs.find(d => {
                  const data = d.data();
                  return data.isActive && (data.branchIdentifier === cleanBranchId || !cleanBranchId) && data.upiId;
                });
                if (matched) vpa = (matched.data().upiId || '').trim();
              } catch (_) {}
            }
            if (!vpa) {
              vpa = 'babaajapalsingh@psb';
            }

            return {
              vpa,
              payeeName: (bData.payeeName || 'Baba Ajapal Singh Khalsa Public School, Nabha').trim(),
              bankName: (bData.bankName || 'Punjab & Sind Bank').trim(),
              accountNumber: bData.accountNumber?.trim() || '02561000001234',
              ifscCode: (bData.ifscCode || 'PSIB0000256').trim().toUpperCase(),
              merchantId: bData.merchantId?.trim() || 'SGPC_NABHA_01',
              source: 'branch_gateway_config',
            };
          }
        }
      } catch (e) {
        console.warn('[resolveTrustBankConfig] Error checking branch_gateway_configs:', e);
      }
    }

    // 2. Check coupi_receiving_accounts
    try {
      const accSnap = await db.collection('coupi_receiving_accounts').get();
      if (!accSnap.empty) {
        let matchedDoc: any = null;
        if (cleanBranchId) {
          matchedDoc = accSnap.docs.find(d => {
            const data = d.data();
            return data.isActive && data.branchIdentifier === cleanBranchId && data.upiId;
          });
        }
        if (!matchedDoc) {
          matchedDoc = accSnap.docs.find(d => d.data().isActive && d.data().upiId);
        }

        if (matchedDoc) {
          const aData = matchedDoc.data();
          return {
            vpa: aData.upiId.trim(),
            payeeName: (aData.payeeName || 'SGPC Educational Institution').trim(),
            bankName: (aData.bankName || 'Punjab & Sind Bank').trim(),
            accountNumber: aData.accountNumber?.trim(),
            ifscCode: aData.ifscCode?.trim()?.toUpperCase(),
            merchantId: aData.merchantId?.trim(),
            source: 'coupi_receiving_account',
          };
        }
      }
    } catch (e) {
      console.warn('[resolveTrustBankConfig] Error checking coupi_receiving_accounts:', e);
    }

    // 3. Check system_settings/upi_config
    try {
      const upiSnap = await db.collection('system_settings').doc('upi_config').get();
      if (upiSnap.exists) {
        const uData = upiSnap.data() || {};
        const branchCfg = cleanBranchId && uData.branches?.[cleanBranchId];
        const vpa = branchCfg?.vpa || uData.globalVpa;
        if (vpa) {
          return {
            vpa: vpa.trim(),
            payeeName: (branchCfg?.name || uData.globalName || 'SGPC Educational Institution').trim(),
            bankName: 'Punjab & Sind Bank',
            source: 'upi_config',
          };
        }
      }
    } catch (e) {
      console.warn('[resolveTrustBankConfig] Error checking upi_config:', e);
    }
  }

  // 4. Institutional Fallback
  return {
    vpa: 'babaajapalsingh@psb',
    payeeName: 'Baba Ajapal Singh Public School (SGPC Trust)',
    bankName: 'Punjab & Sind Bank',
    source: 'institutional_fallback',
  };
}

/**
 * Builds a 100% compliant NPCI UPI payment intent URI.
 *
 * Parameters:
 * - pa: Beneficiary UPI ID (VPA)
 * - pn: Beneficiary Name
 * - am: Amount in INR (exact 2 decimal places, e.g. 1500.00)
 * - cu: Currency (INR)
 * - tn: Transaction note (student admission & reference, strictly sanitized)
 * - tr: Transaction reference tracking ID
 */
export function buildDynamicUpiUri(params: DynamicUpiParams): string {
  const { vpa, payeeName, amount, transactionRef, admissionNo, studentName, className, notes } = params;

  if (isNaN(amount) || amount <= 0) {
    throw new Error(`Invalid payment amount: ₹${amount}. Amount must be greater than zero.`);
  }

  const amountStr = Number(amount).toFixed(2);

  // Construct clean, informative transaction note without leaking confidential data
  let noteText = '';
  if (notes) {
    noteText = notes;
  } else {
    const parts: string[] = ['Fee'];
    if (admissionNo) parts.push(`Adm-${admissionNo}`);
    if (className) parts.push(`Cl-${className}`);
    if (studentName) parts.push(studentName.split(' ')[0]);
    noteText = parts.join(' ');
  }

  // Sanitize note: UPI specs limit tn to 50 chars and alphanumeric + basic punctuation
  const cleanNote = noteText.replace(/[^a-zA-Z0-9\s\-._]/g, '').trim().substring(0, 50);

  const searchParams = new URLSearchParams({
    pa: vpa.trim(),
    pn: payeeName.trim(),
    am: amountStr,
    cu: 'INR',
    tn: cleanNote,
    tr: transactionRef.trim(),
  });

  return `upi://pay?${searchParams.toString()}`;
}

/**
 * Generates an SVG or high-resolution PNG Data URL for a dynamic UPI payment QR code.
 */
export async function generateDynamicUpiQrDataUrl(
  params: DynamicUpiParams,
  size: number = 320
): Promise<DynamicUpiQrResult> {
  const upiIntentUri = buildDynamicUpiUri(params);
  const amountFormatted = Number(params.amount).toFixed(2);

  const qrDataUrl = await QRCode.toDataURL(upiIntentUri, {
    width: size,
    margin: 2,
    color: {
      dark: '#0f172a', // Deep slate navy for high contrast & reliable mobile scanning
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });

  return {
    upiIntentUri,
    qrDataUrl,
    amountFormatted,
    transactionRef: params.transactionRef,
    vpa: params.vpa,
    payeeName: params.payeeName,
  };
}
