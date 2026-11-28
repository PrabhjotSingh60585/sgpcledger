/**
 * SGPC Ledger – Inventory Management 3.0: Complete 18 Digital Registers
 */

export type InventoryRegisterId =
  | 'stock'
  | 'fixed_asset'
  | 'dead_stock'
  | 'consumable_stock'
  | 'purchase_receipt'
  | 'material_issue'
  | 'material_return'
  | 'stock_transfer'
  | 'departmental_asset'
  | 'room_wise'
  | 'repair_maintenance'
  | 'outward_challan'
  | 'inward_challan'
  | 'depreciation'
  | 'physical_verification'
  | 'stock_adjustment'
  | 'condemnation_disposal'
  | 'warranty_amc';

export interface InventoryRegisterDefinition {
  id: InventoryRegisterId;
  number: number;
  title: string;
  punjabiTitle: string;
  description: string;
}

export const INVENTORY_18_REGISTERS: InventoryRegisterDefinition[] = [
  { id: 'stock', number: 1, title: 'Stock Register', punjabiTitle: 'ਸਟਾਕ ਰਜਿਸਟਰ', description: 'Opening stock, receipts, issues and closing stock.' },
  { id: 'fixed_asset', number: 2, title: 'Fixed Asset Register', punjabiTitle: 'ਸਥਾਈ ਸੰਪਤੀ ਰਜਿਸਟਰ', description: 'Permanent institutional assets and their complete history.' },
  { id: 'dead_stock', number: 3, title: 'Dead Stock Register', punjabiTitle: 'ਡੈੱਡ ਸਟਾਕ ਰਜਿਸਟਰ', description: 'Durable and non-consumable institutional property.' },
  { id: 'consumable_stock', number: 4, title: 'Consumable Stock Register', punjabiTitle: 'ਖਪਤਯੋਗ ਸਮੱਗਰੀ ਰਜਿਸਟਰ', description: 'Stationery, cleaning supplies and consumable materials.' },
  { id: 'purchase_receipt', number: 5, title: 'Purchase Receipt Register', punjabiTitle: 'ਖਰੀਦ ਪ੍ਰਾਪਤੀ ਰਜਿਸਟਰ', description: 'Purchase bills and verified goods receipt notes.' },
  { id: 'material_issue', number: 6, title: 'Material Issue Register', punjabiTitle: 'ਸਮੱਗਰੀ ਜਾਰੀ ਰਜਿਸਟਰ', description: 'Materials issued to departments and staff.' },
  { id: 'material_return', number: 7, title: 'Material Return Register', punjabiTitle: 'ਸਮੱਗਰੀ ਵਾਪਸੀ ਰਜਿਸਟਰ', description: 'Unused or returned materials.' },
  { id: 'stock_transfer', number: 8, title: 'Stock Transfer Register', punjabiTitle: 'ਸਟਾਕ ਤਬਾਦਲਾ ਰਜਿਸਟਰ', description: 'Inter-store and inter-institution transfers.' },
  { id: 'departmental_asset', number: 9, title: 'Departmental Asset Register', punjabiTitle: 'ਵਿਭਾਗੀ ਸੰਪਤੀ ਰਜਿਸਟਰ', description: 'Department-wise assets and custodians.' },
  { id: 'room_wise', number: 10, title: 'Room-wise Inventory Register', punjabiTitle: 'ਕਮਰਾ-ਵਾਰ ਸਟਾਕ ਰਜਿਸਟਰ', description: 'Physical property assigned to each room.' },
  { id: 'repair_maintenance', number: 11, title: 'Repair & Maintenance Register', punjabiTitle: 'ਮੁਰੰਮਤ ਰਜਿਸਟਰ', description: 'Repair history, costs and service records.' },
  { id: 'outward_challan', number: 12, title: 'Outward Challan Register', punjabiTitle: 'ਬਾਹਰ ਭੇਜਣ ਦਾ ਰਜਿਸਟਰ', description: 'Materials sent outside for repair or authorised purposes.' },
  { id: 'inward_challan', number: 13, title: 'Inward Challan Register', punjabiTitle: 'ਵਾਪਸ ਪ੍ਰਾਪਤੀ ਰਜਿਸਟਰ', description: 'Materials received back after repair or temporary movement.' },
  { id: 'depreciation', number: 14, title: 'Depreciation Register', punjabiTitle: 'ਘਟਦੀ ਕੀਮਤ ਰਜਿਸਟਰ', description: 'Asset value and financial-year depreciation schedules.' },
  { id: 'physical_verification', number: 15, title: 'Physical Verification Register', punjabiTitle: 'ਭੌਤਿਕ ਪੜਤਾਲ ਰਜਿਸਟਰ', description: 'Physical stock counts, asset scans and certification.' },
  { id: 'stock_adjustment', number: 16, title: 'Stock Adjustment Register', punjabiTitle: 'ਸਟਾਕ ਸੋਧ ਰਜਿਸਟਰ', description: 'Approved shortages, excesses and quantity corrections.' },
  { id: 'condemnation_disposal', number: 17, title: 'Condemnation & Disposal Register', punjabiTitle: 'ਨਕਾਰਾ ਸਮੱਗਰੀ ਅਤੇ ਨਿਪਟਾਰਾ ਰਜਿਸਟਰ', description: 'Unserviceable assets and approved disposal records.' },
  { id: 'warranty_amc', number: 18, title: 'Warranty & AMC Register', punjabiTitle: 'ਵਾਰੰਟੀ ਅਤੇ ਸਾਲਾਨਾ ਰੱਖ-ਰਖਾਅ ਰਜਿਸਟਰ', description: 'Warranty periods, service contracts and expiry reminders.' },
];
