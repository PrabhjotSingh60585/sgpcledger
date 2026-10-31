import { createHash } from 'crypto';

export type VpaOwnershipResult =
  | { status: 'pending'; provider: 'razorpayx'; validationId: string; message: string }
  | { status: 'verified'; provider: 'razorpayx'; validationId: string; registeredName: string; accountNumberLast4: string; ifscCode: string; ownershipStatus: 'exact_account_match' }
  | { status: 'rejected'; provider: 'razorpayx'; validationId?: string; reason: string };

type RazorpayValidation = {
  id?: string;
  status?: string;
  validation_results?: {
    account_status?: string | null;
    registered_name?: string | null;
    name_match_score?: string | number | null;
    validated_account_type?: string | null;
    bank_account?: { account_number?: string; bank_routing_code?: string; bank_name?: string } | null;
  };
  fund_account?: { vpa?: { address?: string } };
  error?: { description?: string };
};

function normalizeName(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\\b(limited|ltd|private|pvt|trust|society|school)\\b/g, ' ')
    .replace(/\\s+/g, ' ').trim();
}

function credentials() {
  const keyId = process.env.RAZORPAYX_KEY_ID;
  const keySecret = process.env.RAZORPAYX_KEY_SECRET;
  const sourceAccountNumber = process.env.RAZORPAYX_SOURCE_ACCOUNT_NUMBER;
  if (!keyId || !keySecret || !sourceAccountNumber) {
    throw new Error('UPI ownership verification is not configured. Set RAZORPAYX_KEY_ID, RAZORPAYX_KEY_SECRET and RAZORPAYX_SOURCE_ACCOUNT_NUMBER.');
  }
  return { keyId, keySecret, sourceAccountNumber };
}

async function razorpayRequest(path: string, method: 'GET' | 'POST', body?: unknown): Promise<RazorpayValidation> {
  const { keyId, keySecret } = credentials();
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error?.description || `RazorpayX verification failed (HTTP ${response.status}).`);
  }
  return data as RazorpayValidation;
}

/**
 * Starts an NPCI-backed RazorpayX VPA validation. This API is available only
 * to eligible RazorpayX Lite accounts, requires IP allowlisting, is live-only,
 * and may incur provider validation charges. Never substitute a local regex
 * or a normal Payment Gateway key for provider verification.
 */
export async function startVpaOwnershipValidation(input: {
  vpa: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  contactEmail?: string;
  contactPhone?: string;
}): Promise<VpaOwnershipResult> {
  const cleanVpa = input.vpa.trim().toLowerCase();
  if (!/^[a-z0-9.\\-_]{2,100}@[a-z0-9.\\-_]{2,64}$/i.test(cleanVpa)) {
    throw new Error('Enter a valid UPI ID.');
  }
  if (!input.accountNumber || !input.ifscCode || !input.accountHolderName) {
    throw new Error('The Tally bank account must have account-holder name, account number and IFSC before UPI verification.');
  }

  const { sourceAccountNumber } = credentials();
  const referenceId = `SGPCUPI${createHash('sha256').update(`${cleanVpa}:${Date.now()}`).digest('hex').slice(0, 30)}`;
  const contact: Record<string, string> = {
    name: input.accountHolderName.slice(0, 100),
    type: 'vendor',
    reference_id: referenceId,
  };
  if (input.contactEmail) contact.email = input.contactEmail;
  if (input.contactPhone) contact.contact = input.contactPhone.replace(/[^0-9+]/g, '').slice(0, 15);

  const result = await razorpayRequest('/fund_accounts/validations', 'POST', {
    source_account_number: sourceAccountNumber,
    validation_type: 'pennydrop',
    reference_id: referenceId,
    notes: { system: 'SGPC Ledger', purpose: 'UPI ownership verification' },
    fund_account: {
      account_type: 'vpa',
      vpa: { address: cleanVpa },
      contact,
    },
  });

  if (!result.id) throw new Error('The provider did not return a verification reference.');
  return evaluateRazorpayResult(result, { ...input, vpa: cleanVpa });
}

export async function refreshVpaOwnershipValidation(input: {
  validationId: string;
  vpa: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
}): Promise<VpaOwnershipResult> {
  const result = await razorpayRequest(`/fund_accounts/validations/${encodeURIComponent(input.validationId)}`, 'GET');
  return evaluateRazorpayResult(result, { ...input, vpa: input.vpa.trim().toLowerCase() });
}

function evaluateRazorpayResult(
  result: RazorpayValidation,
  expected: { accountHolderName: string; accountNumber: string; ifscCode: string; vpa: string }
): VpaOwnershipResult {
  const validationId = String(result.id || '');
  if (result.status === 'created') {
    return { status: 'pending', provider: 'razorpayx', validationId, message: 'Provider verification is still processing. UPI remains disabled until completed.' };
  }
  if (result.status !== 'completed') {
    return { status: 'rejected', provider: 'razorpayx', validationId, reason: result.error?.description || 'Provider could not complete UPI verification.' };
  }

  const providerVpa = String(result.fund_account?.vpa?.address || '').trim().toLowerCase();
  if (!providerVpa || providerVpa !== expected.vpa.trim().toLowerCase()) {
    return { status: 'rejected', provider: 'razorpayx', validationId, reason: 'The provider validation reference does not belong to the UPI ID currently being submitted.' };
  }

  const values = result.validation_results || {};
  if (String(values.account_status || '').toLowerCase() !== 'active') {
    return { status: 'rejected', provider: 'razorpayx', validationId, reason: 'The UPI ID is inactive or invalid.' };
  }
  const registeredName = String(values.registered_name || '').trim();
  const normalizedRegisteredName = normalizeName(registeredName);
  const normalizedExpectedName = normalizeName(expected.accountHolderName);
  if (!registeredName || !normalizedRegisteredName || !normalizedExpectedName || normalizedRegisteredName !== normalizedExpectedName) {
    return { status: 'rejected', provider: 'razorpayx', validationId, reason: 'The UPI beneficiary name does not exactly match the Tally bank account holder name.' };
  }

  const bankAccount = values.bank_account || {};
  const providerAccount = String(bankAccount.account_number || '').replace(/\\D/g, '');
  const expectedAccount = String(expected.accountNumber || '').replace(/\\D/g, '');
  const providerIfsc = String(bankAccount.bank_routing_code || '').trim().toUpperCase();
  const expectedIfsc = String(expected.ifscCode || '').trim().toUpperCase();

  if (!providerAccount || !providerIfsc || providerAccount !== expectedAccount || providerIfsc !== expectedIfsc) {
    return {
      status: 'rejected',
      provider: 'razorpayx',
      validationId,
      reason: 'The provider did not confirm the exact same bank account number and IFSC as the Tally bank ledger. UPI activation is blocked.',
    };
  }

  return {
    status: 'verified',
    provider: 'razorpayx',
    validationId,
    registeredName,
    accountNumberLast4: providerAccount.slice(-4),
    ifscCode: providerIfsc,
    ownershipStatus: 'exact_account_match',
  };
}
