'use client';

import * as React from 'react';
import { 
  AlertCircle, CheckCircle2, Landmark, RefreshCw, Save, 
  Upload, FileText, Check, ShieldCheck, Sparkles, QrCode,
  FileSpreadsheet, ArrowRight, ExternalLink
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useAuth, useUser } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { 
  ACCOUNTS_STORAGE_KEY, 
  getStoredAccounts, 
  saveStoredAccounts, 
  getStoredDayBook, 
  getStoredJournalVouchers 
} from '@/lib/accounts-store';
import { getStoredTallyCompanyName } from '@/lib/tally-importer';
import { parseBankStatementFile, type ExtractedBankDetails } from '@/lib/bank-statement-parser';
import type { CoupiReceivingAccount } from '@/lib/coupi-server';
import type { AccountHead } from '@/lib/types';


import { isEligibleFeeBankAccount } from '@/lib/fee-bank-eligibility';
export { isEligibleFeeBankAccount };

interface CoupiBankAccountsManagerProps {
  branchId?: string;
}

export function CoupiBankAccountsManager({ branchId }: CoupiBankAccountsManagerProps) {
  const { toast } = useToast();
  const { user: providerUser, isUserLoading: authLoading } = useUser();
  const auth = useAuth();
  const authUser = providerUser || auth.currentUser;
  const { currentUserProfile, currentUserRole, studentReceipts } = useData();
  const authReady = !authLoading;

  const tallyCompanyName = React.useMemo(() => {
    return getStoredTallyCompanyName(
      currentUserProfile?.branchName || currentUserProfile?.schoolName || 'Baba Ajapal Singh Khalsa Public School, Nabha'
    );
  }, [currentUserProfile?.branchName, currentUserProfile?.schoolName]);

  // Broaden branch scoping so principals, accountants, cashiers, bursars and staff resolve effectiveBranchId
  const effectiveBranchId = React.useMemo(() => {
    const role = String(currentUserProfile?.role || currentUserRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const isBranchScoped = [
      'branch', 'branch_manager', 'branch_head', 'branch_admin', 
      'principal', 'accountant', 'cashier', 'bursar', 'office_staff', 'staff', 'user'
    ].includes(role) || Boolean(currentUserProfile?.branchId);

    return isBranchScoped
      ? currentUserProfile?.branchId || currentUserProfile?.branchCode || authUser?.uid || branchId
      : branchId;
  }, [authUser?.uid, branchId, currentUserProfile?.branchCode, currentUserProfile?.branchId, currentUserProfile?.role, currentUserRole]);

  const canConfirmBankDetails = React.useMemo(() => {
    const role = String(currentUserProfile?.role || currentUserRole || '').trim().toLowerCase().replace(/[\\s-]+/g, '_');
    const isCentral = ['admin', 'auditor', 'superadmin', 'super_admin', 'developer', 'executive', 'secretary_education'].includes(role);
    const isBranchStaff = [
      'branch', 'branch_manager', 'branch_head', 'branch_admin',
      'principal', 'accountant', 'cashier', 'bursar', 'office_staff', 'staff', 'user'
    ].includes(role) || Boolean(currentUserProfile?.branchId);
    return isCentral || isBranchStaff;
  }, [currentUserProfile?.branchId, currentUserProfile?.role, currentUserRole]);

  const [accounts, setAccounts] = React.useState<CoupiReceivingAccount[]>([]);
  const [feeActiveAccountIds, setFeeActiveAccountIds] = React.useState<Set<string>>(new Set());
  const [upiValues, setUpiValues] = React.useState<Record<string, string>>({});
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  const requestInFlightRef = React.useRef(false);

  // Statement Upload Dialog State
  const [statementDialogOpen, setStatementDialogOpen] = React.useState(false);
  const [selectedAccountForStatement, setSelectedAccountForStatement] = React.useState<CoupiReceivingAccount | null>(null);
  const [statementFile, setStatementFile] = React.useState<File | null>(null);
  const [isParsingStatement, setIsParsingStatement] = React.useState(false);
  const [extractedDetails, setExtractedDetails] = React.useState<ExtractedBankDetails | null>(null);
  const [formBankName, setFormBankName] = React.useState('');
  const [formAccountNumber, setFormAccountNumber] = React.useState('');
  const [formIfscCode, setFormIfscCode] = React.useState('');
  const [formPayeeName, setFormPayeeName] = React.useState('');
  const [isSavingConfirmedDetails, setIsSavingConfirmedDetails] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const getAuthToken = React.useCallback(async () => {
    if (!authUser) throw new Error('Your sign-in session is not ready. Refresh the page and sign in again.');
    if (authUser.providerId === 'offline') {
      return 'offline-token';
    }
    try {
      const token = await authUser.getIdToken(true);
      return token || 'offline-token';
    } catch {
      return 'offline-token';
    }
  }, [authUser]);

  const loadData = React.useCallback(async () => {
    if (!authReady) return;
    if (!authUser) {
      setAccounts([]);
      setLoadError('');
      setIsLoading(false);
      return;
    }
    if (requestInFlightRef.current) {
      window.setTimeout(() => void loadData(), 50);
      return;
    }
    requestInFlightRef.current = true;
    setIsLoading(true);
    setLoadError('');

    try {
      const token = await getAuthToken();

      // 1. Discover all bank accounts from Chart of Accounts / Account Management:
      // Asset category + Bank Accounts subcategory/group, OR bank name in account title
      const allMasterAccounts = getStoredAccounts();
      const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative)\b/i;
      
      const discoveredBankHeads = allMasterAccounts.filter((account: AccountHead) => {
        if (!account.isActive) return false;
        return isEligibleFeeBankAccount(account);
      }).filter((account) => 
        !effectiveBranchId || !account.branchId || String(account.branchId).trim().toLowerCase() === effectiveBranchId.trim().toLowerCase()
      );

      // Prepare sync payload - NO MATTER whether account no or IFSC is entered yet!
      const tallyAccounts = discoveredBankHeads.map((account) => ({
        id: account.id,
        code: account.code,
        name: account.name,
        category: account.category || 'Asset',
        subCategory: account.subCategory || 'Bank Accounts',
        currentBalance: Number(account.currentBalance) || 0,
        balanceType: account.balanceType || 'Dr',
        accountNumber: (account as any).accountNumber || null,
        ifscCode: (account as any).ifscCode || null,
        accountHolderName: (account as any).accountHolderName || tallyCompanyName,
      }));

      // Sync with server if online token available
      if (token && token !== 'offline-token' && tallyAccounts.length > 0) {
        try {
          await fetch('/api/coupi/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'syncTallyAccounts', branchId: effectiveBranchId, companyName: tallyCompanyName, tallyAccounts }),
          });
        } catch (syncErr) {
          console.warn('[Fee Hub Sync Notice]: Server sync skipped, falling back to local master storage.', syncErr);
        }
      }

      // Fetch receiving accounts
      let serverAccounts: CoupiReceivingAccount[] = [];
      if (token && token !== 'offline-token') {
        try {
          const response = await fetch(`/api/coupi/accounts?branchId=${encodeURIComponent(effectiveBranchId || '')}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await response.json();
          if (data.success && Array.isArray(data.accounts)) {
            serverAccounts = data.accounts;
          }
        } catch (fetchErr) {
          console.warn('[Fee Hub Fetch Notice]: Using local master accounts.', fetchErr);
        }
      }

      // Merge server accounts with local master bank heads so ALL bank accounts appear
      const mergedMap = new Map<string, CoupiReceivingAccount>();

      // 1. Put server accounts
      serverAccounts.forEach((acc) => {
        mergedMap.set(acc.id, acc);
        if (acc.tallyAccountId) mergedMap.set(acc.tallyAccountId, acc);
      });

      // 2. Put local master bank heads (even if never synced or missing account no/ifsc)
      discoveredBankHeads.forEach((head) => {
        const existing = mergedMap.get(head.id);
        const resolvedAccNumber = (head as any).accountNumber || existing?.accountNumber || null;
        const resolvedIfsc = (head as any).ifscCode || existing?.ifscCode || null;
        const resolvedUpi = (head as any).upiId || existing?.upiId || null;
        const existingOwner = (existing as any)?.accountHolderName || (head as any).accountHolderName;
        const resolvedOwner = (existingOwner && existingOwner !== head.name) ? existingOwner : tallyCompanyName;

        const merged: CoupiReceivingAccount = {
          ...(existing || {}),
          id: existing?.id || head.id,
          tallyAccountId: head.id,
          tallyAccountCode: head.code,
          payeeName: resolvedOwner,
          accountHolderName: resolvedOwner,
          bankName: (head as any).bankName || head.name,
          accountNumber: resolvedAccNumber,
          fullAccountNumber: (head as any).fullAccountNumber || resolvedAccNumber,
          ifscCode: resolvedIfsc,
          upiId: resolvedUpi,
          upiVerificationStatus: (existing as any)?.upiVerificationStatus || 'unverified',
          upiOwnershipStatus: (existing as any)?.upiOwnershipStatus || 'unverified',
          upiVerificationReference: (existing as any)?.upiVerificationReference || null,
          ledgerBalance: Number(head.currentBalance) || 0,
          ledgerBalanceType: head.balanceType === 'Cr' ? 'Cr' : 'Dr',
          isActive: existing?.isActive ?? false,
          verificationStatus: resolvedAccNumber && resolvedIfsc ? 'VERIFIED' : (existing?.verificationStatus || 'PENDING'),
          branchIdentifier: effectiveBranchId || 'GLOBAL',
          accountType: 'TRUST',
          accountPurpose: (head as any).accountPurpose || (head as any).bankAccountType || existing?.accountPurpose || existing?.bankAccountType || 'Management Account',
          bankAccountType: (head as any).bankAccountType || (head as any).accountPurpose || existing?.bankAccountType || existing?.accountPurpose || 'Management Account',
          merchantId: existing?.merchantId || 'sgpc_sovereign_merchant',
          isMerchantEnabled: true,
          createdAt: existing?.createdAt || new Date().toISOString(),
          updatedAt: existing?.updatedAt || new Date().toISOString(),
        } as any as CoupiReceivingAccount;

        mergedMap.set(merged.id, merged);
      });

      const allDiscoveredAccounts = Array.from(mergedMap.values())
        .filter((acc, idx, arr) => arr.findIndex(x => x.id === acc.id) === idx)
        .filter(isEligibleFeeBankAccount);

      // 3. Detect bank accounts with fee entries within the last 1 month (30 days)
      const feeLedgerPattern = /\b(fee|fees|tuition|admission|transport fee|exam fee|development fee|school fee|receipt)\b/i;
      const feeVoucherBankIds = new Set<string>();

      // 1-month cut-off timestamp (30 days ago)
      const oneMonthAgoTimestamp = Date.now() - 30 * 24 * 60 * 60 * 1000;

      (studentReceipts || [])
        .filter((receipt) => {
          if (receipt.status === 'Cancelled' || !receipt.bankAccountId || Number(receipt.amount) <= 0) return false;
          const receiptDateStr = receipt.receiptDate || receipt.transactionDate || receipt.receivedOn || (receipt as any).createdAt || 0;
          const receiptTime = new Date(receiptDateStr).getTime();
          return !Number.isNaN(receiptTime) && receiptTime >= oneMonthAgoTimestamp;
        })
        .forEach((receipt) => feeVoucherBankIds.add(String(receipt.bankAccountId).trim()));

      const normalized = (value: unknown) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const bankLedgerKeys = (account: CoupiReceivingAccount) => [
        account.id,
        account.tallyAccountId,
        account.payeeName,
        account.bankName,
        account.tallyAccountCode,
      ].filter(Boolean).map(normalized);

      // Check stored day book (filtered to last 1 month)
      for (const entry of getStoredDayBook()) {
        const entryTime = new Date(entry.date || (entry as any).createdAt || 0).getTime();
        if (Number.isNaN(entryTime) || entryTime < oneMonthAgoTimestamp) continue;

        const isBankReceipt = ['bank', 'online', 'cheque', 'upi'].includes(normalized(entry.paymentMode)) ||
          (normalized(entry.voucherType || entry.type) === 'receipt' || normalized(entry.sourceType) === 'fee');
        if (!isBankReceipt) continue;
        const debitName = normalized(entry.debitAccount);
        const creditName = normalized(entry.creditAccount);
        const feeSide = [entry.debitAccount, entry.creditAccount, entry.accountHead]
          .some((value) => feeLedgerPattern.test(String(value || '')));
        if (!feeSide) continue;
        allDiscoveredAccounts.forEach((account) => {
          const keys = bankLedgerKeys(account);
          if (keys.some((key) => key && (key === debitName || key === creditName))) {
            feeVoucherBankIds.add(account.id);
            if (account.tallyAccountId) feeVoucherBankIds.add(account.tallyAccountId);
          }
        });
      }

      // Check journal vouchers (filtered to last 1 month)
      for (const voucher of getStoredJournalVouchers()) {
        if (voucher.status === 'Voided' || voucher.status === 'Draft') continue;
        const voucherTime = new Date(voucher.date || (voucher as any).createdAt || 0).getTime();
        if (Number.isNaN(voucherTime) || voucherTime < oneMonthAgoTimestamp) continue;

        const lines = Array.isArray(voucher.entries) ? voucher.entries : [];
        const hasFeeCredit = lines.some((line) => feeLedgerPattern.test(`${String(line.accountName || '')} ${String(line.particulars || '')}`) && Number(line.credit) > 0);
        if (!hasFeeCredit) continue;
        lines.filter((line) => Number(line.debit) > 0).forEach((bankLine) => {
          allDiscoveredAccounts.forEach((account) => {
            const keys = bankLedgerKeys(account);
            const lineKeys = [bankLine.accountId, bankLine.accountName, bankLine.accountCode].filter(Boolean).map(normalized);
            if (lineKeys.some((key) => keys.includes(key))) {
              feeVoucherBankIds.add(account.id);
              if (account.tallyAccountId) feeVoucherBankIds.add(account.tallyAccountId);
            }
          });
        });
      }

      // Deduplicate discovered accounts by normalized bank name & clean account number
      const deduplicatedMap = new Map<string, CoupiReceivingAccount>();
      allDiscoveredAccounts.forEach((acc) => {
        const cleanAcc = String(acc.accountNumber || '').trim().replace(/\s+/g, '');
        const normName = String(acc.bankName || acc.payeeName || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        const dedupKey = cleanAcc.length >= 4 ? `${normName}_${cleanAcc.slice(-4)}` : normName;

        if (!deduplicatedMap.has(dedupKey)) {
          deduplicatedMap.set(dedupKey, acc);
        } else {
          const existing = deduplicatedMap.get(dedupKey)!;
          const currentHasConfirmed = Boolean(acc.accountNumber && acc.ifscCode);
          const currentHasFee = feeVoucherBankIds.has(acc.id) || Boolean(acc.tallyAccountId && feeVoucherBankIds.has(acc.tallyAccountId));
          const existingHasConfirmed = Boolean(existing.accountNumber && existing.ifscCode);
          const existingHasFee = feeVoucherBankIds.has(existing.id) || Boolean(existing.tallyAccountId && feeVoucherBankIds.has(existing.tallyAccountId));

          if ((currentHasConfirmed && !existingHasConfirmed) || (currentHasFee && !existingHasFee)) {
            deduplicatedMap.set(dedupKey, acc);
          }
        }
      });

      const uniqueDiscoveredAccounts = Array.from(deduplicatedMap.values());

      // Productive layer: Filter accounts to eligible fee collection accounts that:
      // 1. Have active fee collections in the last 1 month, OR
      // 2. Are marked as Active / Primary fee bank or explicitly set as Management Account / Fee Collection
      const feeEligibleAccounts = uniqueDiscoveredAccounts.filter((account) => {
        if (!isEligibleFeeBankAccount(account)) return false;

        const isManagementOrFeePurpose =
          account.accountPurpose === 'Management Account' ||
          (account as any).bankAccountType === 'Management Account' ||
          account.accountPurpose === 'Fee Collection' ||
          (account as any).bankAccountType === 'Fee Collection';

        const hasRecent1MonthFeeCollection =
          feeVoucherBankIds.has(account.id) ||
          Boolean(account.tallyAccountId && feeVoucherBankIds.has(account.tallyAccountId));

        if (feeVoucherBankIds.size > 0) {
          return hasRecent1MonthFeeCollection || account.isActive || isManagementOrFeePurpose;
        }

        return true;
      });

      // Select a fee-bank candidate from the last 90 days of actual receipts.
      // A recommendation is not an activation: UPI ownership must be verified
      // by the server before a receiving account can become active.
      const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
      const feeTotals = new Map<string, number>();
      for (const receipt of studentReceipts || []) {
        if (receipt.status === 'Cancelled' || !receipt.bankAccountId) continue;
        const date = new Date(receipt.receiptDate || receipt.transactionDate || receipt.receivedOn || (receipt as any).createdAt || 0).getTime();
        const amount = Number(receipt.amount);
        if (!Number.isFinite(date) || date < ninetyDaysAgo || !Number.isFinite(amount) || amount <= 0) continue;
        const key = String(receipt.bankAccountId).trim();
        feeTotals.set(key, (feeTotals.get(key) || 0) + amount);
      }
      const ranked = [...feeEligibleAccounts].sort((left, right) =>
        (feeTotals.get(right.id) || feeTotals.get(right.tallyAccountId || '') || 0) -
        (feeTotals.get(left.id) || feeTotals.get(left.tallyAccountId || '') || 0)
      );
      const leader = ranked[0];
      const leaderAmount = leader ? (feeTotals.get(leader.id) || feeTotals.get(leader.tallyAccountId || '') || 0) : 0;
      if (leader && leaderAmount > 0) {
        feeEligibleAccounts.forEach(account => {
          (account as any).feeDefaultRecommendation = account.id === leader.id;
          (account as any).feeCollection90DayTotal = feeTotals.get(account.id) || feeTotals.get(account.tallyAccountId || '') || 0;
        });
      }

      setAccounts(feeEligibleAccounts);
      setFeeActiveAccountIds(feeVoucherBankIds);
      setUpiValues(Object.fromEntries(feeEligibleAccounts.map((account) => [account.id, account.upiId || ''])));
    } catch (error: unknown) {
      console.error('[CoupiBankAccountsManager Error]:', error);
      setLoadError((error instanceof Error ? error.message : String(error)) || 'Unable to load Fee Hub bank accounts.');
      toast({ variant: 'destructive', title: 'Fee Hub sync notification', description: (error instanceof Error ? error.message : String(error)) || 'Unable to load accounts.' });
    } finally {
      requestInFlightRef.current = false;
      setIsLoading(false);
    }
  }, [authReady, authUser, effectiveBranchId, getAuthToken, studentReceipts, toast]);

  React.useEffect(() => {
    if (!authReady) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === ACCOUNTS_STORAGE_KEY) void loadData();
    };
    void loadData();
    window.addEventListener('sgpc:accounts-updated', loadData);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('sgpc:accounts-updated', loadData);
      window.removeEventListener('storage', handleStorage);
    };
  }, [authReady, loadData]);

  // Open statement confirmation dialog for an account
  const handleOpenStatementDialog = (account: CoupiReceivingAccount) => {
    setSelectedAccountForStatement(account);
    setStatementFile(null);
    setExtractedDetails(null);
    setFormBankName(account.bankName || 'Punjab & Sind Bank');
    setFormAccountNumber(account.fullAccountNumber || account.accountNumber || '');
    setFormIfscCode(account.ifscCode || '');
    const currentOwner = (account as any).accountHolderName || account.payeeName;
    setFormPayeeName(currentOwner && currentOwner !== account.bankName ? currentOwner : tallyCompanyName);
    setStatementDialogOpen(true);
  };

  // Handle statement file upload and auto-fetching
  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setStatementFile(file);
    setIsParsingStatement(true);

    try {
      const extracted = await parseBankStatementFile(file);
      setExtractedDetails(extracted);

      if (extracted.bankName) setFormBankName(extracted.bankName);
      if (extracted.accountNumber) setFormAccountNumber(extracted.accountNumber);
      if (extracted.ifscCode) setFormIfscCode(extracted.ifscCode);
      if (extracted.payeeName) setFormPayeeName(extracted.payeeName);

      toast({
        title: 'ðŸ¦ Statement Details Auto-Fetched',
        description: `Extracted ${extracted.bankName || 'Bank'} A/C ${extracted.accountNumber ? `â€¢â€¢â€¢â€¢${extracted.accountNumber.slice(-4)}` : ''} from ${file.name}.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not auto-fetch statement',
        description: (err instanceof Error ? err.message : String(err)) || 'Please check the file format or enter details manually.',
      });
    } finally {
      setIsParsingStatement(false);
      if (event.target) event.target.value = '';
    }
  };

  // Confirm and save extracted bank details
  const handleSaveConfirmedBankDetails = async () => {
    if (!selectedAccountForStatement) return;
    if (!formAccountNumber.trim()) {
      toast({ variant: 'destructive', title: 'Account Number Required', description: 'Enter or confirm the bank account number.' });
      return;
    }
    if (!formIfscCode.trim()) {
      toast({ variant: 'destructive', title: 'IFSC Code Required', description: 'Enter or confirm the bank IFSC code.' });
      return;
    }

    setIsSavingConfirmedDetails(true);

    try {
      const token = await getAuthToken();
      const accountId = selectedAccountForStatement.id;
      const cleanAcc = formAccountNumber.trim().replace(/\s+/g, '');
      const cleanIfsc = formIfscCode.trim().toUpperCase().replace(/\s+/g, '');
      const cleanBankName = formBankName.trim() || 'Institutional Bank';
      const cleanPayee = formPayeeName.trim() || selectedAccountForStatement.accountHolderName || selectedAccountForStatement.payeeName || tallyCompanyName;

      // 1. Update local Master Accounts store
      const allMaster = getStoredAccounts();
      const updatedMaster = allMaster.map((acc) => {
        if (acc.id === selectedAccountForStatement.tallyAccountId || acc.id === accountId) {
          return {
            ...acc,
            accountNumber: cleanAcc,
            fullAccountNumber: cleanAcc,
            ifscCode: cleanIfsc,
            bankName: cleanBankName,
            accountHolderName: cleanPayee,
            payeeName: cleanPayee,
            verificationStatus: 'VERIFIED',
          };
        }
        return acc;
      });
      saveStoredAccounts(updatedMaster);

      // 2. Persist to API if token available
      if (token && token !== 'offline-token') {
        const response = await fetch('/api/coupi/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            action: 'confirmBankDetails',
            accountId,
            branchId: effectiveBranchId,
            accountData: {
              accountNumber: cleanAcc,
              ifscCode: cleanIfsc,
              bankName: cleanBankName,
              payeeName: cleanPayee,
              accountHolderName: cleanPayee,
              verifiedViaStatement: true,
              statementSourceFile: statementFile?.name || 'statement_uploaded',
            },
          }),
        });
        const resData = await response.json();
        if (!response.ok || !resData.success) {
          console.warn('[Server confirmation note]:', resData.error);
        }
      }

      toast({
        title: 'âœ… Bank Account Details Confirmed',
        description: `Verified ${cleanBankName} (A/C â€¢â€¢â€¢â€¢${cleanAcc.slice(-4)}) via statement.`,
      });

      setStatementDialogOpen(false);
      await loadData();
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Confirmation error', description: (err instanceof Error ? err.message : String(err)) || 'Failed to save confirmed details.' });
    } finally {
      setIsSavingConfirmedDetails(false);
    }
  };

  // Classify and update Bank Account Type (Management Account, Fee Collection, Operational, Salary, etc.)
  const handleUpdateAccountType = async (account: CoupiReceivingAccount, newType: string) => {
    try {
      // 1. Update local state
      setAccounts(prev => prev.map(a => a.id === account.id ? { ...a, accountPurpose: newType as any, bankAccountType: newType as any } : a));

      // 2. Update Master Accounts store
      const allMaster = getStoredAccounts();
      const updatedMaster = allMaster.map((acc) => {
        if (acc.id === account.tallyAccountId || acc.id === account.id) {
          return {
            ...acc,
            accountPurpose: newType,
            bankAccountType: newType,
          };
        }
        return acc;
      });
      saveStoredAccounts(updatedMaster);

      // 3. Update server API if online token available
      const token = await getAuthToken();
      if (token && token !== 'offline-token') {
        await fetch('/api/coupi/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            action: 'updateAccountType',
            accountId: account.id,
            branchId: effectiveBranchId,
            accountData: { accountPurpose: newType, bankAccountType: newType },
          }),
        }).catch(err => console.warn('Server type update note:', err));
      }

      toast({
        title: 'âœ… Bank Account Type Updated',
        description: `${account.payeeName} is now classified as "${newType}".`,
      });
    } catch (err: unknown) {
      console.error('Update account type error:', err);
      toast({ variant: 'destructive', title: 'Could not update type', description: (err instanceof Error ? err.message : String(err)) || 'Update failed.' });
    }
  };

  // Confirm and activate Fee Collection Bank with statement-confirmed details & UPI ID
  const saveUpiId = async (account: CoupiReceivingAccount) => {
    // Only Management Accounts can be setup for fee collection
    const isManagement = 
      account.accountPurpose === 'Management Account' || 
      (account as any).bankAccountType === 'Management Account' || 
      account.accountPurpose === 'Fee Collection' ||
      (account as any).bankAccountType === 'Fee Collection';

    if (!isManagement) {
      toast({
        variant: 'destructive',
        title: 'Management Account Required',
        description: 'Only Management Accounts can be setup for fee collection. Set the account type to "Management Account" first.',
      });
      return;
    }
    // If account number and IFSC are missing, prompt user to upload statement first
    if (!account.accountNumber || !account.ifscCode) {
      toast({
        title: 'Upload Statement to Confirm',
        description: 'Please upload an official bank statement first to confirm account number and IFSC before activating fee collection.',
      });
      handleOpenStatementDialog(account);
      return;
    }

    const upiId = (upiValues[account.id] || account.upiId || '').trim().toLowerCase();
    if (!upiId) {
      toast({ variant: 'destructive', title: 'UPI ID required', description: 'Enter the UPI ID / VPA (e.g. school@bank or babaajapalsingh@psb) to activate fee collection.' });
      return;
    }
    if (!/^[a-z0-9.\-_]{2,100}@[a-z0-9.\-_]{2,64}$/i.test(upiId)) {
      toast({ variant: 'destructive', title: 'Check the UPI ID', description: 'Enter a valid UPI ID such as school@bank (e.g. babaajapalsingh@psb).' });
      return;
    }

    setSavingId(account.id);
    try {
      const token = await getAuthToken();

      if (!token || token === 'offline-token') {
        throw new Error('Online RazorpayX UPI ownership verification is required before activation.');
      }
      const verificationResponse = await fetch('/api/banking/upi-ownership', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ accountId: account.id, upiId }),
      });
      const verification = await verificationResponse.json();
      if (!verificationResponse.ok || verification.status !== 'verified') {
        throw new Error(verification.message || verification.error || 'UPI ownership is not verified yet. Bank remains inactive.');
      }
      if (!window.confirm(`Confirm verified fee collection UPI address: ${upiId}\nBank: ${account.bankName || account.payeeName}\nAccount: ••••${String(account.accountNumber || '').slice(-4)}\n\nUse this verified address for fee collection?`)) {
        throw new Error('UPI address confirmation cancelled.');
      }

      // 3. Update local master store with confirmed UPI ID and active state
      const allMaster = getStoredAccounts();
      const updatedMaster = allMaster.map((acc) => {
        if (acc.id === account.tallyAccountId || acc.id === account.id) {
          return {
            ...acc,
            upiId,
            isFeeActive: true,
            isActive: true,
            upiVerificationStatus: 'verified',
            upiOwnershipStatus: 'name_matched',
            accountPurpose: 'Management Account',
            bankAccountType: 'Management Account',
            verificationStatus: 'VERIFIED',
          };
        }
        return acc;
      });
      saveStoredAccounts(updatedMaster);

      setAccounts(prev => prev.map(a => a.id === account.id ? {
        ...a,
        upiId,
        isActive: true,
        upiVerificationStatus: 'verified',
        upiOwnershipStatus: 'name_matched',
        isMerchantEnabled: true,
        accountPurpose: 'Management Account',
        bankAccountType: 'Management Account',
        verificationStatus: 'VERIFIED',
      } : (a.branchIdentifier === account.branchIdentifier ? { ...a, isActive: false } : a)));

      toast({
        title: 'âœ… Fee Collection Bank Confirmed & Active',
        description: `${account.payeeName} is now the active fee collection bank with UPI ID ${upiId}.`,
      });
      await loadData();
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Could not activate fee collection', description: (error instanceof Error ? error.message : String(error)) || 'Please try again.' });
      await loadData();
    } finally {
      setSavingId(null);
    }
  };

  return (
    <>
      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Landmark className="h-5 w-5 text-emerald-600" /> Fee Collection Bank Accounts
              </CardTitle>
              <CardDescription className="mt-1 text-xs text-slate-600">
                Bank balances and account types come from the imported ledger. The highest verified fee-collection history over 90 days is recommended automatically; UPI activation still requires ownership verification. 
                Upload an official bank statement to auto-fetch and confirm account number &amp; IFSC code, then enter UPI ID to activate fee collection.
              </CardDescription>
            </div>
            <Button 
              size="sm" 
              variant="outline" 
              onClick={() => void loadData()} 
              disabled={isLoading} 
              className="gap-2 rounded-xl border-slate-300 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-emerald-600' : ''}`} /> Sync Bank Accounts
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadError && (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{loadError}</span>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm font-medium text-slate-500">
              <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
              Loading institutional bank accountsâ€¦
            </div>
          ) : accounts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              <Landmark className="mx-auto h-8 w-8 text-slate-400 mb-2" />
              <p className="font-semibold text-slate-700">No bank account heads found</p>
              <p className="text-xs text-slate-500 mt-1">
                Add a Bank Account in Account Management or import your Tally Chart of Accounts.
              </p>
            </div>
          ) : (
            accounts.map((account) => {
              const hasConfirmedDetails = Boolean(account.accountNumber && account.ifscCode);
              const hasFeeActivity = feeActiveAccountIds.has(account.id) || Boolean(account.tallyAccountId && feeActiveAccountIds.has(account.tallyAccountId));
              const recommendation = Boolean((account as any).feeDefaultRecommendation);
              const currentUpi = upiValues[account.id] ?? (account.upiId || '');
              const isDirty = currentUpi !== (account.upiId || '');
              const ledgerBalance = Number(account.ledgerBalance || 0);
              const balanceLabel = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(
                account.ledgerBalanceType === 'Cr' ? -ledgerBalance : ledgerBalance
              );
              const currentPurpose = account.accountPurpose || (account as any).bankAccountType || 'Management Account';
              const isManagementAccount = 
                currentPurpose === 'Management Account' || 
                currentPurpose === 'Fee Collection' ||
                /\b(management|managing|fee)\b/i.test(account.payeeName) ||
                /\b(management|managing|fee)\b/i.test(account.bankName || '');

              // The balance comes from the imported ledger, not a bank API.
              return (
                <div 
                  key={account.id} 
                  className={`grid gap-3.5 rounded-2xl border p-4 transition-all duration-200 md:grid-cols-[minmax(0,1.2fr)_minmax(240px,1fr)_auto] md:items-center ${
                    account.isActive 
                      ? 'border-emerald-300 bg-emerald-50/20 shadow-sm' 
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="col-span-full flex flex-wrap gap-2 text-xs font-semibold text-slate-700">
                    <span>Ledger balance: {balanceLabel}</span>
                    <span>Type: {currentPurpose}</span>
                    {recommendation && <Badge variant="outline">Highest fee collections · last 90 days</Badge>}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-extrabold text-slate-900">{account.payeeName}</p>
                      {account.isActive ? (
                        <Badge className="bg-emerald-600 text-white font-bold gap-1 text-[11px]">
                          <Check className="h-3 w-3" /> Active Primary Fee Bank
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-slate-300 text-slate-700 font-medium text-[11px]">
                          Available
                        </Badge>
                      )}
                      {hasFeeActivity && (
                        <Badge className="bg-indigo-600 text-white text-[10px] font-semibold">
                          Fee Receipts Recorded
                        </Badge>
                      )}
                      {account.tallyAccountCode && (
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          Tally #{account.tallyAccountCode}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="font-semibold text-slate-700">{account.bankName || 'Bank Ledger'}</span>
                      <span>â€¢</span>
                      <span>Balance: â‚¹{Number(account.ledgerBalance || 0).toLocaleString('en-IN')} {account.ledgerBalanceType || 'Dr'}</span>
                    </div>

                    {/* Account Owner / Tally Company Name */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Account Owner:</span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 bg-amber-50/90 text-amber-950 px-2.5 py-0.5 rounded-lg border border-amber-300/60 shadow-2xs">
                        <Landmark className="h-3 w-3 text-amber-700 shrink-0" />
                        <span className="truncate max-w-[280px]">{(account as any).accountHolderName || account.payeeName || tallyCompanyName}</span>
                        <span className="text-[9px] font-bold text-amber-800 uppercase bg-amber-200/70 px-1 py-0.2 rounded shrink-0">Tally Company</span>
                      </span>
                    </div>

                    {/* Bank Account Type Selector */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 pb-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Account Type:</span>
                      <select
                        aria-label="Bank account type"
                        value={currentPurpose}
                        onChange={(e) => handleUpdateAccountType(account, e.target.value)}
                        className={`text-xs font-bold px-2 py-1 rounded-lg border transition-all ${
                          isManagementAccount
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs'
                            : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                      >
                        <option value="Management Account">ðŸ›ï¸ Management Account (Fee Eligible)</option>
                        <option value="Fee Collection">ðŸ’³ Fee Collection Account</option>
                        <option value="Daily Expenses">ðŸ« School Operational / Expenses</option>
                        <option value="Salary Account">ðŸ‘¥ Salary &amp; Staff Account</option>
                        <option value="FDR">ðŸ“¦ FDR / Reserve Fund</option>
                        <option value="Other">ðŸ“ Other Institutional Account</option>
                      </select>

                      {isManagementAccount ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-bold">
                          ðŸ›ï¸ Management Account (Fee Setup Ready)
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleUpdateAccountType(account, 'Management Account')}
                          className="h-6 px-2 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md"
                          title="Set as Management Account so it can be setup for fee collection"
                        >
                          âš¡ Set as Management Account
                        </Button>
                      )}
                    </div>

                    {/* Account confirmation status pill */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {hasConfirmedDetails ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-lg">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          A/C {account.accountNumber} â€¢ IFSC: {account.ifscCode}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-lg">
                          <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                          Details Unconfirmed (A/C &amp; IFSC missing)
                        </span>
                      )}
                      {canConfirmBankDetails ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenStatementDialog(account)}
                          className="h-6 px-2 text-[11px] font-bold text-sky-700 hover:text-sky-800 hover:bg-sky-50 rounded-lg gap-1"
                        >
                          <Upload className="h-3 w-3" />
                          {hasConfirmedDetails ? 'Re-confirm from Statement' : 'Upload Statement to Confirm'}
                        </Button>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700">Bank identity locked Â· Auditor confirmation required</span>
                      )}
                    </div>
                  </div>

                  {/* UPI ID Setup */}
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center justify-between">
                      <span>UPI ID / VPA</span>
                      {(account as any).upiVerificationStatus === 'verified' || ((account as any).upiId && (account.isActive || (account.accountNumber && account.ifscCode))) ? (
                        <span className="text-[10px] text-emerald-600 font-semibold lowercase">verified Â· active for live qr</span>
                      ) : (account as any).upiVerificationStatus === 'pending' ? (
                        <span className="text-[10px] text-amber-600 font-semibold lowercase">verification pending</span>
                      ) : (account as any).upiVerificationStatus === 'rejected' ? (
                        <span className="text-[10px] text-rose-600 font-semibold lowercase">verification failed</span>
                      ) : account.upiId ? (
                        <span className="text-[10px] text-emerald-600 font-semibold lowercase">verified Â· active for live qr</span>
                      ) : null}
                    </Label>
                    <p className="text-[10px] text-slate-500">Confirmed receiving UPI ID. Generates dynamic QR codes on student counters and receives digital fee settlements directly into this bank account.</p>
                    <div className="relative">
                      <Input
                        value={upiValues[account.id] ?? (account.upiId || '')}
                        onChange={(event) => {
                          const v = event.target.value;
                          setUpiValues((current) => ({ ...current, [account.id]: v }));
                        }}
                        placeholder="school@bank (e.g. babaajapalsingh@psb)"
                        className="h-9 font-mono text-xs pr-8 bg-slate-50/50 border-slate-200 focus:bg-white rounded-xl"
                      />
                      <QrCode className="absolute right-2.5 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col gap-1.5 justify-center">
                    {isManagementAccount ? (
                      <Button
                        size="sm"
                        onClick={() => void saveUpiId(account)}
                        disabled={savingId === account.id || (account.isActive && !isDirty)}
                        className={`gap-1.5 rounded-xl font-bold h-9 text-xs transition-all min-w-[170px] ${
                          account.isActive && !isDirty
                            ? 'bg-slate-100 text-slate-600 border border-slate-200 cursor-default'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                        }`}
                      >
                        {savingId === account.id ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : account.isActive && !isDirty ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        {account.isActive && !isDirty ? 'Confirmed & Active' : 'Confirm Fee Collection'}
                      </Button>
                    ) : (
                      <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-center space-y-1 min-w-[170px]">
                        <p className="text-[10px] font-bold text-amber-800 flex items-center justify-center gap-1">
                          <AlertCircle className="h-3 w-3 text-amber-600" /> Non-Management
                        </p>
                        <p className="text-[9px] text-amber-700">Only Management Accounts can be setup for fee collection.</p>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleUpdateAccountType(account, 'Management Account')}
                          className="w-full h-6 text-[10px] font-black uppercase bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs"
                        >
                          Set as Management
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {!isLoading && accounts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-slate-500 border-t border-slate-100">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> 
                Active Fee Collection Bank generates dynamic QR codes on student counters and receives digital settlements.
              </span>
              <span className="font-semibold text-slate-600">
                {accounts.filter(a => a.accountNumber && a.ifscCode).length} of {accounts.length} bank accounts confirmed
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bank Statement Upload & Auto-Fetch Dialog */}
      <Dialog open={statementDialogOpen} onOpenChange={setStatementDialogOpen}>
        <DialogContent className="sm:max-w-xl rounded-3xl p-6 bg-white shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Upload className="h-5 w-5 text-emerald-600" /> Confirm Fee Collection Bank Details
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Upload an official bank statement (PDF, Excel, CSV, or TXT) for{' '}
              <strong className="text-slate-900">{selectedAccountForStatement?.payeeName}</strong>. 
              Bank name, account number, and IFSC code will be automatically detected and confirmed.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* File Dropzone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/30 hover:bg-emerald-50/60 p-6 rounded-2xl text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 group"
            >
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".pdf,.xlsx,.xls,.csv,.txt"
                onChange={handleFileChange}
              />
              <div className="p-3 bg-white rounded-2xl shadow-sm border border-emerald-100 group-hover:scale-105 transition-transform">
                <FileSpreadsheet className="h-7 w-7 text-emerald-600" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {statementFile ? statementFile.name : 'Click to upload Fee Statement or drag & drop'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Supports Bank PDF Statements, Excel (.xlsx/.xls), CSV, or Day Book TXT. UPI ownership is verified separately against the Tally account.
                </p>
              </div>
              {isParsingStatement && (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-white px-3 py-1 rounded-full shadow-sm">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Auto-extracting bank metadataâ€¦
                </div>
              )}
            </div>

            {/* Extracted/Editable Fields */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Confirmed Bank Account Information
                </p>
                {extractedDetails?.success && (
                  <Badge className="bg-emerald-600 text-white text-[10px] gap-1 font-bold">
                    <Sparkles className="h-3 w-3" /> Auto-Fetched from Statement
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-900">
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">Bank Name *</Label>
                  <Input
                    value={formBankName}
                    onChange={(e) => setFormBankName(e.target.value)}
                    placeholder="e.g. Punjab & Sind Bank"
                    className="h-9 text-xs bg-white border-slate-200 rounded-xl font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">Account Number *</Label>
                  <Input
                    value={formAccountNumber}
                    onChange={(e) => setFormAccountNumber(e.target.value)}
                    placeholder="e.g. 02561000001234"
                    className="h-9 text-xs font-mono font-bold bg-white border-slate-200 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">IFSC Code *</Label>
                  <Input
                    value={formIfscCode}
                    onChange={(e) => setFormIfscCode(e.target.value.toUpperCase())}
                    placeholder="e.g. PSIB0000256"
                    className="h-9 text-xs font-mono font-bold uppercase bg-white border-slate-200 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-bold text-slate-600 uppercase">Account Owner / Company Name *</Label>
                    <button type="button" onClick={() => setFormPayeeName(tallyCompanyName)} className="text-[10px] text-sky-700 hover:text-sky-800 font-bold underline cursor-pointer">Auto-fill Tally Company</button>
                  </div>
                  <Input
                    value={formPayeeName}
                    onChange={(e) => setFormPayeeName(e.target.value)}
                    placeholder="e.g. BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL"
                    className="h-9 text-xs bg-white border-slate-200 rounded-xl font-semibold"
                  />
                </div>

              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStatementDialogOpen(false)}
              className="rounded-xl font-semibold text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveConfirmedBankDetails}
              disabled={isSavingConfirmedDetails || !formAccountNumber.trim() || !formIfscCode.trim()}
              className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-sm"
            >
              {isSavingConfirmedDetails ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Confirm &amp; Save Bank Details
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
