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
  if (!db || !cleanBranchId) {
    throw new Error('No branch-scoped provider-verified UPI receiving account is configured.');
  }

  const snapshot = await db.collection('coupi_receiving_accounts')
    .where('branchIdentifier', '==', cleanBranchId)
    .where('isActive', '==', true)
    .limit(25)
    .get();

  const verified = snapshot.docs.find((doc) => {
    const data = doc.data();
    return Boolean(
      data.upiId &&
      data.upiVerificationStatus === 'verified' &&
      data.upiOwnershipStatus === 'exact_account_match' &&
      data.isMerchantEnabled === true &&
      data.accountPurpose === 'Management Account'
    );
  });

  if (!verified) {
    throw new Error('No provider-verified UPI ID with an exact Tally bank account and IFSC match is active for this branch. Configure and verify one in Bank Account Management.');
  }

  const data = verified.data();
  return {
    vpa: String(data.upiId).trim(),
    payeeName: String(data.payeeName || data.upiVerifiedBeneficiaryName || 'SGPC Educational Institution').trim(),
    bankName: String(data.bankName || 'Institutional Bank').trim(),
    accountNumber: data.accountNumber ? String(data.accountNumber).trim() : undefined,
    ifscCode: data.ifscCode ? String(data.ifscCode).trim().toUpperCase() : undefined,
    merchantId: data.merchantId ? String(data.merchantId).trim() : undefined,
    source: 'coupi_receiving_account',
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
