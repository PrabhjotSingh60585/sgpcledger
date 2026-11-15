import { firestore } from '@/firebase/firebase';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import type { FixedAsset, AssetCategory, DepreciationMethod } from '@/lib/types';
import type { ParsedTallyLedger, ParsedTallyVoucher } from '@/lib/tally-importer';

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
    let purchaseDate = '2023-04-01'; // Default baseline for imported assets

    // If transactions are present, scan vouchers for capital additions & latest purchase dates
    const assetVouchers = vouchers.filter(v =>
      v.entries.some(e => e.ledgerName.trim().toLowerCase() === ledger.tallyName.trim().toLowerCase() && e.isDebit)
    );
    if (assetVouchers.length > 0) {
      const additionalDebit = assetVouchers.reduce((sum, v) => {
        const matchingLine = v.entries.find(e => e.ledgerName.trim().toLowerCase() === ledger.tallyName.trim().toLowerCase() && e.isDebit);
        return sum + (matchingLine?.amount || 0);
      }, 0);
      if (purchaseCost === 0) {
        purchaseCost = additionalDebit;
      }
      purchaseDate = assetVouchers[0].date || purchaseDate;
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
        purchaseCost: purchaseCost > 0 ? purchaseCost : 10000,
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
