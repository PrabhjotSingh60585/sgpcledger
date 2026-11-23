import { firestore } from '@/firebase/firebase';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import type { FixedAsset, AssetCategory, DepreciationMethod } from '@/lib/types';
import type { ParsedTallyLedger, ParsedTallyVoucher } from '@/lib/tally-importer';
import { getStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';

/**
 * Standard SGPC Fixed Asset Categories & Tally Group Hierarchy Mapping
 */
export interface TallyAssetClassification {
  category: AssetCategory;
  depreciationRate: number; // In Percentage (e.g., 10 for 10%)
  depreciationMethod: DepreciationMethod;
  usefulLifeYears: number;
}

/**
 * Maps Tally parent group or asset name to standard Asset Category,
 * along with its standard depreciation rate (%) and method as calculated in Tally.
 */
export function classifyTallyAsset(ledgerName: string, tallyParent: string): TallyAssetClassification {
  const text = `${tallyParent} ${ledgerName}`.toLowerCase();

  // 1. Vehicles & Fleet (Buses, Cars, Tractors, Ambulances) -> 15% WDV
  if (/bus|van|car|vehicle|fleet|tractor|ambulance|motor|truck|scooter|auto/i.test(text)) {
    return {
      category: 'Vehicles & Fleet',
      depreciationRate: 15,
      depreciationMethod: 'Written Down Value (WDV)',
      usefulLifeYears: 8,
    };
  }

  // 2. IT, Sound, CCTV & Security Systems -> 40% WDV (Computers, Printers, Projectors, PA Systems)
  if (/computer|laptop|printer|scanner|cctv|server|it equipment|sound|speaker|amplifier|microphone|projector|camera|biometric/i.test(text)) {
    return {
      category: 'IT, Sound & Security Systems',
      depreciationRate: 40,
      depreciationMethod: 'Written Down Value (WDV)',
      usefulLifeYears: 5,
    };
  }

  // 3. Furniture, Fixtures & Fittings -> 10% SLM
  if (/furniture|fixture|desk|bench|table|chair|almirah|cupboard|blackboard|podium|cabinet/i.test(text)) {
    return {
      category: 'Furniture & Fixtures',
      depreciationRate: 10,
      depreciationMethod: 'Straight Line (SLM)',
      usefulLifeYears: 10,
    };
  }

  // 4. Langar & Kitchen Machinery -> 10% SLM (Roti Maker, Dishwasher, Degs, Cooking Ranges)
  if (/langar|kitchen|roti maker|kneader|refrigerator|deep freezer|oven|cooking range|steam boiler|deg|utensil/i.test(text)) {
    return {
      category: 'Langar & Kitchen Machinery',
      depreciationRate: 10,
      depreciationMethod: 'Straight Line (SLM)',
      usefulLifeYears: 10,
    };
  }

  // 5. Electrical & Generator Systems -> 15% WDV (Genset, Transformers, Solar, Inverters, AC)
  if (/generator|genset|solar|transformer|inverter|battery|air conditioner|\bac\b|cooler|ups|electrical/i.test(text)) {
    return {
      category: 'Electrical & Generator Systems',
      depreciationRate: 15,
      depreciationMethod: 'Written Down Value (WDV)',
      usefulLifeYears: 12,
    };
  }

  // 6. Land & Campus Buildings -> 3.33% SLM (or Land non-depreciating)
  if (/land|freehold land|plot/i.test(text) && !/building/i.test(text)) {
    return {
      category: 'Land & Buildings',
      depreciationRate: 0,
      depreciationMethod: 'None / Non-Depreciating',
      usefulLifeYears: 99,
    };
  }
  if (/building|campus|school building|gurdwara building|hostel|hall|boundary wall|civil works/i.test(text)) {
    return {
      category: 'Land & Buildings',
      depreciationRate: 3.33,
      depreciationMethod: 'Straight Line (SLM)',
      usefulLifeYears: 30,
    };
  }

  // 7. Sacred Artifacts, Gold, Silver & Historical Manuscripts
  if (/gold|silver|artifact|palki|chandoa|historical|manuscript|antique/i.test(text)) {
    return {
      category: 'Gold, Silver & Sacred Artifacts',
      depreciationRate: 0,
      depreciationMethod: 'None / Non-Depreciating',
      usefulLifeYears: 50,
    };
  }

  // 8. Library Books & Journals
  if (/book|library|periodical|journal|encyclopedia/i.test(text)) {
    return {
      category: 'Books & Historical Manuscripts',
      depreciationRate: 0,
      depreciationMethod: 'None / Non-Depreciating',
      usefulLifeYears: 50,
    };
  }

  // Default: General Equipment -> 14.28% SLM (7 years)
  return {
    category: 'General Equipment',
    depreciationRate: 14.28,
    depreciationMethod: 'Straight Line (SLM)',
    usefulLifeYears: 7,
  };
}

/**
 * Checks if a ledger represents a Fixed Asset in Tally
 */
export function isTallyFixedAssetLedger(ledger: ParsedTallyLedger): boolean {
  const parent = (ledger.tallyParent || '').toLowerCase();
  const name = (ledger.tallyName || '').toLowerCase();
  return (
    parent.includes('fixed asset') ||
    parent.includes('plant & machinery') ||
    parent.includes('building') ||
    parent.includes('furniture') ||
    parent.includes('vehicle') ||
    name.includes('fixed asset') ||
    name.includes('furniture') ||
    name.includes('computer') ||
    name.includes('generator') ||
    name.includes('building') ||
    name.includes('bus')
  );
}

/**
 * Automatically creates or updates Fixed Assets in Inventory Management from imported Tally Ledgers
 */
export async function syncFixedAssetsFromTallyImport({
  ledgers,
  vouchers = [],
  branchId,
  userId = 'system',
  companyName = 'Tally Company',
}: {
  ledgers: ParsedTallyLedger[];
  vouchers?: ParsedTallyVoucher[];
  branchId?: string;
  userId?: string;
  companyName?: string;
}): Promise<{
  createdAssetsCount: number;
  updatedAssetsCount: number;
  createdGroupsCount: number;
  assetNames: string[];
}> {
  if (!branchId) {
    console.warn('[FixedAssetsSync] No branchId provided. Skipping Firestore inventory sync.');
    return { createdAssetsCount: 0, updatedAssetsCount: 0, createdGroupsCount: 0, assetNames: [] };
  }

  const fixedAssetLedgers = ledgers.filter(isTallyFixedAssetLedger);
  if (fixedAssetLedgers.length === 0) {
    return { createdAssetsCount: 0, updatedAssetsCount: 0, createdGroupsCount: 0, assetNames: [] };
  }

  // Track custom asset names and groups in browser storage if available
  const discoveredGroups = new Set<string>();
  const discoveredAssetNames: string[] = [];

  let existingAssets: FixedAsset[] = [];
  try {
    const assetsColl = collection(firestore, 'users', branchId, 'fixed_assets');
    const snap = await getDocs(assetsColl);
    existingAssets = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
  } catch (err) {
    console.warn('[FixedAssetsSync] Could not fetch existing fixed assets from Firestore:', err);
  }

  let createdAssetsCount = 0;
  let updatedAssetsCount = 0;

  for (const ledger of fixedAssetLedgers) {
    const classification = classifyTallyAsset(ledger.tallyName, ledger.tallyParent);
    discoveredGroups.add(classification.category);
    discoveredAssetNames.push(ledger.tallyName);

    // Calculate valuation: opening balance + any purchase voucher additions
    let purchaseCost = Math.abs(ledger.openingBalance || 0);
    let purchaseDate = '';

    // Check all voucher sources: vouchers passed in this batch, stored batch vouchers, Day Book, and Journal Vouchers
    const allVoucherSources: Array<{ date: string; amount: number; isDebit: boolean }> = [];

    // 1. Direct parsed vouchers in current import
    for (const v of vouchers) {
      for (const e of v.entries) {
        if (e.ledgerName.trim().toLowerCase() === ledger.tallyName.trim().toLowerCase()) {
          allVoucherSources.push({
            date: v.date,
            amount: Number(e.amount || 0),
            isDebit: Boolean(e.isDebit),
          });
        }
      }
    }

    // 2. Previously stored Tally Batches vouchers if available
    try {
      const storedBatches = getStoredTallyBatches();
      for (const b of storedBatches) {
        if (Array.isArray(b.vouchers)) {
          for (const bv of b.vouchers) {
            if (Array.isArray(bv.entries)) {
              for (const be of bv.entries) {
                if (be.ledgerName?.trim().toLowerCase() === ledger.tallyName.trim().toLowerCase()) {
                  allVoucherSources.push({
                    date: bv.date,
                    amount: Number(be.amount || 0),
                    isDebit: Boolean(be.isDebit),
                  });
                }
              }
            }
          }
        }
      }
    } catch {}

    // 3. Stored Day Book entries matching this asset ledger
    try {
      const dayBook = getStoredDayBook();
      for (const d of dayBook) {
        const dNorm = (d.debitAccount || '').trim().toLowerCase();
        const cNorm = (d.creditAccount || '').trim().toLowerCase();
        const lNorm = ledger.tallyName.trim().toLowerCase();
        if (dNorm === lNorm || (d.particulars || '').toLowerCase().includes(lNorm)) {
          allVoucherSources.push({
            date: d.date,
            amount: Number(d.amount || 0),
            isDebit: true,
          });
        }
      }
    } catch {}

    // 4. Stored Journal Vouchers matching this asset ledger
    try {
      const jvs = getStoredJournalVouchers();
      for (const jv of jvs) {
        for (const je of jv.entries) {
          const lNorm = ledger.tallyName.trim().toLowerCase();
          if (
            (je.accountName || '').trim().toLowerCase() === lNorm ||
            (je.particulars || '').trim().toLowerCase() === lNorm
          ) {
            allVoucherSources.push({
              date: jv.date,
              amount: Number(je.debit || je.credit || 0),
              isDebit: Number(je.debit || 0) > 0,
            });
          }
        }
      }
    } catch {}

    // Capital additions (debit entries) & earliest authentic acquisition date
    const debitTransactions = allVoucherSources.filter(t => t.isDebit && t.amount > 0);
    if (debitTransactions.length > 0) {
      // Sort chronologically to get authentic first purchase date
      debitTransactions.sort((a, b) => a.date.localeCompare(b.date));
      purchaseDate = debitTransactions[0].date;

      const totalTransactionDebit = debitTransactions.reduce((sum, t) => sum + t.amount, 0);
      if (purchaseCost === 0) {
        purchaseCost = totalTransactionDebit;
      }
    }

    // If still no date found, fallback to ledger effective/creation date or current date
    if (!purchaseDate) {
      purchaseDate = (ledger as any).effectiveDate || (ledger as any).date || new Date().toISOString().slice(0, 10);
    }

    const existingMatch = existingAssets.find(a => 
      a.name.trim().toLowerCase() === ledger.tallyName.trim().toLowerCase()
    );

    if (existingMatch) {
      // Update existing asset's valuation and depreciation rates if changed
      try {
        const assetRef = doc(firestore, 'users', branchId, 'fixed_assets', existingMatch.id);
        await setDoc(assetRef, {
          purchaseCost: purchaseCost > 0 ? purchaseCost : existingMatch.purchaseCost,
          purchaseDate: purchaseDate || existingMatch.purchaseDate,
          category: classification.category,
          depreciationRatePercentage: classification.depreciationRate,
          depreciationMethod: classification.depreciationMethod,
          usefulLifeYears: classification.usefulLifeYears,
          updatedAt: new Date().toISOString(),
          description: `Auto-synchronized from Tally [${ledger.tallyParent}] • Company: ${companyName}`,
        }, { merge: true });
        updatedAssetsCount++;
      } catch (err) {
        console.warn(`[FixedAssetsSync] Failed to update existing asset ${existingMatch.id}:`, err);
      }
    } else {
      // Create new asset in the inventory registry
      const assetNum = String(existingAssets.length + createdAssetsCount + 1).padStart(4, '0');
      const assetTag = `SGPC-AST-${new Date().getFullYear()}-${assetNum}`;
      const assetId = `ast-${Date.now()}-${createdAssetsCount + 1}`;

      const newAsset: FixedAsset = {
        id: assetId,
        assetTag,
        name: ledger.tallyName.trim(),
        category: classification.category,
        description: `Imported from Tally Prime Ledger [${ledger.tallyParent}] • Company: ${companyName}`,
        location: 'Central Campus / Institutional Store',
        purchaseDate,
        purchaseCost: purchaseCost > 0 ? purchaseCost : 0,
        salvageValue: Math.round(purchaseCost * 0.05), // Standard 5% salvage value
        usefulLifeYears: classification.usefulLifeYears,
        depreciationMethod: classification.depreciationMethod,
        depreciationRatePercentage: classification.depreciationRate,
        status: 'Active / In Use',
        branchId,
        createdBy: userId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      try {
        const assetRef = doc(firestore, 'users', branchId, 'fixed_assets', assetId);
        await setDoc(assetRef, newAsset);
        createdAssetsCount++;
      } catch (err) {
        console.warn(`[FixedAssetsSync] Failed to create new asset in Firestore:`, err);
      }
    }
  }

  // Update browser-level preset lists for categories and asset names
  if (typeof window !== 'undefined') {
    try {
      const storedCats = localStorage.getItem('sgpc_custom_asset_categories');
      const parsedCats = storedCats ? JSON.parse(storedCats) : [];
      const updatedCats = Array.from(new Set([...parsedCats, ...Array.from(discoveredGroups)]));
      localStorage.setItem('sgpc_custom_asset_categories', JSON.stringify(updatedCats));

      const storedNames = localStorage.getItem('sgpc_custom_asset_names');
      const parsedNames = storedNames ? JSON.parse(storedNames) : [];
      const updatedNames = Array.from(new Set([...parsedNames, ...discoveredAssetNames]));
      localStorage.setItem('sgpc_custom_asset_names', JSON.stringify(updatedNames));
    } catch {}
  }

  return {
    createdAssetsCount,
    updatedAssetsCount,
    createdGroupsCount: discoveredGroups.size,
    assetNames: discoveredAssetNames,
  };
}

/**
 * Token-aware fuzzy matcher for asset names against voucher ledgers, particulars, and narrations.
 */
export function matchesAssetLedger(targetText: string, assetName: string): boolean {
  if (!targetText || !assetName) return false;
  const tNorm = targetText.trim().toLowerCase();
  const aNorm = assetName.trim().toLowerCase();
  if (tNorm === aNorm) return true;
  if (tNorm.includes(aNorm) || aNorm.includes(tNorm)) return true;

  const stem = (w: string) => w.replace(/(ing|tion|ed|ers?|s)$/, '');
  const cleanTokens = (str: string) =>
    str
      .toLowerCase()
      .replace(/\b(a\/c|ac|account|dr|cr|purchase|fixed|asset|store|campus|dept|department)\b/g, ' ')
      .replace(/[^a-z0-9]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 2)
      .map(stem);

  const assetTokens = cleanTokens(assetName);
  if (assetTokens.length === 0) return false;

  const targetTokens = cleanTokens(targetText);
  let matchedCount = 0;
  for (const aTok of assetTokens) {
    if (targetTokens.some(tTok => tTok === aTok || tTok.startsWith(aTok) || aTok.startsWith(tTok))) {
      matchedCount++;
    }
  }

  // Match if at least 2 tokens match, or 1 token if asset only has 1 token
  return matchedCount >= Math.min(2, assetTokens.length);
}

export interface RealTallyAssetVoucherData {
  purchaseCost: number;
  purchaseDate: string;
  transactionCount: number;
}

/**
 * Searches stored Tally batches, Day Book transactions, and Journal Vouchers
 * for authentic purchase dates and amounts for a given asset name.
 */
export function extractRealTallyVouchersForAsset(assetName: string): RealTallyAssetVoucherData | null {
  const allVoucherSources: Array<{ date: string; amount: number; isDebit: boolean }> = [];

  // 1. Stored Tally Batches
  try {
    const storedBatches = getStoredTallyBatches();
    for (const b of storedBatches) {
      if (Array.isArray(b.vouchers)) {
        for (const bv of b.vouchers) {
          if (Array.isArray(bv.entries)) {
            for (const be of bv.entries) {
              const eName = be.ledgerName || '';
              const narr = (bv as any).narration || '';
              if (matchesAssetLedger(eName, assetName) || (narr && matchesAssetLedger(narr, assetName))) {
                allVoucherSources.push({
                  date: bv.date,
                  amount: Number(be.amount || 0),
                  isDebit: Boolean(be.isDebit),
                });
              }
            }
          }
        }
      }
    }
  } catch {}

  // 2. Day Book entries
  try {
    const dayBook = getStoredDayBook();
    for (const d of dayBook) {
      const dAcc = d.debitAccount || '';
      const cAcc = d.creditAccount || '';
      const part = d.particulars || '';
      if (
        matchesAssetLedger(dAcc, assetName) ||
        matchesAssetLedger(part, assetName) ||
        (matchesAssetLedger(cAcc, assetName) && Number(d.amount || 0) > 0)
      ) {
        allVoucherSources.push({
          date: d.date,
          amount: Number(d.amount || 0),
          isDebit: true,
        });
      }
    }
  } catch {}

  // 3. Stored Journal Vouchers
  try {
    const jvs = getStoredJournalVouchers();
    for (const jv of jvs) {
      for (const je of jv.entries) {
        const jName = je.accountName || '';
        const pNorm = je.particulars || '';
        if (matchesAssetLedger(jName, assetName) || matchesAssetLedger(pNorm, assetName)) {
          allVoucherSources.push({
            date: jv.date,
            amount: Number(je.debit || je.credit || 0),
            isDebit: Number(je.debit || 0) > 0,
          });
        }
      }
    }
  } catch {}

  const debitTransactions = allVoucherSources.filter(t => t.isDebit && t.amount > 0);
  if (debitTransactions.length === 0) {
    return null;
  }

  debitTransactions.sort((a, b) => a.date.localeCompare(b.date));
  const purchaseDate = debitTransactions[0].date;
  const purchaseCost = debitTransactions.reduce((sum, t) => sum + t.amount, 0);

  return {
    purchaseCost,
    purchaseDate,
    transactionCount: debitTransactions.length,
  };
}

/**
 * Async version that also queries Firestore day_book and expenses collections
 * for the branch to find authentic transactions if not in localStorage.
 */
export async function extractRealTallyVouchersForAssetAsync(
  assetName: string,
  branchId?: string
): Promise<RealTallyAssetVoucherData | null> {
  const localResult = extractRealTallyVouchersForAsset(assetName);
  if (localResult && localResult.purchaseCost > 0) {
    return localResult;
  }

  if (!branchId) return localResult;

  const allVoucherSources: Array<{ date: string; amount: number; isDebit: boolean }> = [];

  try {
    // Check Firestore Day Book
    const dbColl = collection(firestore, 'users', branchId, 'day_book');
    const dbSnap = await getDocs(dbColl);
    dbSnap.docs.forEach(docSnap => {
      const d = docSnap.data();
      const dAcc = d.debitAccount || '';
      const part = d.particulars || '';
      if (matchesAssetLedger(dAcc, assetName) || matchesAssetLedger(part, assetName)) {
        allVoucherSources.push({
          date: d.date || d.createdAt?.slice(0, 10) || '',
          amount: Number(d.amount || 0),
          isDebit: true,
        });
      }
    });
  } catch {}

  try {
    // Check Firestore Expenses / Purchases
    const expColl = collection(firestore, 'users', branchId, 'expenses');
    const expSnap = await getDocs(expColl);
    expSnap.docs.forEach(docSnap => {
      const e = docSnap.data();
      const title = e.title || e.narration || e.description || '';
      const cat = e.category || '';
      if (matchesAssetLedger(title, assetName) || matchesAssetLedger(cat, assetName)) {
        allVoucherSources.push({
          date: e.date || e.createdAt?.slice(0, 10) || '',
          amount: Number(e.amount || 0),
          isDebit: true,
        });
      }
    });
  } catch {}

  const debitTransactions = allVoucherSources.filter(t => t.isDebit && t.amount > 0 && t.date);
  if (debitTransactions.length === 0) {
    return localResult;
  }

  debitTransactions.sort((a, b) => a.date.localeCompare(b.date));
  const purchaseDate = debitTransactions[0].date;
  const purchaseCost = debitTransactions.reduce((sum, t) => sum + t.amount, 0);

  return {
    purchaseCost,
    purchaseDate,
    transactionCount: debitTransactions.length,
  };
}
