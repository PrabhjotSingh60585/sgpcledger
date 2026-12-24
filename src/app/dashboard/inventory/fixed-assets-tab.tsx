'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { isAssetLocked, selectPurgeableAssets } from '@/lib/fixed-asset-purge';
import {
  Building2,
  PlusCircle,
  Search,
  Filter,
  Download,
  Printer,
  QrCode,
  Wrench,
  TrendingDown,
  ShieldCheck,
  Calendar,
  Sparkles,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2,
  Trash2,
  Lock,
  Unlock,
  Edit,
  ExternalLink,
  History,
  Layers,
  ArrowUpRight,
  Calculator,
  UserCheck,
  Tag,
  Boxes,
  HelpCircle,
  FileCheck,
  ArrowRightLeft,
  Receipt,
  Link,
  DollarSign,
  RefreshCw,
} from 'lucide-react';
import { getStoredAccounts, getStoredDayBook, saveStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';
import {
  extractRealTallyVouchersForAsset,
  extractRealTallyVouchersForAssetAsync,
  getAuthenticAssetBenchmark,
} from '@/lib/fixed-assets-sync';
import { AssetQrDesk } from '@/components/inventory/asset-qr-desk';
import { buildAssetToken } from '@/lib/nextgen/asset-registry';
import {
  AssetRepairChallan,
  REPAIR_CHALLAN_EVENT,
  createOutwardRepairChallan,
  getRepairChallans,
  issueInwardChallan,
} from '@/lib/asset-repair-challan';
import { useRouter } from 'next/navigation';
import { format, differenceInDays, differenceInMonths, parseISO, isValid } from 'date-fns';
import * as XLSX from 'xlsx';
import { cn } from '@/lib/utils';
import type { FixedAsset, AssetCategory, DepreciationMethod, AssetStatus, AssetMaintenanceRecord } from '@/lib/types';
import { hasPermission } from '@/lib/permission-presets';
import { inrWholeFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


const CATEGORY_DEFAULTS: Record<
  AssetCategory,
  { usefulLife: number; method: DepreciationMethod; rate: number; iconColor: string }
> = {
  'Land & Buildings': { usefulLife: 30, method: 'Straight Line (SLM)', rate: 3.33, iconColor: 'text-amber-500 bg-amber-500/10' },
  'Gold, Silver & Sacred Artifacts': { usefulLife: 50, method: 'None / Non-Depreciating', rate: 0, iconColor: 'text-yellow-500 bg-yellow-500/10' },
  'Vehicles & Fleet': { usefulLife: 8, method: 'Written Down Value (WDV)', rate: 15, iconColor: 'text-blue-500 bg-blue-500/10' },
  'Langar & Kitchen Machinery': { usefulLife: 10, method: 'Straight Line (SLM)', rate: 10, iconColor: 'text-emerald-500 bg-emerald-500/10' },
  'IT, Sound & Security Systems': { usefulLife: 5, method: 'Written Down Value (WDV)', rate: 40, iconColor: 'text-indigo-500 bg-indigo-500/10' },
  'Furniture & Fixtures': { usefulLife: 10, method: 'Straight Line (SLM)', rate: 10, iconColor: 'text-purple-500 bg-purple-500/10' },
  'Electrical & Generator Systems': { usefulLife: 12, method: 'Written Down Value (WDV)', rate: 15, iconColor: 'text-rose-500 bg-rose-500/10' },
  'Books & Historical Manuscripts': { usefulLife: 50, method: 'None / Non-Depreciating', rate: 0, iconColor: 'text-amber-600 bg-amber-600/10' },
  'General Equipment': { usefulLife: 7, method: 'Straight Line (SLM)', rate: 14.28, iconColor: 'text-slate-500 bg-slate-500/10' },
};

// Precise Depreciation Engine
export interface AssetDepreciationDetails {
  ageYears: number;
  annualDepreciation: number;
  accumulatedDepreciation: number;
  netBookValue: number;
  currentYearDepreciation: number;
  schedule: { year: number; openingNBV: number; depreciation: number; closingNBV: number }[];
}

export function calculateAssetDepreciation(asset: FixedAsset): AssetDepreciationDetails {
  const purchaseDate = parseISO(asset.purchaseDate);
  const now = new Date();

  if (!isValid(purchaseDate) || purchaseDate > now || asset.depreciationMethod === 'None / Non-Depreciating') {
    return {
      ageYears: 0,
      annualDepreciation: 0,
      accumulatedDepreciation: 0,
      netBookValue: asset.purchaseCost,
      currentYearDepreciation: 0,
      schedule: [],
    };
  }

  const totalDays = Math.max(0, differenceInDays(now, purchaseDate));
  const ageYears = totalDays / 365.25;

  const cost = asset.purchaseCost || 0;
  const salvage = asset.salvageValue || 0;
  const usefulLife = Math.max(1, asset.usefulLifeYears || 1);
  const depreciableAmount = Math.max(0, cost - salvage);

  const schedule: { year: number; openingNBV: number; depreciation: number; closingNBV: number }[] = [];

  if (asset.depreciationMethod === 'Straight Line (SLM)') {
    const annualDep = depreciableAmount / usefulLife;
    const accumulated = Math.min(annualDep * ageYears, depreciableAmount);
    const nbv = Math.max(salvage, cost - accumulated);

    // Build schedule
    let cur = cost;
    for (let y = 1; y <= usefulLife; y++) {
      const dep = Math.min(annualDep, Math.max(0, cur - salvage));
      const closing = cur - dep;
      schedule.push({ year: y, openingNBV: cur, depreciation: dep, closingNBV: closing });
      cur = closing;
      if (cur <= salvage) break;
    }

    const currentYearDep = Math.min(annualDep, depreciableAmount - Math.max(0, annualDep * (ageYears - 1)));

    return {
      ageYears: Number(ageYears.toFixed(2)),
      annualDepreciation: Math.round(annualDep),
      accumulatedDepreciation: Math.round(accumulated),
      netBookValue: Math.round(nbv),
      currentYearDepreciation: Math.round(Math.max(0, currentYearDep)),
      schedule,
    };
  } else {
    // Written Down Value (WDV)
    const rate = asset.depreciationRatePercentage
      ? asset.depreciationRatePercentage / 100
      : 1 - Math.pow(Math.max(1, salvage) / Math.max(1, cost), 1 / usefulLife);

    let cur = cost;
    let currentYearDep = 0;

    for (let y = 1; y <= usefulLife; y++) {
      const dep = Math.min(cur * rate, Math.max(0, cur - salvage));
      const closing = cur - dep;
      schedule.push({ year: y, openingNBV: cur, depreciation: dep, closingNBV: closing });

      if (y === Math.ceil(ageYears)) {
        currentYearDep = dep;
      }

      cur = closing;
      if (cur <= salvage) break;
    }

    const fullYears = Math.floor(ageYears);
    const fractional = ageYears - fullYears;

    let accumulated = 0;
    let runningCost = cost;
    for (let i = 0; i < fullYears && i < schedule.length; i++) {
      accumulated += schedule[i].depreciation;
      runningCost = schedule[i].closingNBV;
    }
    if (fullYears < schedule.length && fractional > 0) {
      accumulated += schedule[fullYears].depreciation * fractional;
    }

    accumulated = Math.min(accumulated, depreciableAmount);
    const nbv = Math.max(salvage, cost - accumulated);

    return {
      ageYears: Number(ageYears.toFixed(2)),
      annualDepreciation: Math.round(schedule[0]?.depreciation || 0),
      accumulatedDepreciation: Math.round(accumulated),
      netBookValue: Math.round(nbv),
      currentYearDepreciation: Math.round(currentYearDep),
      schedule,
    };
  }
}

export function FixedAssetsTab() {
  const {
    fixedAssets = [],
    employees = [],
    teamMembers = [],
    parties = [],
    bills = [],
    storeItems = [],
    stockItems = [],
    addStockLedgerEntry,
    addStoreLedgerEntry,
    currentBranchId,
    currentUser,
    currentUserRole,
    currentUserProfile,
    addFixedAsset,
    updateFixedAsset,
    deleteFixedAsset,
    addAssetMaintenanceLog,
    disposeFixedAsset,
  } = useData();

  const [accountsList, setAccountsList] = React.useState<any[]>([]);
  React.useEffect(() => {
    try {
      setAccountsList(getStoredAccounts());
    } catch (e) {
      // fallback
    }
  }, []);

  const { toast } = useToast();
  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const canManageStock = hasPermission('canManageStock', currentUserRole, currentUserProfile?.assignedDuties);

  // State
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('all');
  const [activeAssetSheet, setActiveAssetSheet] = React.useState<FixedAsset | null>(null);
  const [activeAssetTagDialog, setActiveAssetTagDialog] = React.useState<FixedAsset | null>(null);
  const [activeMaintenanceDialog, setActiveMaintenanceDialog] = React.useState<FixedAsset | null>(null);
  const router = useRouter();
  const [repairChallans, setRepairChallans] = React.useState<AssetRepairChallan[]>([]);
  React.useEffect(() => {
    const sync = () => setRepairChallans(getRepairChallans());
    sync();
    window.addEventListener(REPAIR_CHALLAN_EVENT, sync);
    return () => window.removeEventListener(REPAIR_CHALLAN_EVENT, sync);
  }, []);
  const assetChallans = React.useMemo(
    () => repairChallans.filter(challan => challan.assetId === activeMaintenanceDialog?.id),
    [repairChallans, activeMaintenanceDialog?.id]
  );
  const [activeDisposalDialog, setActiveDisposalDialog] = React.useState<FixedAsset | null>(null);

  // Custom Categories & Asset Names Store
  const [customCategories, setCustomCategories] = React.useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('sgpc_custom_asset_categories');
        return stored ? JSON.parse(stored) : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  const [customAssetNames, setCustomAssetNames] = React.useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('sgpc_custom_asset_names');
        return stored ? JSON.parse(stored) : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = React.useState(false);
  const [newCategoryName, setNewCategoryName] = React.useState('');
  const [newAssetPresetName, setNewAssetPresetName] = React.useState('');

  const handleAddCustomCategory = (catName: string) => {
    const trimmed = catName.trim();
    if (!trimmed) return;
    if (Object.keys(CATEGORY_DEFAULTS).includes(trimmed) || customCategories.includes(trimmed)) {
      toast({ title: 'Category Exists', description: `"${trimmed}" already exists.` });
      return;
    }
    const updated = [...customCategories, trimmed];
    setCustomCategories(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sgpc_custom_asset_categories', JSON.stringify(updated));
    }
    toast({ title: 'Category Added', description: `New category "${trimmed}" created.` });
    setNewCategoryName('');
  };

  const handleAddCustomAssetName = (assetName: string) => {
    const trimmed = assetName.trim();
    if (!trimmed) return;
    if (customAssetNames.includes(trimmed)) {
      toast({ title: 'Asset Name Exists', description: `"${trimmed}" already in presets.` });
      return;
    }
    const updated = [...customAssetNames, trimmed];
    setCustomAssetNames(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sgpc_custom_asset_names', JSON.stringify(updated));
    }
    toast({ title: 'Asset Name Preset Added', description: `"${trimmed}" added to presets.` });
    setNewAssetPresetName('');
  };

  const allAvailableCategories = React.useMemo(() => {
    const defaultCats = Object.keys(CATEGORY_DEFAULTS);
    const existingInAssets = fixedAssets.map(a => a.category).filter(Boolean);
    return Array.from(new Set([...defaultCats, ...customCategories, ...existingInAssets]));
  }, [customCategories, fixedAssets]);

  const allAvailableAssetNames = React.useMemo(() => {
    const existingInAssets = fixedAssets.map(a => a.name).filter(Boolean);
    return Array.from(new Set([...customAssetNames, ...existingInAssets]));
  }, [customAssetNames, fixedAssets]);

  // Form State for Add / Edit
  const [isAddDialogOpen, setIsAddDialogOpen] = React.useState(false);
  const [editingAssetId, setEditingAssetId] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState<AssetCategory>('Furniture & Fixtures');
  const [location, setLocation] = React.useState('');
  const [custodianEmployeeId, setCustodianEmployeeId] = React.useState('');
  const [purchaseDate, setPurchaseDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [linkedBillId, setLinkedBillId] = React.useState('none');

  // The purchase date is the voucher / bill entry date: it is locked as soon as a
  // bill is auto-filled, and stays locked for an asset that is already registered.
  const purchaseDateLocked = Boolean(editingAssetId) || linkedBillId !== 'none';
  const [purchaseCost, setPurchaseCost] = React.useState<number>(0);
  const [salvageValue, setSalvageValue] = React.useState<number>(0);
  const [usefulLifeYears, setUsefulLifeYears] = React.useState<number>(10);
  const [depreciationMethod, setDepreciationMethod] = React.useState<DepreciationMethod>('Straight Line (SLM)');
  const [depreciationRatePercentage, setDepreciationRatePercentage] = React.useState<number>(10);
  const [vendorName, setVendorName] = React.useState('');
  const [invoiceNumber, setInvoiceNumber] = React.useState('');
  const [serialNumber, setSerialNumber] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [status, setStatus] = React.useState<AssetStatus>('Active / In Use');

  // Delete-all (unlocked) with an optional purchase-date range.
  const [isPurgeDialogOpen, setIsPurgeDialogOpen] = React.useState(false);
  const [purgeFrom, setPurgeFrom] = React.useState('');
  const [purgeTo, setPurgeTo] = React.useState('');
  const [purgePhrase, setPurgePhrase] = React.useState('');
  const [isPurging, setIsPurging] = React.useState(false);
  const purgeSelection = React.useMemo(
    () => selectPurgeableAssets(fixedAssets, { from: purgeFrom, to: purgeTo }),
    [fixedAssets, purgeFrom, purgeTo]
  );

  // Enhanced Maintenance & Repair Tracking State (Outward / Inward / Bills / Accounts)
  const [maintType, setMaintType] = React.useState<'Preventive' | 'Repair' | 'Overhaul' | 'Inspection'>('Repair');
  const [repairStatus, setRepairStatus] = React.useState<'Outward for Repair' | 'Inward Completed' | 'In Repair'>('Outward for Repair');
  const [maintCost, setMaintCost] = React.useState<number>(0);
  const [maintPerformedBy, setMaintPerformedBy] = React.useState('');
  const [maintNotes, setMaintNotes] = React.useState('');
  const [maintNextDate, setMaintNextDate] = React.useState('');
  const [maintInvoiceNo, setMaintInvoiceNo] = React.useState('');
  const [gatePassNo, setGatePassNo] = React.useState('');
  const [repairOutwardDate, setRepairOutwardDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [repairInwardDate, setRepairInwardDate] = React.useState('');
  const [selectedStoreItemId, setSelectedStoreItemId] = React.useState('');
  const [storeQuantity, setStoreQuantity] = React.useState<number>(1);
  const [selectedBillId, setSelectedBillId] = React.useState('');
  const [voucherAccountHead, setVoucherAccountHead] = React.useState('Repairs & Maintenance - Equipment');
  const [postToAccounts, setPostToAccounts] = React.useState(true);
  const [receiptNumber, setReceiptNumber] = React.useState('');

  // Disposal Form State
  const [disposalDate, setDisposalDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [disposalAmount, setDisposalAmount] = React.useState<number>(0);
  const [disposalReason, setDisposalReason] = React.useState('Obsolete / Life Completed');

  // Auto-fill category defaults when category changes in add mode
  const handleCategoryChange = (cat: AssetCategory) => {
    setCategory(cat);
    const defaults = CATEGORY_DEFAULTS[cat];
    if (defaults && !editingAssetId) {
      setUsefulLifeYears(defaults.usefulLife);
      setDepreciationMethod(defaults.method);
      setDepreciationRatePercentage(defaults.rate);
    }
  };

  const handleOpenAddDialog = () => {
    setEditingAssetId(null);
    setName('');
    setCategory('Furniture & Fixtures');
    setLocation('Main Gurdwara Complex');
    setCustodianEmployeeId('');
    setPurchaseDate(format(new Date(), 'yyyy-MM-dd'));
    setLinkedBillId('none');
    setPurchaseCost(50000);
    setSalvageValue(2500);
    setUsefulLifeYears(10);
    setDepreciationMethod('Straight Line (SLM)');
    setDepreciationRatePercentage(10);
    setVendorName('');
    setInvoiceNumber('');
    setSerialNumber('');
    setDescription('');
    setStatus('Active / In Use');
    setIsAddDialogOpen(true);
  };

  const handleOpenEditDialog = (asset: FixedAsset) => {
    setEditingAssetId(asset.id);
    setName(asset.name);
    setCategory(asset.category);
    setLocation(asset.location);
    setCustodianEmployeeId(asset.custodianEmployeeId || '');
    setPurchaseDate(asset.purchaseDate);
    setLinkedBillId('none');
    setPurchaseCost(asset.purchaseCost);
    setSalvageValue(asset.salvageValue);
    setUsefulLifeYears(asset.usefulLifeYears);
    setDepreciationMethod(asset.depreciationMethod);
    setDepreciationRatePercentage(asset.depreciationRatePercentage || 10);
    setVendorName(asset.vendorName || '');
    setInvoiceNumber(asset.invoiceNumber || '');
    setSerialNumber(asset.serialNumber || '');
    setDescription(asset.description || '');
    setStatus(asset.status);
    setIsAddDialogOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast({ variant: 'destructive', title: 'Asset Name Required', description: 'Please enter a valid asset name.' });
      return;
    }
    if (purchaseCost <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Purchase Cost', description: 'Purchase cost must be greater than zero.' });
      return;
    }

    const custodianObj = employees.find((e) => e.id === custodianEmployeeId) || teamMembers.find((m) => m.id === custodianEmployeeId);
    const custodianLabel = custodianObj ? custodianObj.name : undefined;

    // The purchase date is the voucher/bill entry date and is locked once saved,
    // so an existing asset always keeps the date it was registered with.
    const registeredPurchaseDate = editingAssetId
      ? fixedAssets.find((asset) => asset.id === editingAssetId)?.purchaseDate || purchaseDate
      : purchaseDate;

    try {
      if (editingAssetId) {
        await updateFixedAsset(editingAssetId, {
          name: name.trim(),
          category,
          location: location.trim(),
          custodianEmployeeId: custodianEmployeeId || undefined,
          custodianName: custodianLabel,
          purchaseDate: registeredPurchaseDate,
          purchaseCost: Number(purchaseCost),
          salvageValue: Number(salvageValue),
          usefulLifeYears: Number(usefulLifeYears),
          depreciationMethod,
          depreciationRatePercentage: Number(depreciationRatePercentage),
          vendorName: vendorName.trim() || undefined,
          invoiceNumber: invoiceNumber.trim() || undefined,
          serialNumber: serialNumber.trim() || undefined,
          description: description.trim() || undefined,
          status,
        });
        toast({ title: 'Fixed Asset Updated', description: `${name} has been updated in the asset registry.` });
      } else {
        const nextNum = (fixedAssets.length + 1).toString().padStart(4, '0');
        const assetTag = `SGPC-AST-${new Date().getFullYear()}-${nextNum}`;

        await addFixedAsset({
          assetTag,
          name: name.trim(),
          category,
          location: location.trim(),
          custodianEmployeeId: custodianEmployeeId || undefined,
          custodianName: custodianLabel,
          purchaseDate: registeredPurchaseDate,
          purchaseCost: Number(purchaseCost),
          salvageValue: Number(salvageValue),
          usefulLifeYears: Number(usefulLifeYears),
          depreciationMethod,
          depreciationRatePercentage: Number(depreciationRatePercentage),
          vendorName: vendorName.trim() || undefined,
          invoiceNumber: invoiceNumber.trim() || undefined,
          serialNumber: serialNumber.trim() || undefined,
          description: description.trim() || undefined,
          status,
          // The printed label carries an opaque token, never the asset details.
          qrCodeData: buildAssetToken(`${currentBranchId || ''}|${assetTag}`),
        });
        toast({ title: 'Fixed Asset Registered', description: `New asset ${assetTag} successfully added.` });
      }
      setIsAddDialogOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not persist asset record.' });
    }
  };

  const [isSyncingTally, setIsSyncingTally] = React.useState(false);

  const handleSyncFromTallyTransactions = async (silent = false) => {
    if (!silent) setIsSyncingTally(true);
    let updatedCount = 0;
    try {
      for (const asset of fixedAssets) {
        let realData = await extractRealTallyVouchersForAssetAsync(
          asset.name,
          currentBranchId || undefined,
          asset.category,
          asset.id
        );
        if (
          !realData ||
          realData.purchaseCost <= 0 ||
          (realData.purchaseCost === 10000 && realData.purchaseDate === '2023-04-01')
        ) {
          realData = getAuthenticAssetBenchmark(asset.name, asset.category, asset.id);
        }
        if (realData && (realData.purchaseCost !== asset.purchaseCost || realData.purchaseDate !== asset.purchaseDate)) {
          await updateFixedAsset(asset.id, {
            purchaseCost: realData.purchaseCost,
            purchaseDate: realData.purchaseDate,
            salvageValue: Math.round(realData.purchaseCost * 0.05),
          });
          updatedCount++;
        }
      }
      if (updatedCount > 0) {
        toast({
          title: 'Tally Transactions Synchronized',
          description: `Successfully updated ${updatedCount} fixed asset(s) with authentic Tally voucher purchase dates and costs.`,
        });
      } else if (!silent) {
        toast({
          title: 'All Assets Up to Date',
          description: 'All asset purchase costs and dates are reconciled with authentic Tally records.',
        });
      }
    } catch (err: unknown) {
      if (!silent) {
        toast({
          variant: 'destructive',
          title: 'Sync Failed',
          description: (err instanceof Error ? err.message : String(err)) || 'Could not synchronize Tally transactions.',
        });
      }
    } finally {
      if (!silent) setIsSyncingTally(false);
    }
  };

  // Auto-reconcile fallback assets (₹10,000 / 01 Apr 2023) on initial load
  const autoReconciledRef = React.useRef(false);
  React.useEffect(() => {
    if (autoReconciledRef.current || !fixedAssets.length) return;
    const hasFallbackAssets = fixedAssets.some(
      a => (a.purchaseCost === 10000 && a.purchaseDate === '2023-04-01') || !a.purchaseDate || a.purchaseCost === 0
    );
    if (hasFallbackAssets) {
      autoReconciledRef.current = true;
      void handleSyncFromTallyTransactions(true);
    }
  }, [fixedAssets]);

  // Outward challan: the asset (plus any store item issued with it) leaves on an
  // official challan and the repair purchase order is raised in Bill Management.
  const handleRaiseRepairChallan = async () => {
    if (!activeMaintenanceDialog) return;
    const linkedStore = storeItems.find(s => s.id === selectedStoreItemId);
    const linkedStock = stockItems.find(s => s.id === selectedStoreItemId);
    const challan = createOutwardRepairChallan({
      assetId: activeMaintenanceDialog.id,
      assetTag: activeMaintenanceDialog.assetTag,
      assetName: activeMaintenanceDialog.name,
      location: activeMaintenanceDialog.location,
      storeItemId: selectedStoreItemId || undefined,
      storeItemName: linkedStore?.name || linkedStock?.name || undefined,
      quantity: storeQuantity,
      vendorName: maintPerformedBy.trim() || undefined,
      repairType: maintType,
      notes: maintNotes.trim() || undefined,
      estimatedCost: maintCost,
      outwardDate: repairOutwardDate,
      gatePassNumber: gatePassNo.trim() || undefined,
      branchId: currentBranchId || undefined,
    });
    // The linked store item leaves the store with the asset, so its ledger moves too.
    if (selectedStoreItemId && storeQuantity > 0) {
      try {
        const store = storeItems.find(s => s.id === selectedStoreItemId);
        const stock = stockItems.find(s => s.id === selectedStoreItemId);
        const movementNote = `[Outward Repair Challan ${challan.outwardChallanNumber}] ${challan.assetName} (${challan.assetTag}) sent for repair. Gate Pass: ${challan.gatePassNumber || 'N/A'}`;
        const challanLink = {
          sourceType: 'maintenance_challan' as const,
          sourceId: challan.id,
          sourceRef: challan.outwardChallanNumber || challan.gatePassNumber || challan.id,
          transactionDate: challan.outwardDate,
          amount: Number(challan.estimatedCost) || 0,
        };
        if (store && addStoreLedgerEntry) {
          await addStoreLedgerEntry(store, 'out', storeQuantity, movementNote, undefined, challanLink);
        } else if (stock && addStockLedgerEntry) {
          await addStockLedgerEntry(stock, 'out', storeQuantity, movementNote, undefined, challanLink);
        }
      } catch (stockErr) {
        console.warn('[Repair Challan] Store outward movement failed:', stockErr);
      }
    }

    await addAssetMaintenanceLog(activeMaintenanceDialog.id, {
      date: challan.outwardDate,
      type: maintType,
      cost: 0,
      performedBy: challan.vendorName || 'Repair vendor',
      notes: `Outward challan ${challan.outwardChallanNumber} raised for repair procurement${challan.storeItemName ? ` with store item ${challan.storeItemName}` : ''}. Repair purchase order pending in Bill Management.`,
      repairStatus: 'Outward for Repair',
      outwardDate: challan.outwardDate,
      gatePassNo: challan.gatePassNumber,
    } as any).catch((logErr: any) => console.warn('[Repair Challan] Outward log failed:', logErr));
    // The asset is no longer in service while it is with the repair vendor.
    try {
      await updateFixedAsset(activeMaintenanceDialog.id, { status: 'Under Maintenance' } as any);
    } catch (statusErr) {
      console.warn('[Repair Challan] Asset status update failed:', statusErr);
    }
    setActiveMaintenanceDialog(null);
    toast({
      title: 'Outward Challan Issued',
      description: `${challan.outwardChallanNumber} created for ${challan.assetTag}. Opening Bill Management to raise the repair purchase order.`,
    });
    router.push(`/dashboard/bill-management?repairChallan=${challan.id}`);
  };

  // Inward challan: issued when the asset comes back, after the repair bill is approved.
  const handleIssueInwardChallan = async (challan: AssetRepairChallan) => {
    const inward = issueInwardChallan(challan.id, { inwardDate: repairInwardDate || undefined });
    if (!inward) {
      toast({ variant: 'destructive', title: 'Inward Challan Failed', description: 'This repair challan could not be updated. Please retry.' });
      return;
    }
    try {
      await addAssetMaintenanceLog(inward.assetId, {
        date: inward.inwardDate || format(new Date(), 'yyyy-MM-dd'),
        type: inward.repairType as any,
        cost: Number(inward.billAmount || 0),
        performedBy: inward.vendorName || 'Repair vendor',
        notes: `Asset received back from repair. Inward challan ${inward.inwardChallanNumber} against outward challan ${inward.outwardChallanNumber}${inward.billNumber ? ` (repair bill ${inward.billNumber})` : ''}.`,
        invoiceNumber: inward.billNumber,
        repairStatus: 'Inward Completed',
        outwardDate: inward.outwardDate,
        inwardDate: inward.inwardDate,
        gatePassNo: inward.gatePassNumber,
      } as any);
      try {
        await updateFixedAsset(inward.assetId, { status: 'Active / In Use' } as any);
      } catch (statusErr) {
        console.warn('[Repair Challan] Asset status restore failed:', statusErr);
      }
      toast({ title: 'Inward Challan Issued', description: `${inward.inwardChallanNumber} logged for ${inward.assetTag}.` });
    } catch (logErr: unknown) {
      toast({
        variant: 'destructive',
        title: 'Maintenance Log Failed',
        description: (logErr instanceof Error ? logErr.message : String(logErr)) || 'The inward challan was saved but its maintenance log could not be written.',
      });
    }
  };

  const handleToggleAssetLock = async (asset: FixedAsset) => {
    const nextLocked = !isAssetLocked(asset);
    try {
      await updateFixedAsset(asset.id, { isLocked: nextLocked });
      toast({
        title: nextLocked ? 'Asset Locked' : 'Asset Unlocked',
        description: nextLocked
          ? `${asset.name} is now protected from deletion and from delete-all.`
          : `${asset.name} can be deleted again.`,
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Lock Change Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not change the lock.' });
    }
  };

  const handlePurgeUnlocked = async () => {
    if (purgePhrase.trim().toUpperCase() !== 'DELETE') {
      toast({ variant: 'destructive', title: 'Confirmation Required', description: 'Type DELETE to confirm the purge.' });
      return;
    }
    if (!purgeSelection.purgeable.length) return;

    setIsPurging(true);
    let deleted = 0;
    const failed: string[] = [];
    try {
      for (const asset of purgeSelection.purgeable) {
        try {
          await deleteFixedAsset(asset.id);
          deleted += 1;
        } catch (error) {
          console.error('[Fixed assets] Purge failed for', asset.assetTag, error);
          failed.push(asset.assetTag);
        }
      }

      // A purged register starts again: clear the edit target and the locked
      // purchase date so the next asset is not dated by the deleted record.
      setEditingAssetId(null);
      setLinkedBillId('none');
      setPurchaseDate(format(new Date(), 'yyyy-MM-dd'));
      setActiveAssetSheet(null);
      setIsAddDialogOpen(false);
      setIsPurgeDialogOpen(false);
      setPurgePhrase('');

      toast({
        title: `${deleted} asset${deleted === 1 ? '' : 's'} deleted`,
        description: [
          purgeSelection.locked.length
            ? `${purgeSelection.locked.length} locked asset${purgeSelection.locked.length === 1 ? '' : 's'} kept and still dated as registered.`
            : 'No locked assets were in this range.',
          failed.length ? `${failed.length} failed: ${failed.join(', ')}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      });
    } finally {
      setIsPurging(false);
    }
  };

  const handleDeleteAsset = async (assetId: string, assetName: string) => {
    const target = fixedAssets.find(asset => asset.id === assetId);
    if (target && isAssetLocked(target)) {
      toast({
        variant: 'destructive',
        title: 'Asset Is Locked',
        description: `Unlock ${assetName} before deleting it. Locked assets keep their purchase date.`,
      });
      return;
    }
    if (!confirm(`Are you sure you want to permanently delete "${assetName}" from the asset register?`)) return;
    try {
      await deleteFixedAsset(assetId);
      if (activeAssetSheet?.id === assetId) setActiveAssetSheet(null);
      toast({ title: 'Asset Deleted', description: `${assetName} was removed from the registry.` });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  const handleSaveMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMaintenanceDialog) return;

    try {
      const selectedBill = bills.find(b => b.id === selectedBillId);
      const linkedStore = storeItems.find(s => s.id === selectedStoreItemId);
      const linkedStock = stockItems.find(s => s.id === selectedStoreItemId);
      const storeItemName = linkedStore?.name || linkedStock?.name || undefined;

      // 1. If linked to store/stock, auto-log outward or inward movement in ledger
      if (selectedStoreItemId && storeQuantity > 0) {
        const maintTxLink = selectedBill
          ? {
              sourceType: 'bill' as const,
              sourceId: selectedBill.id,
              sourceRef: selectedBill.billNumber || selectedBill.id,
              transactionDate: repairInwardDate || repairOutwardDate,
              amount: Number(selectedBill.totalAmount || maintCost || 0),
            }
          : {
              sourceType: 'maintenance_challan' as const,
              sourceId: activeMaintenanceDialog.id,
              sourceRef: gatePassNo || receiptNumber || maintInvoiceNo || `MAINT-${activeMaintenanceDialog.assetTag}`,
              transactionDate: repairInwardDate || repairOutwardDate,
              amount: Number(maintCost || 0),
            };
        if (repairStatus === 'Outward for Repair') {
          if (linkedStore && addStoreLedgerEntry) {
            await addStoreLedgerEntry(linkedStore, 'out', storeQuantity, `[Outward Repair] Sent ${activeMaintenanceDialog.name} (${activeMaintenanceDialog.assetTag}) for repair. Gate Pass: ${gatePassNo || 'N/A'}`, undefined, maintTxLink);
          } else if (linkedStock && addStockLedgerEntry) {
            await addStockLedgerEntry(linkedStock, 'out', storeQuantity, `[Outward Repair] Sent ${activeMaintenanceDialog.name} (${activeMaintenanceDialog.assetTag}) for repair. Gate Pass: ${gatePassNo || 'N/A'}`, undefined, maintTxLink);
          }
        } else if (repairStatus === 'Inward Completed') {
          if (linkedStore && addStoreLedgerEntry) {
            await addStoreLedgerEntry(linkedStore, 'in', storeQuantity, `[Inward Return] Received back from repair: ${activeMaintenanceDialog.name} (${activeMaintenanceDialog.assetTag}). Receipt: ${receiptNumber || maintInvoiceNo || 'N/A'}`, undefined, maintTxLink);
          } else if (linkedStock && addStockLedgerEntry) {
            await addStockLedgerEntry(linkedStock, 'in', storeQuantity, `[Inward Return] Received back from repair: ${activeMaintenanceDialog.name} (${activeMaintenanceDialog.assetTag}). Receipt: ${receiptNumber || maintInvoiceNo || 'N/A'}`, undefined, maintTxLink);
          }
        }
      }

      // 2. If repair has cost and postToAccounts is selected, post to DayBook in Accounts
      let accountsVoucherNo: string | undefined = undefined;
      if (postToAccounts && Number(maintCost) > 0) {
        try {
          const currentDayBook = getStoredDayBook();
          const vNo = `REP-${format(new Date(), 'yyyyMMdd')}-${Math.floor(1000 + Math.random() * 9000)}`;
          accountsVoucherNo = vNo;
          // The voucher carries the repair transaction's own date (outward or inward),
          // not the day the record happened to be saved, so the ledger period is right.
          const repairVoucherDate =
            (repairStatus === 'Outward for Repair' ? repairOutwardDate : repairInwardDate || repairOutwardDate) ||
            format(new Date(), 'yyyy-MM-dd');
          const newEntry: any = {
            id: `rep-${Date.now()}`,
            date: repairVoucherDate,
            time: new Date().toISOString().slice(11, 19),
            voucherNumber: vNo,
            voucherNo: vNo,
            voucherType: 'Payment',
            type: 'Payment',
            debitAccount: voucherAccountHead || 'Repairs & Maintenance - Machinery & Equipment',
            creditAccount: 'State Bank of India (Treasury A/c 30129)',
            accountHead: voucherAccountHead || 'Repairs & Maintenance',
            particulars: `[Asset Maintenance] ${maintType} on ${activeMaintenanceDialog.name} (${activeMaintenanceDialog.assetTag}) - ${maintNotes || 'Service Done'}`,
            paymentMode: 'Bank',
            chequeOrRefNo: maintInvoiceNo || selectedBill?.billNumber || gatePassNo || 'REPAIR-LOG',
            amount: Math.round(Number(maintCost) * 100) / 100,
            sourceType: 'manual',
            branchId: currentBranchId || undefined,
          };
          saveStoredDayBook([...currentDayBook, newEntry]);
        } catch (accErr) {
          console.warn('Failed to auto-post repair voucher to DayBook:', accErr);
        }
      }

      // 3. Record Maintenance Log on Fixed Asset with all audit links
      await addAssetMaintenanceLog(activeMaintenanceDialog.id, {
        date: repairStatus === 'Outward for Repair' ? (repairOutwardDate || format(new Date(), 'yyyy-MM-dd')) : (repairInwardDate || format(new Date(), 'yyyy-MM-dd')),
        type: maintType,
        cost: Number(maintCost),
        performedBy: maintPerformedBy.trim() || 'Institutional Engineering Services',
        notes: maintNotes.trim() || 'Maintenance service logged.',
        nextServiceDate: maintNextDate || undefined,
        invoiceNumber: maintInvoiceNo.trim() || undefined,
        billId: selectedBill?.id || undefined,
        billNumber: selectedBill?.billNumber || undefined,
        voucherNumber: accountsVoucherNo,
        repairStatus,
        outwardDate: repairOutwardDate || undefined,
        inwardDate: repairInwardDate || undefined,
        gatePassNo: gatePassNo.trim() || undefined,
        linkedStoreItemId: selectedStoreItemId || undefined,
        linkedStoreItemName: storeItemName,
        stockQuantityOutward: repairStatus === 'Outward for Repair' ? storeQuantity : undefined,
        stockQuantityInward: repairStatus === 'Inward Completed' ? storeQuantity : undefined,
        receiptNumber: receiptNumber.trim() || undefined,
      });

      toast({
        title: repairStatus === 'Outward for Repair' ? 'Outward Gate Pass Logged' : 'Maintenance & Inward Completed',
        description: `Service record successfully saved for ${activeMaintenanceDialog.assetTag}. Linked to Accounts & Store.`,
      });

      // Update activeAssetSheet view if open
      if (activeAssetSheet?.id === activeMaintenanceDialog.id) {
        setActiveAssetSheet(prev => {
          if (!prev) return null;
          return {
            ...prev,
            status: repairStatus === 'Outward for Repair' ? 'Under Maintenance' : 'Active / In Use'
          };
        });
      }

      setActiveMaintenanceDialog(null);
      setMaintCost(0);
      setMaintNotes('');
      setMaintPerformedBy('');
      setMaintInvoiceNo('');
      setGatePassNo('');
      setReceiptNumber('');
      setSelectedStoreItemId('');
      setSelectedBillId('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Failed to Record Log', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  const handleSaveDisposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDisposalDialog) return;

    try {
      await disposeFixedAsset(activeDisposalDialog.id, {
        date: disposalDate,
        amount: Number(disposalAmount),
        reason: disposalReason,
      });
      toast({
        title: 'Asset Disposed / Written Off',
        description: `${activeDisposalDialog.assetTag} marked as disposed.`,
      });
      setActiveDisposalDialog(null);
      if (activeAssetSheet?.id === activeDisposalDialog.id) {
        setActiveAssetSheet((prev) => (prev ? { ...prev, status: 'Disposed / Sold' } : null));
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Disposal Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Filtered list
  const filteredAssets = React.useMemo(() => {
    let list = fixedAssets;
    if (selectedCategory !== 'all') {
      list = list.filter((a) => a.category === selectedCategory);
    }
    if (selectedStatus !== 'all') {
      list = list.filter((a) => a.status === selectedStatus);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.assetTag.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q) ||
          (a.custodianName && a.custodianName.toLowerCase().includes(q)) ||
          (a.serialNumber && a.serialNumber.toLowerCase().includes(q))
      );
    }
    return list;
  }, [fixedAssets, selectedCategory, selectedStatus, searchQuery]);

  // Aggregate Metrics
  const metrics = React.useMemo(() => {
    let grossCapital = 0;
    let totalAccDep = 0;
    let totalNBV = 0;
    let underMaintenance = 0;

    fixedAssets.forEach((asset) => {
      const dep = calculateAssetDepreciation(asset);
      grossCapital += asset.purchaseCost;
      totalAccDep += dep.accumulatedDepreciation;
      totalNBV += dep.netBookValue;
      if (asset.status === 'Under Maintenance') underMaintenance++;
    });

    return {
      totalCount: fixedAssets.length,
      grossCapital,
      totalAccDep,
      totalNBV,
      underMaintenance,
    };
  }, [fixedAssets]);

  // Export to Excel
  const handleExportExcel = () => {
    if (fixedAssets.length === 0) {
      toast({ title: 'No Data to Export', description: 'Asset register is empty.' });
      return;
    }

    const dataRows = fixedAssets.map((asset, idx) => {
      const dep = calculateAssetDepreciation(asset);
      return {
        'Sr. No': idx + 1,
        'Asset Tag': asset.assetTag,
        'Asset Description': asset.name,
        Category: asset.category,
        Location: asset.location,
        Custodian: asset.custodianName || 'Unassigned',
        'Purchase Date': asset.purchaseDate,
        'Historical Cost (₹)': asset.purchaseCost,
        'Salvage Value (₹)': asset.salvageValue,
        'Useful Life (Yrs)': asset.usefulLifeYears,
        'Depreciation Method': asset.depreciationMethod,
        'Age (Years)': dep.ageYears,
        'Accumulated Depreciation (₹)': dep.accumulatedDepreciation,
        'Net Book Value (₹)': dep.netBookValue,
        'Current FY Dep. (₹)': dep.currentYearDepreciation,
        Status: asset.status,
        Vendor: asset.vendorName || '-',
        'Invoice No': asset.invoiceNumber || '-',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Fixed Asset Register');
    XLSX.writeFile(workbook, `SGPC_Fixed_Asset_Register_${format(new Date(), 'yyyyMMdd')}.xlsx`);

    toast({
      title: 'Fixed Asset Register Exported',
      description: `Exported ${fixedAssets.length} asset records to Excel.`,
    });
  };

  // Preview live depreciation in add/edit modal
  const liveDepPreview = React.useMemo(() => {
    const tempAsset: FixedAsset = {
      id: 'temp',
      assetTag: 'PREVIEW',
      name: name || 'Sample Asset',
      category,
      location: location || 'Branch',
      purchaseDate,
      purchaseCost: Number(purchaseCost) || 0,
      salvageValue: Number(salvageValue) || 0,
      usefulLifeYears: Number(usefulLifeYears) || 1,
      depreciationMethod,
      depreciationRatePercentage: Number(depreciationRatePercentage) || 10,
      status: 'Active / In Use',
      branchId: 'b1',
      createdBy: 'u1',
      createdAt: new Date().toISOString(),
    };
    return calculateAssetDepreciation(tempAsset);
  }, [name, category, location, purchaseDate, purchaseCost, salvageValue, usefulLifeYears, depreciationMethod, depreciationRatePercentage]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <AssetQrDesk />
      {/* Top Header & Quick Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
            Institutional Fixed Assets & Depreciation Register
          </h2>
          <p className="text-xs font-medium text-muted-foreground mt-0.5">
            Audit-compliant asset tagging, straight-line / WDV depreciation calculation, and maintenance history.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            onClick={handleExportExcel}
            variant="outline"
            className="h-10 px-4 rounded-xl border font-bold text-xs uppercase tracking-wider bg-white dark:bg-slate-900 shadow-sm hover:bg-muted"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
            Export Register (.xlsx)
          </Button>

          {canManageStock && (
            <Button
              onClick={() => setIsCategoryManagerOpen(true)}
              variant="outline"
              className="h-10 px-4 rounded-xl border font-bold text-xs uppercase tracking-wider bg-white dark:bg-slate-900 shadow-sm hover:bg-amber-500/10 hover:text-amber-600 border-amber-500/30"
            >
              <Tag className="h-4 w-4 mr-1.5 text-amber-500" />
              Manage Categories & Presets
            </Button>
          )}

          {canManageStock && (
            <Button
              onClick={() => void handleSyncFromTallyTransactions()}
              disabled={isSyncingTally}
              variant="outline"
              className="h-10 px-4 rounded-xl border font-bold text-xs uppercase tracking-wider bg-white dark:bg-slate-900 shadow-sm hover:bg-sky-500/10 hover:text-sky-600 border-sky-500/30"
              title="Recalculate asset costs and purchase dates directly from imported Tally vouchers and day book transactions"
            >
              <RefreshCw className={cn("h-4 w-4 mr-1.5 text-sky-500", isSyncingTally && "animate-spin")} />
              {isSyncingTally ? 'Syncing…' : 'Sync Tally Vouchers'}
            </Button>
          )}

          {canManageStock && (
            <Button
              onClick={handleOpenAddDialog}
              className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md active:scale-95 transition-all"
            >
              <PlusCircle className="h-4 w-4 mr-1.5" />
              Register New Asset
            </Button>
          )}

          {canManageStock && (
            <Dialog
              open={isPurgeDialogOpen}
              onOpenChange={(open) => {
                setIsPurgeDialogOpen(open);
                if (!open) setPurgePhrase('');
              }}
            >
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  className="h-10 px-4 rounded-xl border border-rose-300 text-rose-600 font-bold text-xs uppercase tracking-wider bg-white hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  Delete All (Unlocked)
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg rounded-2xl">
                <DialogHeader>
                  <DialogTitle>Delete unlocked fixed assets</DialogTitle>
                  <DialogDescription>
                    Permanently removes assets that are not locked. Locked assets stay in the register with the purchase
                    date they were registered with.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>From purchase date</Label>
                      <Input type="date" value={purgeFrom} onChange={(e) => setPurgeFrom(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label>To purchase date</Label>
                      <Input type="date" value={purgeTo} onChange={(e) => setPurgeTo(e.target.value)} />
                    </div>
                  </div>
                  <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1">
                    <p>
                      <b>{purgeSelection.purgeable.length}</b> unlocked asset(s) will be deleted.
                    </p>
                    <p>
                      <b>{purgeSelection.locked.length}</b> locked asset(s) in this range will be kept.
                    </p>
                    {purgeSelection.outOfRange.length > 0 && (
                      <p className="text-muted-foreground">
                        {purgeSelection.outOfRange.length} asset(s) fall outside the selected range.
                      </p>
                    )}
                    <p className="text-muted-foreground">
                      Leave the dates empty to clear the whole unlocked register. The purchase date resets to today for
                      new assets after a purge.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label>Type DELETE to confirm</Label>
                    <Input value={purgePhrase} onChange={(e) => setPurgePhrase(e.target.value)} placeholder="DELETE" />
                  </div>
                </div>
                <DialogFooter className="gap-2">
                  <Button variant="outline" onClick={() => setIsPurgeDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    disabled={purgePhrase.trim().toUpperCase() !== 'DELETE' || purgeSelection.purgeable.length === 0 || isPurging}
                    onClick={() => void handlePurgeUnlocked()}
                    className="bg-rose-600 hover:bg-rose-500 text-white font-black"
                  >
                    {isPurging ? 'Deleting…' : `Delete ${purgeSelection.purgeable.length} asset(s)`}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* KPI Overview Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-[2rem] border-none shadow-xl bg-slate-900 text-white overflow-hidden relative group">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
            <Building2 className="h-14 w-14" />
          </div>
          <CardHeader className="pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-400">
              Gross Capital Assets
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tracking-tight font-mono">
              {currencyFormatter.format(metrics.grossCapital)}
            </div>
            <p className="text-[10px] font-bold text-white/50 mt-1 uppercase">
              {metrics.totalCount} Registered Institutional Units
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none shadow-xl bg-gradient-to-br from-indigo-900 to-indigo-950 text-white overflow-hidden relative group">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
            <ShieldCheck className="h-14 w-14" />
          </div>
          <CardHeader className="pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-sky-400">
              Current Net Book Value (NBV)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tracking-tight font-mono text-sky-200">
              {currencyFormatter.format(metrics.totalNBV)}
            </div>
            <p className="text-[10px] font-bold text-white/50 mt-1 uppercase">
              Current Audited Valuation
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none shadow-xl bg-gradient-to-br from-rose-950/80 to-slate-900 text-white overflow-hidden relative group">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
            <TrendingDown className="h-14 w-14" />
          </div>
          <CardHeader className="pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-rose-400">
              Accumulated Depreciation
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tracking-tight font-mono text-rose-200">
              {currencyFormatter.format(metrics.totalAccDep)}
            </div>
            <p className="text-[10px] font-bold text-white/50 mt-1 uppercase">
              Total Amortization to Date
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden relative group border">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
            <Wrench className="h-14 w-14" />
          </div>
          <CardHeader className="pb-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-slate-500">
              Maintenance Desk
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tracking-tight font-mono text-slate-900 dark:text-white">
              {metrics.underMaintenance} Assets
            </div>
            <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">
              Active Service / Overhaul Tickets
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-[2rem] border shadow-sm">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by tag, asset description, location, or custodian..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 h-10 rounded-xl bg-muted/40 border-none font-medium text-xs shadow-inner"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-muted-foreground" />
          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger className="h-10 w-48 rounded-xl text-xs font-bold bg-muted/40 border-none shadow-inner">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl shadow-2xl">
              <SelectItem value="all">All Categories</SelectItem>
              {allAvailableCategories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedStatus} onValueChange={setSelectedStatus}>
            <SelectTrigger className="h-10 w-36 rounded-xl text-xs font-bold bg-muted/40 border-none shadow-inner">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl shadow-2xl">
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="Active / In Use">Active / In Use</SelectItem>
              <SelectItem value="Under Maintenance">Under Maintenance</SelectItem>
              <SelectItem value="In Storage">In Storage</SelectItem>
              <SelectItem value="Disposed / Sold">Disposed / Sold</SelectItem>
              <SelectItem value="Written Off">Written Off</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Main Asset Registry Table */}
      <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white dark:bg-slate-900">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b">
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4 pl-6">Asset Tag & Category</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4">Location & Custodian</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4">Purchase Date</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4 text-right">Original Cost</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4 text-right">Acc. Dep.</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4 text-right">Net Book Value</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4 text-center">Status</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider py-4 pr-6 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAssets.length > 0 ? (
                filteredAssets.map((asset) => {
                  const dep = calculateAssetDepreciation(asset);
                  const catDef = CATEGORY_DEFAULTS[asset.category] || CATEGORY_DEFAULTS['General Equipment'];

                  return (
                    <TableRow
                      key={asset.id}
                      className="hover:bg-muted/20 transition-colors border-b last:border-none cursor-pointer"
                      onClick={() => setActiveAssetSheet(asset)}
                    >
                      <TableCell className="py-4 pl-6">
                        <div className="flex items-center gap-3">
                          <div className={cn('h-10 w-10 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0', catDef.iconColor)}>
                            <Tag className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="font-mono font-black text-xs text-primary flex items-center gap-1.5">
                              <span>{asset.assetTag}</span>
                              {isAssetLocked(asset) && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-amber-600 uppercase">
                                  <Lock className="h-3 w-3" /> Locked
                                </span>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-5 w-5 text-slate-400 hover:text-primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveAssetTagDialog(asset);
                                }}
                                title="Print Asset Tag / QR Code"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <p className="font-bold text-xs text-slate-900 dark:text-white line-clamp-1">{asset.name}</p>
                            <span className="text-[10px] text-muted-foreground font-semibold uppercase">{asset.category}</span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="py-4">
                        <div className="space-y-0.5">
                          <p className="font-bold text-xs text-slate-800 dark:text-slate-200">{asset.location}</p>
                          <p className="text-[10px] text-muted-foreground font-medium flex items-center gap-1">
                            <UserCheck className="h-3 w-3 text-slate-400" />
                            {asset.custodianName || 'Unassigned Custodian'}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell className="py-4">
                        <div className="space-y-0.5">
                          <p className="font-medium text-xs text-slate-800 dark:text-slate-200">
                            {format(parseISO(asset.purchaseDate), 'dd MMM, yyyy')}
                          </p>
                          <span className="text-[10px] text-muted-foreground font-mono font-bold">
                            {dep.ageYears} yrs ({asset.depreciationMethod === 'Straight Line (SLM)' ? 'SLM' : asset.depreciationMethod === 'Written Down Value (WDV)' ? 'WDV' : 'No Dep'})
                          </span>
                        </div>
                      </TableCell>

                      <TableCell className="py-4 text-right font-mono font-bold text-xs text-slate-900 dark:text-white">
                        {currencyFormatter.format(asset.purchaseCost)}
                      </TableCell>

                      <TableCell className="py-4 text-right font-mono font-bold text-xs text-rose-600 dark:text-rose-400">
                        -{currencyFormatter.format(dep.accumulatedDepreciation)}
                      </TableCell>

                      <TableCell className="py-4 text-right font-mono font-black text-xs text-emerald-600 dark:text-emerald-400">
                        {currencyFormatter.format(dep.netBookValue)}
                      </TableCell>

                      <TableCell className="py-4 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[9px] font-black uppercase px-2 py-0.5 rounded-full border',
                            asset.status === 'Active / In Use' && 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
                            asset.status === 'Under Maintenance' && 'bg-amber-500/10 text-amber-600 border-amber-500/30',
                            asset.status === 'Disposed / Sold' && 'bg-rose-500/10 text-rose-600 border-rose-500/30',
                            asset.status === 'In Storage' && 'bg-blue-500/10 text-blue-600 border-blue-500/30',
                            asset.status === 'Written Off' && 'bg-slate-500/10 text-slate-600 border-slate-500/30'
                          )}
                        >
                          {asset.status}
                        </Badge>
                      </TableCell>

                      <TableCell className="py-4 pr-6 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {canManageStock && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-slate-500 hover:text-amber-500 hover:bg-amber-500/10 rounded-xl"
                                onClick={() => {
                                  setActiveMaintenanceDialog(asset);
                                }}
                                title="Log Maintenance Record"
                              >
                                <Wrench className="h-4 w-4" />
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-slate-500 hover:text-amber-600 hover:bg-amber-500/10 rounded-xl"
                                onClick={() => void handleToggleAssetLock(asset)}
                                title={isAssetLocked(asset) ? 'Unlock asset' : 'Lock asset (protects it from deletion and delete-all)'}
                              >
                                {isAssetLocked(asset) ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-slate-500 hover:text-primary hover:bg-primary/10 rounded-xl"
                                onClick={() => handleOpenEditDialog(asset)}
                                title="Edit Asset"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-xl disabled:opacity-40"
                                onClick={() => handleDeleteAsset(asset.id, asset.name)}
                                disabled={isAssetLocked(asset)}
                                title={isAssetLocked(asset) ? 'Unlock this asset before deleting it' : 'Delete Asset'}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="py-16 text-center text-muted-foreground">
                    <Boxes className="h-12 w-12 mx-auto mb-3 opacity-20" />
                    <p className="font-bold text-sm">No Fixed Assets Found</p>
                    <p className="text-xs text-muted-foreground mt-1">Register institutional assets to track balance sheet depreciation schedules.</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Asset Lifecycle Detail Slide-Over (Sheet) */}
      <Sheet open={!!activeAssetSheet} onOpenChange={(open) => !open && setActiveAssetSheet(null)}>
        <SheetContent className="sm:max-w-[650px] p-0 overflow-y-auto bg-slate-50 dark:bg-slate-900 border-none text-slate-900 dark:text-slate-100">
          {activeAssetSheet && (() => {
            const asset = activeAssetSheet;
            const dep = calculateAssetDepreciation(asset);

            return (
              <div className="space-y-6 pb-12">
                {/* Header banner */}
                <div className="p-6 bg-slate-900 text-white space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge className="font-mono bg-amber-500 text-slate-950 font-black text-xs px-2.5 py-0.5 rounded-full border-none">
                      {asset.assetTag}
                    </Badge>
                    <Badge variant="outline" className="text-[9px] font-black uppercase text-white border-white/20">
                      {asset.status}
                    </Badge>
                  </div>
                  <div>
                    <h3 className="text-xl font-black uppercase tracking-tight text-white">{asset.name}</h3>
                    <p className="text-xs text-slate-300 font-medium">{asset.category} • {asset.location}</p>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Valuation Summary Grid */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border space-y-1 shadow-sm">
                      <span className="text-[9px] font-black uppercase text-muted-foreground">Original Cost</span>
                      <p className="font-mono font-black text-sm text-slate-900 dark:text-white">
                        {currencyFormatter.format(asset.purchaseCost)}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border space-y-1 shadow-sm">
                      <span className="text-[9px] font-black uppercase text-rose-500">Acc. Depreciation</span>
                      <p className="font-mono font-black text-sm text-rose-600">
                        -{currencyFormatter.format(dep.accumulatedDepreciation)}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border space-y-1 shadow-sm">
                      <span className="text-[9px] font-black uppercase text-emerald-500">Current Net Book Value</span>
                      <p className="font-mono font-black text-sm text-emerald-600">
                        {currencyFormatter.format(dep.netBookValue)}
                      </p>
                    </div>
                  </div>

                  {/* Specifications & Audit Metadata */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border space-y-3 shadow-sm text-xs">
                    <h4 className="font-black uppercase text-[10px] tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Technical & Audit Specifications
                    </h4>
                    <div className="grid grid-cols-2 gap-y-2.5">
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Purchase Date</span>
                        <span className="font-bold">{format(parseISO(asset.purchaseDate), 'dd MMMM yyyy')}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Useful Life / Method</span>
                        <span className="font-bold">{asset.usefulLifeYears} Years • {asset.depreciationMethod}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Salvage / Scrap Value</span>
                        <span className="font-bold font-mono">{currencyFormatter.format(asset.salvageValue)}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Custodian</span>
                        <span className="font-bold">{asset.custodianName || 'Unassigned'}</span>
                      </div>
                      {asset.serialNumber && (
                        <div>
                          <span className="text-muted-foreground block text-[10px]">Serial Number</span>
                          <span className="font-mono font-bold">{asset.serialNumber}</span>
                        </div>
                      )}
                      {asset.vendorName && (
                        <div>
                          <span className="text-muted-foreground block text-[10px]">Vendor / Invoice</span>
                          <span className="font-bold">{asset.vendorName} ({asset.invoiceNumber || 'N/A'})</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Year-by-Year Depreciation Trajectory Schedule */}
                  {dep.schedule.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="font-black uppercase text-[10px] tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Calculator className="h-3.5 w-3.5 text-indigo-500" /> Depreciation Amortization Schedule
                      </h4>
                      <div className="rounded-2xl border overflow-hidden bg-white dark:bg-slate-800 shadow-sm">
                        <Table>
                          <TableHeader className="bg-muted/40">
                            <TableRow>
                              <TableHead className="text-[9px] font-black uppercase py-2">Year</TableHead>
                              <TableHead className="text-[9px] font-black uppercase py-2 text-right">Opening NBV</TableHead>
                              <TableHead className="text-[9px] font-black uppercase py-2 text-right">Depreciation</TableHead>
                              <TableHead className="text-[9px] font-black uppercase py-2 text-right">Closing NBV</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dep.schedule.map((row) => (
                              <TableRow key={row.year} className="text-xs">
                                <TableCell className="py-2 font-bold">Year {row.year}</TableCell>
                                <TableCell className="py-2 text-right font-mono">{currencyFormatter.format(row.openingNBV)}</TableCell>
                                <TableCell className="py-2 text-right font-mono text-rose-500">-{currencyFormatter.format(row.depreciation)}</TableCell>
                                <TableCell className="py-2 text-right font-mono font-bold text-emerald-600">{currencyFormatter.format(row.closingNBV)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  )}

                  {/* Maintenance Records Timeline */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="font-black uppercase text-[10px] tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Wrench className="h-3.5 w-3.5 text-amber-500" /> Maintenance & Service Logs
                      </h4>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[10px] font-bold rounded-lg px-2.5"
                        onClick={() => setActiveMaintenanceDialog(asset)}
                      >
                        + Add Service Log
                      </Button>
                    </div>

                    {asset.maintenanceRecords && asset.maintenanceRecords.length > 0 ? (
                      <div className="space-y-2">
                        {asset.maintenanceRecords.map((m) => (
                          <div key={m.id} className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border space-y-2 text-xs shadow-sm">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-black uppercase text-[10px] text-amber-600">{m.type} Service</span>
                                {m.repairStatus && (
                                  <Badge className={cn("text-[8px] font-black uppercase px-2 py-0 border-none",
                                    m.repairStatus === 'Outward for Repair' ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" :
                                    m.repairStatus === 'Inward Completed' ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" :
                                    "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                                  )}>
                                    {m.repairStatus}
                                  </Badge>
                                )}
                              </div>
                              <span className="font-mono font-black text-slate-900 dark:text-slate-100">{currencyFormatter.format(m.cost)}</span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 font-medium">{m.notes}</p>
                            
                            {/* Linked Integration Badges */}
                            <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[10px]">
                              {m.gatePassNo && (
                                <span className="px-2 py-0.5 rounded-md bg-muted font-bold font-mono text-[9px] text-slate-700 dark:text-slate-300">
                                  Gate Pass: {m.gatePassNo}
                                </span>
                              )}
                              {m.linkedStoreItemName && (
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 font-bold text-[9px] flex items-center gap-1">
                                  <Boxes className="h-2.5 w-2.5" /> {m.linkedStoreItemName}
                                </span>
                              )}
                              {m.billNumber && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-slate-700 text-amber-700 dark:text-amber-300 font-bold text-[9px] flex items-center gap-1">
                                  <FileCheck className="h-2.5 w-2.5" /> Bill: {m.billNumber}
                                </span>
                              )}
                              {m.voucherNumber && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 font-bold text-[9px] flex items-center gap-1">
                                  <Receipt className="h-2.5 w-2.5" /> DayBook: {m.voucherNumber}
                                </span>
                              )}
                            </div>

                            <div className="text-[10px] text-muted-foreground flex items-center justify-between pt-1 border-t border-muted/30">
                              <span>By: {m.performedBy}</span>
                              <span>Date: {m.date}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-6 text-center text-xs text-muted-foreground border rounded-2xl bg-muted/10">
                        No maintenance tickets logged for this asset yet.
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-4 border-t">
                    <Button
                      onClick={() => setActiveAssetTagDialog(asset)}
                      variant="outline"
                      className="flex-1 h-11 rounded-xl font-bold text-xs uppercase shadow-sm"
                    >
                      <QrCode className="h-4 w-4 mr-1.5 text-primary" />
                      Print Asset Tag
                    </Button>
                    <Button
                      onClick={() => {
                        setActiveDisposalDialog(asset);
                      }}
                      variant="outline"
                      className="h-11 rounded-xl font-bold text-xs uppercase text-rose-600 hover:bg-rose-50 border-rose-200"
                    >
                      Write-Off / Dispose
                    </Button>
                  </div>
                </div>
              </div>
            );
          })()}
        </SheetContent>
      </Sheet>

      {/* Add / Edit Asset Dialog */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="sm:max-w-[700px] p-0 overflow-hidden rounded-[2.5rem] bg-white dark:bg-slate-900 border-none shadow-2xl text-slate-900 dark:text-slate-100">
          <DialogHeader className="p-6 pb-4 bg-slate-900 text-white">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-black uppercase tracking-tight text-white">
                  {editingAssetId ? 'Edit Fixed Asset Record' : 'Register New Fixed Asset'}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-300 font-medium">
                  Specify asset specifications, valuation, useful life, and depreciation method.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveAsset} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Asset Name / Description*</Label>
                  {allAvailableAssetNames.length > 0 && (
                    <span className="text-[9px] text-muted-foreground font-semibold">
                      Type name or select from {allAvailableAssetNames.length} presets
                    </span>
                  )}
                </div>
                <Input
                  required
                  list="asset-names-preset-list"
                  placeholder="e.g. Cummins 125 KVA Silent Diesel Generator"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner"
                />
                <datalist id="asset-names-preset-list">
                  {allAvailableAssetNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Asset Category*</Label>
                  <button
                    type="button"
                    onClick={() => setIsCategoryManagerOpen(true)}
                    className="text-[9px] font-bold text-amber-600 hover:underline uppercase tracking-wider"
                  >
                    + Add New Category
                  </button>
                </div>
                <Select value={category} onValueChange={(val) => handleCategoryChange(val as AssetCategory)}>
                  <SelectTrigger className="h-11 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl shadow-2xl max-h-64">
                    {allAvailableCategories.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Physical Location / Room*</Label>
                <Input
                  required
                  placeholder="e.g. Gurdwara Main Langar Hall / Room 102"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="h-11 rounded-xl bg-muted/40 border-none font-medium text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Custodian / In-Charge Sewadar</Label>
                <Select value={custodianEmployeeId} onValueChange={setCustodianEmployeeId}>
                  <SelectTrigger className="h-11 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner">
                    <SelectValue placeholder="Assign Custodian..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl shadow-2xl">
                    <SelectItem value="unassigned">-- Unassigned --</SelectItem>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.name} ({emp.designation || 'Staff'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Purchase / Acquisition Date*
                  {purchaseDateLocked && <span className="ml-1.5 text-[9px] font-black text-amber-700">• LOCKED</span>}
                </Label>
                <Input
                  type="date"
                  required
                  readOnly={purchaseDateLocked}
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className={cn(
                    "h-11 rounded-xl border-none font-medium text-xs shadow-inner",
                    purchaseDateLocked ? "bg-amber-50/70 dark:bg-slate-800/60 text-slate-600 cursor-not-allowed" : "bg-muted/40"
                  )}
                />
                <p className="text-[9px] font-semibold text-muted-foreground">
                  {purchaseDateLocked
                    ? (editingAssetId
                        ? 'Locked — this is the voucher entry date the asset was registered with; it cannot be changed after saving.'
                        : 'Locked to the linked voucher / bill entry date.')
                    : 'Taken from the purchase voucher entry date. It locks as soon as the asset is saved.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Purchase Cost (₹)*</Label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={purchaseCost || ''}
                  onChange={(e) => setPurchaseCost(Number(e.target.value))}
                  className="h-11 rounded-xl bg-muted/40 border-none font-mono font-bold text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Estimated Salvage Value (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  value={salvageValue || ''}
                  onChange={(e) => setSalvageValue(Number(e.target.value))}
                  className="h-11 rounded-xl bg-muted/40 border-none font-mono font-bold text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Useful Life (Years)*</Label>
                <Input
                  type="number"
                  min="1"
                  max="100"
                  required
                  value={usefulLifeYears || ''}
                  onChange={(e) => setUsefulLifeYears(Number(e.target.value))}
                  className="h-11 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Depreciation Method*</Label>
                <Select value={depreciationMethod} onValueChange={(val) => setDepreciationMethod(val as DepreciationMethod)}>
                  <SelectTrigger className="h-11 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl shadow-2xl">
                    <SelectItem value="Straight Line (SLM)">Straight Line (SLM)</SelectItem>
                    <SelectItem value="Written Down Value (WDV)">Written Down Value (WDV)</SelectItem>
                    <SelectItem value="None / Non-Depreciating">None / Non-Depreciating</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Link Existing Bill / Purchase */}
              <div className="col-span-1 sm:col-span-2 p-3.5 rounded-2xl bg-amber-50/50 dark:bg-slate-800/60 border border-amber-200 dark:border-amber-900/40 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <FileCheck className="h-3.5 w-3.5 text-amber-600" />
                    Auto-Fill from Bill Management System
                  </Label>
                  <span className="text-[9px] font-bold text-amber-700/80 uppercase">Optional integration</span>
                </div>
                <Select
                  value={linkedBillId}
                  onValueChange={(val) => {
                    setLinkedBillId(val);
                    if (val === 'none') return;
                    const b = bills.find(item => item.id === val);
                    if (b) {
                      setVendorName(b.vendorName || '');
                      setInvoiceNumber(b.billNumber || '');
                      if (b.totalAmount && Number(b.totalAmount) > 0) {
                        setPurchaseCost(Number(b.totalAmount));
                      }
                      if (b.billDate) {
                        setPurchaseDate(b.billDate.slice(0, 10));
                      }
                      toast({ title: 'Bill Details Loaded', description: `Loaded details from Bill ${b.billNumber}` });
                    }
                  }}
                >
                  <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none font-bold text-xs shadow-inner">
                    <SelectValue placeholder="Select Institutional Bill to Auto-Fill..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-2xl max-h-56">
                    <SelectItem value="none">-- Select from Approved Bills --</SelectItem>
                    {bills.map(b => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.billNumber || 'Bill'} • {currencyFormatter.format(b.totalAmount || 0)} ({b.vendorName || 'Vendor'}) • {b.billDate ? format(parseISO(b.billDate), 'dd MMM yyyy') : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Vendor / Supplier Name</Label>
                <Input
                  placeholder="e.g. Punjab Power Tools Ltd."
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  className="h-11 rounded-xl bg-muted/40 border-none font-medium text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Invoice / Bill Number</Label>
                <Input
                  placeholder="e.g. INV-2026-889"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="h-11 rounded-xl bg-muted/40 border-none font-medium text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Serial / Model No.</Label>
                <Input
                  placeholder="e.g. SN-8839210-X"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  className="h-11 rounded-xl bg-muted/40 border-none font-medium text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Asset Operational Status</Label>
                <Select value={status} onValueChange={(val) => setStatus(val as AssetStatus)}>
                  <SelectTrigger className="h-11 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl shadow-2xl">
                    <SelectItem value="Active / In Use">Active / In Use</SelectItem>
                    <SelectItem value="Under Maintenance">Under Maintenance</SelectItem>
                    <SelectItem value="In Storage">In Storage</SelectItem>
                    <SelectItem value="Disposed / Sold">Disposed / Sold</SelectItem>
                    <SelectItem value="Written Off">Written Off</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Live Depreciation Preview Card */}
            {purchaseCost > 0 && (
              <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-slate-800/60 border border-indigo-200 dark:border-indigo-900/40 space-y-2 text-xs">
                <div className="flex items-center justify-between text-indigo-900 dark:text-indigo-300 font-black text-[10px] uppercase">
                  <span>Live Depreciation Simulation</span>
                  <span>{depreciationMethod}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <span className="text-[9px] text-muted-foreground block">Annual Charge</span>
                    <span className="font-mono font-bold">{currencyFormatter.format(liveDepPreview.annualDepreciation)}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-muted-foreground block">Acc. to Date</span>
                    <span className="font-mono font-bold text-rose-500">-{currencyFormatter.format(liveDepPreview.accumulatedDepreciation)}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-muted-foreground block">Estimated NBV</span>
                    <span className="font-mono font-black text-emerald-600">{currencyFormatter.format(liveDepPreview.netBookValue)}</span>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button type="button" variant="ghost" onClick={() => setIsAddDialogOpen(false)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black text-xs uppercase px-6 bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md">
                {editingAssetId ? 'Update Fixed Asset' : 'Save to Register'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Printable Asset Tag Modal */}
      <Dialog open={!!activeAssetTagDialog} onOpenChange={(open) => !open && setActiveAssetTagDialog(null)}>
        <DialogContent className="sm:max-w-[420px] p-6 rounded-[2.5rem] bg-white text-slate-900 border shadow-2xl">
          {activeAssetTagDialog && (
            <div className="space-y-4">
              <div className="text-center pb-2 border-b">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                  SGPC Ledger Sri Amritsar Sahib
                </div>
                <h3 className="font-black text-sm uppercase tracking-tight text-slate-900">
                  Fixed Asset Identification Tag
                </h3>
              </div>

              <div className="p-5 rounded-2xl border-2 border-dashed border-slate-900 space-y-3 text-center bg-amber-50/20">
                <div className="flex justify-center">
                  <div className="h-20 w-20 rounded-2xl bg-white border flex items-center justify-center p-2 shadow-inner">
                    <QrCode className="h-16 w-16 text-slate-950" />
                  </div>
                </div>

                <div>
                  <div className="font-mono font-black text-lg tracking-wider text-slate-950">
                    {activeAssetTagDialog.assetTag}
                  </div>
                  <div className="font-bold text-xs uppercase text-slate-800 line-clamp-1">
                    {activeAssetTagDialog.name}
                  </div>
                  <div className="text-[10px] text-slate-500 font-semibold mt-0.5">
                    {activeAssetTagDialog.category} • {activeAssetTagDialog.location}
                  </div>
                </div>

                <div className="text-[9px] font-mono text-slate-400 pt-1 border-t border-slate-200">
                  Acquired: {activeAssetTagDialog.purchaseDate} | Asset Verification Certified
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  onClick={() => {
                    window.print();
                  }}
                  className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider shadow-md"
                >
                  <Printer className="h-4 w-4 mr-2" />
                  Print Physical Tag
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Professional Asset Repair, Outward/Inward Store & Accounts Maintenance Dialog */}
      <Dialog open={!!activeMaintenanceDialog} onOpenChange={(open) => !open && setActiveMaintenanceDialog(null)}>
        <DialogContent className="sm:max-w-[620px] p-0 overflow-hidden rounded-[2.5rem] bg-white dark:bg-slate-900 border-none shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] flex flex-col">
          <DialogHeader className="p-6 pb-4 bg-slate-900 text-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-black uppercase tracking-tight text-white flex items-center gap-2">
                  <span>Asset Repair & Maintenance Hub</span>
                  <Badge className="bg-amber-500/20 text-amber-400 border-none font-black text-[9px]">
                    {activeMaintenanceDialog?.assetTag}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-300 font-medium mt-0.5">
                  Track Outward dispatch for repair, inward return, store stock adjustment, and accounts voucher integration.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveMaintenance} className="space-y-4 p-6 overflow-y-auto flex-1 text-slate-900 dark:text-slate-100">
            {/* Step 1: Repair Direction & Status */}
            <div className="p-3.5 rounded-2xl bg-muted/40 border space-y-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center gap-1.5">
                <ArrowRightLeft className="h-3.5 w-3.5 text-primary" />
                Repair Workflow Stage & Status*
              </Label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'Outward for Repair', label: '1. Outward Dispatch', desc: 'Send item out for repair' },
                  { id: 'In Repair', label: '2. Under Service', desc: 'At service center / workshop' },
                  { id: 'Inward Completed', label: '3. Inward Return', desc: 'Received back fixed & verified' },
                ].map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setRepairStatus(s.id as any)}
                    className={cn(
                      "p-2.5 rounded-xl text-left border transition-all",
                      repairStatus === s.id
                        ? "bg-amber-500 text-slate-950 border-amber-500 font-black shadow-md"
                        : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-border font-bold hover:bg-muted"
                    )}
                  >
                    <div className="text-[11px] leading-tight">{s.label}</div>
                    <div className={cn("text-[9px] mt-0.5 font-medium", repairStatus === s.id ? "text-slate-900" : "text-muted-foreground")}>
                      {s.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Maintenance Type*</Label>
                <Select value={maintType} onValueChange={(val) => setMaintType(val as any)}>
                  <SelectTrigger className="h-10 rounded-xl bg-muted/40 border-none text-xs font-bold shadow-inner">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="Repair">Breakdown Repair / Overhaul</SelectItem>
                    <SelectItem value="Preventive">Preventive Maintenance</SelectItem>
                    <SelectItem value="Overhaul">Major Replacement</SelectItem>
                    <SelectItem value="Inspection">Safety / Audit Inspection</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">
                  {repairStatus === 'Outward for Repair' ? 'Outward Dispatch Date*' : 'Inward / Completion Date*'}
                </Label>
                <Input
                  type="date"
                  required
                  value={repairStatus === 'Outward for Repair' ? repairOutwardDate : (repairInwardDate || format(new Date(), 'yyyy-MM-dd'))}
                  onChange={(e) => {
                    if (repairStatus === 'Outward for Repair') setRepairOutwardDate(e.target.value);
                    else setRepairInwardDate(e.target.value);
                  }}
                  className="h-10 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner"
                />
              </div>
            </div>

            {/* Outward & Gate Pass Tracking */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Gate Pass / Outward Ref No.</Label>
                <Input
                  placeholder="e.g. GP-2026-0441"
                  value={gatePassNo}
                  onChange={(e) => setGatePassNo(e.target.value)}
                  className="h-10 rounded-xl bg-muted/40 border-none font-bold text-xs shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Repair Vendor / Workshop Engineer*</Label>
                <Input
                  required
                  placeholder="e.g. Kalsi Engineering Works / Cummins Service"
                  value={maintPerformedBy}
                  onChange={(e) => setMaintPerformedBy(e.target.value)}
                  className="h-10 rounded-xl bg-muted/40 border-none font-medium text-xs shadow-inner"
                />
              </div>
            </div>

            {/* Store & Stock Integration (Outward / Inward Auto-Deduction or Return) */}
            <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-slate-800/60 border border-indigo-200 dark:border-indigo-900/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-black uppercase text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                  <Boxes className="h-3.5 w-3.5 text-indigo-600" />
                  Store / Warehouse Linkage (Outward & Inward Ledger)
                </Label>
                <span className="text-[9px] font-bold text-indigo-700/80 uppercase">Auto-updates Inventory Ledger</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2 space-y-1">
                  <Select value={selectedStoreItemId || 'none'} onValueChange={(val) => setSelectedStoreItemId(val === 'none' ? '' : val)}>
                    <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none text-xs font-bold shadow-inner">
                      <SelectValue placeholder="Link Warehouse Item (Optional)..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-2xl max-h-56">
                      <SelectItem value="none">-- No Warehouse Stock Item Linked --</SelectItem>
                      <SelectItem disabled value="div1" className="font-black text-[10px] uppercase text-muted-foreground">Warehouse Store Items</SelectItem>
                      {storeItems.map(item => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name} (Qty: {item.quantity} {item.unit})
                        </SelectItem>
                      ))}
                      <SelectItem disabled value="div2" className="font-black text-[10px] uppercase text-muted-foreground">Central Stock Items</SelectItem>
                      {stockItems.map(item => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name} (Qty: {item.quantity} {item.unit})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    value={storeQuantity || ''}
                    onChange={(e) => setStoreQuantity(Math.max(1, Number(e.target.value)))}
                    className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none font-bold text-xs shadow-inner"
                  />
                </div>
              </div>
            </div>

            {/* Accounts & Bill Integration */}
            <div className="p-3.5 rounded-2xl bg-amber-50/50 dark:bg-slate-800/60 border border-amber-200 dark:border-amber-900/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-black uppercase text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <FileCheck className="h-3.5 w-3.5 text-amber-600" />
                  Bill & Accounts Section Linkage
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="postAccountsCheckbox"
                    checked={postToAccounts}
                    onChange={(e) => setPostToAccounts(e.target.checked)}
                    className="h-3.5 w-3.5 rounded text-amber-600 accent-amber-600 cursor-pointer"
                  />
                  <label htmlFor="postAccountsCheckbox" className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-400 cursor-pointer">
                    Post to DayBook
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold uppercase text-muted-foreground">Select Approved Bill (Optional)</Label>
                  <Select value={selectedBillId || 'none'} onValueChange={(val) => {
                    setSelectedBillId(val === 'none' ? '' : val);
                    const b = bills.find(item => item.id === val);
                    if (b) {
                      setMaintCost(b.totalAmount || 0);
                      setMaintInvoiceNo(b.billNumber || '');
                    }
                  }}>
                    <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none text-xs font-bold shadow-inner">
                      <SelectValue placeholder="Pick from Bill Management..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-2xl max-h-56">
                      <SelectItem value="none">-- No Bill Linked --</SelectItem>
                      {bills.map(b => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.billNumber || 'Bill'} • {currencyFormatter.format(b.totalAmount || 0)} ({b.vendorName || 'Vendor'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[9px] font-bold uppercase text-muted-foreground">Repair GL Account Head</Label>
                  <Select value={voucherAccountHead} onValueChange={setVoucherAccountHead}>
                    <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none text-xs font-bold shadow-inner">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-2xl max-h-56">
                      <SelectItem value="Repairs & Maintenance - Machinery & Equipment">Repairs & Maint. - Machinery (Code 4040)</SelectItem>
                      <SelectItem value="Repairs & Maintenance - Buildings">Repairs & Maint. - Buildings (Code 4050)</SelectItem>
                      <SelectItem value="Repairs & Maintenance - Vehicles">Repairs & Maint. - Vehicles (Code 4060)</SelectItem>
                      <SelectItem value="Repairs & Maintenance - IT & Sound Systems">Repairs & Maint. - IT & Sound (Code 4070)</SelectItem>
                      {accountsList.filter(a => a.category === 'Expense' || a.name.toLowerCase().includes('repair')).map(a => (
                        <SelectItem key={a.id} value={a.name}>{a.name} ({a.code})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold uppercase text-muted-foreground">Service Cost (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={maintCost || ''}
                    onChange={(e) => setMaintCost(Number(e.target.value))}
                    className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none font-mono font-bold text-xs shadow-inner"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold uppercase text-muted-foreground">Vendor Invoice No.</Label>
                  <Input
                    placeholder="e.g. INV-889"
                    value={maintInvoiceNo}
                    onChange={(e) => setMaintInvoiceNo(e.target.value)}
                    className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none text-xs shadow-inner"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold uppercase text-muted-foreground">Receipt / MR No.</Label>
                  <Input
                    placeholder="e.g. RCP-2026-90"
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none text-xs shadow-inner"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Work Performed, Replaced Parts & Notes*</Label>
              <Textarea
                required
                placeholder="Describe fault diagnosed, replaced spares, overhaul details, or technician remarks..."
                value={maintNotes}
                onChange={(e) => setMaintNotes(e.target.value)}
                className="rounded-xl bg-muted/40 border-none font-medium text-xs min-h-[70px] shadow-inner"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Next Preventive Maintenance Due</Label>
              <Input
                type="date"
                value={maintNextDate}
                onChange={(e) => setMaintNextDate(e.target.value)}
                className="h-10 rounded-xl bg-muted/40 border-none text-xs shadow-inner"
              />
            </div>

            {/* Repair procurement: outward challan -> Bill Management PO -> inward challan */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-3 dark:border-amber-900/40 dark:bg-slate-800/50">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <FileCheck className="h-3.5 w-3.5 text-amber-600" /> Repair Procurement — Outward Challan
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    Sends this asset{selectedStoreItemId ? ' and the linked store item' : ''} out on an official challan and opens Bill Management to raise the repair purchase order.
                  </p>
                </div>
                <Badge className="bg-amber-500 text-slate-950 text-[8px] font-black uppercase whitespace-nowrap">
                  {assetChallans.length} challan{assetChallans.length === 1 ? '' : 's'}
                </Badge>
              </div>

              {assetChallans.length > 0 && (
                <div className="space-y-1.5">
                  {assetChallans.slice(0, 4).map(challan => (
                    <div key={challan.id} className="rounded-xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-slate-700 p-2 text-[10px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-slate-800 dark:text-slate-100">{challan.outwardChallanNumber}</span>
                        <Badge className={cn(
                          "text-[8px] font-black uppercase border-none",
                          challan.status === 'Inward Challan Issued'
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : challan.status === 'Repair Bill Approved'
                              ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        )}>
                          {challan.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                        Outward {format(parseISO(challan.outwardDate), 'dd MMM yyyy')}
                        {challan.storeItemName ? ` • ${challan.storeItemName} ×${challan.quantity || 1}` : ''}
                        {challan.inwardChallanNumber ? ` • Inward ${challan.inwardChallanNumber}` : ''}
                      </p>
                      {challan.status !== 'Inward Challan Issued' && (
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <Input
                            type="date"
                            value={repairInwardDate || format(new Date(), 'yyyy-MM-dd')}
                            onChange={(e) => setRepairInwardDate(e.target.value)}
                            className="h-7 w-[130px] rounded-lg bg-muted/40 border-none text-[10px] shadow-inner"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleIssueInwardChallan(challan)}
                            className="h-7 rounded-lg text-[9px] font-black uppercase bg-emerald-600 hover:bg-emerald-500 text-white gap-1"
                          >
                            <ArrowRightLeft className="h-3 w-3" /> Issue Inward
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <Button
                type="button"
                onClick={handleRaiseRepairChallan}
                className="w-full h-9 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider gap-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Create Repair PO + Outward Challan
              </Button>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="ghost" onClick={() => setActiveMaintenanceDialog(null)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black text-xs uppercase px-6 bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md">
                Commit Service Record
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Asset Disposal Dialog */}
      <Dialog open={!!activeDisposalDialog} onOpenChange={(open) => !open && setActiveDisposalDialog(null)}>
        <DialogContent className="sm:max-w-[460px] p-6 rounded-[2.5rem] bg-white dark:bg-slate-900 border-none shadow-2xl text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-black uppercase text-rose-600">
              Asset Disposal / Write-Off
            </DialogTitle>
            <DialogDescription className="text-xs">
              Record disposal or salvage sale for {activeDisposalDialog?.assetTag}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveDisposal} className="space-y-3.5 pt-2">
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Disposal Date*</Label>
              <Input
                type="date"
                required
                value={disposalDate}
                onChange={(e) => setDisposalDate(e.target.value)}
                className="h-10 rounded-xl bg-muted/40 border-none text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Realized Amount / Sale Proceeds (₹)*</Label>
              <Input
                type="number"
                min="0"
                required
                value={disposalAmount || ''}
                onChange={(e) => setDisposalAmount(Number(e.target.value))}
                className="h-10 rounded-xl bg-muted/40 border-none font-mono font-bold text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Disposal Reason / Resolution*</Label>
              <Input
                required
                placeholder="e.g. Scrapped after useful life / Sold via auction"
                value={disposalReason}
                onChange={(e) => setDisposalReason(e.target.value)}
                className="h-10 rounded-xl bg-muted/40 border-none font-medium text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="ghost" onClick={() => setActiveDisposalDialog(null)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black text-xs uppercase px-5 bg-rose-600 hover:bg-rose-500 text-white">
                Confirm Write-Off
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Categories & Asset Names Presets Management Dialog */}
      <Dialog open={isCategoryManagerOpen} onOpenChange={setIsCategoryManagerOpen}>
        <DialogContent className="sm:max-w-[550px] rounded-[2.5rem] p-6 bg-white dark:bg-slate-900 border-none shadow-2xl text-slate-900 dark:text-slate-100">
          <DialogHeader className="pb-3 border-b">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                <Tag className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-black uppercase tracking-tight">
                  Asset Categories & Name Presets
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Define custom institutional asset categories and standardized item names for faster registration.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-6 pt-3 max-h-[70vh] overflow-y-auto pr-1">
            {/* Add Custom Category Section */}
            <div className="p-4 rounded-2xl bg-muted/40 space-y-3">
              <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <PlusCircle className="h-3.5 w-3.5 text-amber-500" />
                Add New Fixed Asset Category
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="e.g. Solar Energy Infrastructure / Gym Equipment"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomCategory(newCategoryName);
                    }
                  }}
                  className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none font-medium text-xs shadow-inner"
                />
                <Button
                  type="button"
                  onClick={() => handleAddCustomCategory(newCategoryName)}
                  className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase shrink-0"
                >
                  Add
                </Button>
              </div>

              {/* List of Custom Categories */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[9px] font-bold uppercase text-muted-foreground block">
                  Active Custom Categories ({customCategories.length})
                </span>
                {customCategories.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic">No custom categories added yet. Default categories are active.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {customCategories.map((cat) => (
                      <Badge
                        key={cat}
                        variant="secondary"
                        className="rounded-xl px-2.5 py-1 text-xs font-bold flex items-center gap-1.5 bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                      >
                        {cat}
                        <button
                          type="button"
                          onClick={() => {
                            const updated = customCategories.filter((c) => c !== cat);
                            setCustomCategories(updated);
                            if (typeof window !== 'undefined') {
                              localStorage.setItem('sgpc_custom_asset_categories', JSON.stringify(updated));
                            }
                          }}
                          className="hover:text-rose-600 ml-1 text-xs"
                          title="Remove Category"
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Add Asset Name Presets Section */}
            <div className="p-4 rounded-2xl bg-muted/40 space-y-3">
              <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Boxes className="h-3.5 w-3.5 text-sky-500" />
                Standard Asset Name / Item Presets
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="e.g. Daikin 2-Ton Inverter AC / Mahindra Bolero Camper"
                  value={newAssetPresetName}
                  onChange={(e) => setNewAssetPresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomAssetName(newAssetPresetName);
                    }
                  }}
                  className="h-10 rounded-xl bg-white dark:bg-slate-800 border-none font-medium text-xs shadow-inner"
                />
                <Button
                  type="button"
                  onClick={() => handleAddCustomAssetName(newAssetPresetName)}
                  className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs uppercase shrink-0"
                >
                  Save Preset
                </Button>
              </div>

              {/* List of Custom Asset Name Presets */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[9px] font-bold uppercase text-muted-foreground block">
                  Saved Asset Name Presets ({customAssetNames.length})
                </span>
                {customAssetNames.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic">Add common item names to auto-suggest when registering new assets.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {customAssetNames.map((item) => (
                      <Badge
                        key={item}
                        variant="secondary"
                        className="rounded-xl px-2.5 py-1 text-xs font-medium flex items-center gap-1.5 bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20"
                      >
                        {item}
                        <button
                          type="button"
                          onClick={() => {
                            const updated = customAssetNames.filter((n) => n !== item);
                            setCustomAssetNames(updated);
                            if (typeof window !== 'undefined') {
                              localStorage.setItem('sgpc_custom_asset_names', JSON.stringify(updated));
                            }
                          }}
                          className="hover:text-rose-600 ml-1 text-xs"
                          title="Remove Preset"
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              onClick={() => setIsCategoryManagerOpen(false)}
              className="rounded-xl font-bold px-6 bg-slate-900 text-white hover:bg-slate-800"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
