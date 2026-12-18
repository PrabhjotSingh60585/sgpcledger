import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';

export interface BankSyncResult {
  success: boolean;
  bankAccountId: string;
  bankName: string;
  accountNumber: string;
  connectionStatus: 'Connected' | 'Not Connected' | 'Degraded' | 'Pending Approval';
  syncStatus: 'LIVE' | 'STALE' | 'NOT_CONNECTED' | 'SYNC_FAILED' | 'MANUAL_STATEMENT';
  bankReportedAvailableBalance: number | null;
  bankReportedLedgerBalance: number | null;
  bankReportedCurrency: string;
  bankDataTimestamp: string | null;
  lastSuccessfulSync: string | null;
  provider: 'AXIS_CORPORATE' | 'HDFC_CORPORATE' | 'MANUAL' | 'NONE';
  errorMessage?: string;
  freshnessMinutes?: number;
  statementTransactionsFetched?: number;
}

export interface BankProviderConfig {
  provider: 'AXIS_CORPORATE' | 'HDFC_CORPORATE' | 'NONE';
  corporateClientId?: string;
  corporateUserId?: string;
  channelId?: string;
  encryptedClientSecret?: string;
  apiBaseUrl?: string;
  certificateRef?: string;
  enabled: boolean;
  environment: 'production' | 'uat' | 'sandbox';
}

// 15-minute freshness threshold for bank balances to qualify as LIVE
export const BANK_BALANCE_FRESHNESS_THRESHOLD_MINUTES = 15;

/**
 * Validates freshness of a bank reported timestamp against current time.
 */
export function evaluateFreshness(bankTimestampIso: string | null | undefined): {
  isFresh: boolean;
  minutesAgo: number;
  status: 'LIVE' | 'STALE' | 'NOT_CONNECTED';
} {
  if (!bankTimestampIso) {
    return { isFresh: false, minutesAgo: Infinity, status: 'NOT_CONNECTED' };
  }
  const date = new Date(bankTimestampIso);
  if (isNaN(date.getTime())) {
    return { isFresh: false, minutesAgo: Infinity, status: 'STALE' };
  }
  const diffMs = Date.now() - date.getTime();
  const minutesAgo = Math.max(0, Math.floor(diffMs / (1000 * 60)));
  const isFresh = minutesAgo <= BANK_BALANCE_FRESHNESS_THRESHOLD_MINUTES;
  return {
    isFresh,
    minutesAgo,
    status: isFresh ? 'LIVE' : 'STALE',
  };
}

/**
 * Recalculates the internal ledger balance from authoritative records:
 * (Validated Opening Balance / Prior Credits) + (Approved Inflows) - (Approved Outflows)
 * Ensures debit/credit accounting signs and prevents duplicate opening balance addition.
 */
export function calculateInternalLedger(params: {
  bankAccountId: string;
  openingBalance?: number;
  advances: any[];
  expenses: any[];
}): {
  validatedOpeningBalance: number;
  totalCredits: number;
  totalDebits: number;
  calculatedLedgerBalance: number;
  breakdown: {
    manualCredits: number;
    advanceDebits: number;
    expenseDebits: number;
  };
} {
  const { bankAccountId, openingBalance = 0, advances = [], expenses = [] } = params;

  const bankAdvances = advances.filter(
    (a) => a.bankAccountId === bankAccountId && a.status === 'Approved'
  );

  // Check if an explicit Opening Balance transaction exists in advances
  const explicitOpeningAdvance = bankAdvances.find(
    (a) => a.budget === 'Opening Balance' && a.type === 'manual_credit'
  );

  // Use explicit opening credit if recorded, otherwise use bankDetail.openingBalance
  const effectiveOpening = explicitOpeningAdvance
    ? Number(explicitOpeningAdvance.approvedAmount || explicitOpeningAdvance.amount || 0)
    : Number(openingBalance || 0);

  // Inflows: manual credits excluding the opening balance to avoid double-counting
  const manualCredits = bankAdvances
    .filter(
      (a) => a.type === 'manual_credit' && (!explicitOpeningAdvance || a.id !== explicitOpeningAdvance.id)
    )
    .reduce((sum, a) => sum + (Number(a.approvedAmount || a.amount) || 0), 0);

  // Outflows: Advances issued
  const advanceDebits = bankAdvances
    .filter((a) => a.type !== 'manual_credit')
    .reduce((sum, a) => sum + (Number(a.approvedAmount || a.amount) || 0), 0);

  // Outflows: Direct expense vouchers
  const expenseDebits = expenses
    .filter((e) => e.bankAccountId === bankAccountId && e.status === 'Approved')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const totalCredits = effectiveOpening + manualCredits;
  const totalDebits = advanceDebits + expenseDebits;
  const calculatedLedgerBalance = totalCredits - totalDebits;

  return {
    validatedOpeningBalance: effectiveOpening,
    totalCredits,
    totalDebits,
    calculatedLedgerBalance,
    breakdown: {
      manualCredits,
      advanceDebits,
      expenseDebits,
    },
  };
}

/**
 * Server-side Bank Synchronization Adapter.
 * Inspects provider settings for Axis Bank and HDFC Bank corporate connectivity.
 * If credentials are not officially configured or authorized, returns NOT_CONNECTED
 * rather than generating simulated or fake live figures.
 */
export async function executeBankSync(params: {
  bankAccountId: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchId?: string;
  syncType: 'BALANCE_ONLY' | 'FULL_STATEMENT';
}): Promise<BankSyncResult> {
  const { bankAccountId, bankName, accountNumber, ifscCode, branchId, syncType } = params;

  // Determine provider from bank name / IFSC
  const upperBank = (bankName || '').toUpperCase();
  const upperIfsc = (ifscCode || '').toUpperCase();

  let provider: 'AXIS_CORPORATE' | 'HDFC_CORPORATE' | 'NONE' = 'NONE';
  if (upperBank.includes('AXIS') || upperIfsc.startsWith('UTIB')) {
    provider = 'AXIS_CORPORATE';
  } else if (upperBank.includes('HDFC') || upperIfsc.startsWith('HDFC')) {
    provider = 'HDFC_CORPORATE';
  }

  // Check server-side credentials from environment or Firestore system_settings
  const axisClientId = process.env.AXIS_CORPORATE_CLIENT_ID;
  const axisClientSecret = process.env.AXIS_CORPORATE_CLIENT_SECRET;
  const hdfcClientId = process.env.HDFC_CORPORATE_CLIENT_ID;
  const hdfcClientSecret = process.env.HDFC_CORPORATE_CLIENT_SECRET;

  const hasCredentials =
    (provider === 'AXIS_CORPORATE' && !!axisClientId && !!axisClientSecret) ||
    (provider === 'HDFC_CORPORATE' && !!hdfcClientId && !!hdfcClientSecret);

  if (!hasCredentials) {
    // Under strict policy: NEVER simulate live data.
    // Explicitly report Not Connected with instructions for corporate API setup.
    return {
      success: false,
      bankAccountId,
      bankName,
      accountNumber,
      connectionStatus: 'Not Connected',
      syncStatus: 'NOT_CONNECTED',
      bankReportedAvailableBalance: null,
      bankReportedLedgerBalance: null,
      bankReportedCurrency: 'INR',
      bankDataTimestamp: null,
      lastSuccessfulSync: null,
      provider: provider === 'NONE' ? 'MANUAL' : provider,
      errorMessage:
        provider === 'AXIS_CORPORATE'
          ? 'Axis Bank Corporate API credentials (Client ID / Channel Token) are not registered on this server. Displaying verified local ledger without simulated bank balance.'
          : provider === 'HDFC_CORPORATE'
          ? 'HDFC Bank Corporate API credentials are not registered on this server. Displaying verified local ledger without simulated bank balance.'
          : 'This institution bank account uses manual ledger statement reconciliation. Connect an authorized corporate banking API product to enable live retrieval.',
    };
  }

  // If corporate banking credentials are present, execute the authenticated HTTPS request
  try {
    if (provider === 'AXIS_CORPORATE') {
      const endpoint = `${process.env.AXIS_API_BASE_URL || 'https://apiportal.axis.bank.in'}/corporate/accounts/balance`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-IBM-Client-Id': axisClientId!,
          'X-IBM-Client-Secret': axisClientSecret!,
        },
        body: JSON.stringify({
          accountNumber,
          channelId: process.env.AXIS_CHANNEL_ID || 'CORP_PORTAL',
        }),
      });

      if (!response.ok) {
        throw new Error(`Axis Bank API error: ${response.status} ${response.statusText}`);
      }

      const json = await response.json();
      const availableBalance = Number(json?.data?.availableBalance ?? json?.availableBalance);
      const ledgerBalance = Number(json?.data?.ledgerBalance ?? json?.ledgerBalance ?? availableBalance);
      const timestamp = json?.data?.timestamp || new Date().toISOString();

      return {
        success: true,
        bankAccountId,
        bankName,
        accountNumber,
        connectionStatus: 'Connected',
        syncStatus: 'LIVE',
        bankReportedAvailableBalance: availableBalance,
        bankReportedLedgerBalance: ledgerBalance,
        bankReportedCurrency: 'INR',
        bankDataTimestamp: timestamp,
        lastSuccessfulSync: new Date().toISOString(),
        provider: 'AXIS_CORPORATE',
        freshnessMinutes: 0,
      };
    }

    if (provider === 'HDFC_CORPORATE') {
      const endpoint = `${process.env.HDFC_API_BASE_URL || 'https://api.hdfcbank.com'}/corporate/balance-inquiry`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Client-Id': hdfcClientId!,
          'Client-Secret': hdfcClientSecret!,
        },
        body: JSON.stringify({ accountNumber }),
      });

      if (!response.ok) {
        throw new Error(`HDFC Bank API error: ${response.status} ${response.statusText}`);
      }

      const json = await response.json();
      const availableBalance = Number(json?.accountBalance?.availableBalance);
      const ledgerBalance = Number(json?.accountBalance?.ledgerBalance ?? availableBalance);
      const timestamp = json?.timestamp || new Date().toISOString();

      return {
        success: true,
        bankAccountId,
        bankName,
        accountNumber,
        connectionStatus: 'Connected',
        syncStatus: 'LIVE',
        bankReportedAvailableBalance: availableBalance,
        bankReportedLedgerBalance: ledgerBalance,
        bankReportedCurrency: 'INR',
        bankDataTimestamp: timestamp,
        lastSuccessfulSync: new Date().toISOString(),
        provider: 'HDFC_CORPORATE',
        freshnessMinutes: 0,
      };
    }

    return {
      success: false,
      bankAccountId,
      bankName,
      accountNumber,
      connectionStatus: 'Not Connected',
      syncStatus: 'NOT_CONNECTED',
      bankReportedAvailableBalance: null,
      bankReportedLedgerBalance: null,
      bankReportedCurrency: 'INR',
      bankDataTimestamp: null,
      lastSuccessfulSync: null,
      provider: 'MANUAL',
    };
  } catch (err: unknown) {
    return {
      success: false,
      bankAccountId,
      bankName,
      accountNumber,
      connectionStatus: 'Degraded',
      syncStatus: 'SYNC_FAILED',
      bankReportedAvailableBalance: null,
      bankReportedLedgerBalance: null,
      bankReportedCurrency: 'INR',
      bankDataTimestamp: null,
      lastSuccessfulSync: null,
      provider,
      errorMessage: (err instanceof Error ? err.message : String(err)) || 'Remote bank inquiry failed.',
    };
  }
}
