/**
 * POS (Point of Sale) device management & secure API foundation types.
 *
 * Mirrors the conventions used by the biometric / ADMS module
 * (src/lib/biometric-auth.ts, src/lib/firebase-admin.ts) so the POS API
 * surface is consistent with the rest of the SGPC Ledger backend.
 */

export type PosDeviceStatus = 'active' | 'inactive' | 'blocked' | 'pending';
export type PosSessionStatus = 'open' | 'closed' | 'voided';
export type PosTransactionType = 'sale' | 'return' | 'void';
export type PosPaymentMethod = 'cash' | 'card' | 'upi' | 'cheque' | 'online';

export type PosPrinterWidth = '80mm' | '58mm' | 'standard';

export type PosDevice = {
  deviceId: string;
  name: string;
  type: 'billing-counter' | 'kiosk' | 'mobile';
  branchId: string;
  branchCode?: string;
  apiKey?: string; // per-device API key (optional, falls back to global key)
  ipWhitelist?: string[]; // opt-in allow-list
  enforceIpWhitelist?: boolean;
  status: PosDeviceStatus;
  printerWidth?: PosPrinterWidth;
  autoPrintReceipt?: boolean;
  terminalModel?: string;
  vendor?: string;
  terminalId?: string;
  merchantId?: string;
  connectionMode?: string;
  ipAddress?: string;
  registeredAt: string;
  lastSeenAt?: string;
  registeredBy?: string;
  notes?: string;
};

export type PosDeviceRegisterInput = {
  name: string;
  type?: PosDevice['type'];
  branchId: string;
  branchCode?: string;
  ipWhitelist?: string[];
  enforceIpWhitelist?: boolean;
  status?: PosDeviceStatus;
  printerWidth?: PosPrinterWidth;
  autoPrintReceipt?: boolean;
  terminalModel?: string;
  notes?: string;
};

export type PosDeviceUpdateInput = Partial<{
  name: string;
  type: PosDevice['type'];
  branchId: string;
  branchCode: string;
  apiKey: string;
  ipWhitelist: string[];
  enforceIpWhitelist: boolean;
  status: PosDeviceStatus;
  printerWidth: PosPrinterWidth;
  autoPrintReceipt: boolean;
  terminalModel: string;
  notes: string;
}>;

export type PosSession = {
  sessionId: string;
  deviceId: string;
  deviceName?: string;
  branchId: string;
  status: PosSessionStatus;
  openedAt: string;
  closedAt?: string;
  openedBy: string;
  openedByName?: string;
  totalAmount: number;
  transactionCount: number;
  notes?: string;
};

export type PosSessionOpenInput = {
  deviceId: string;
  branchId: string;
  openedBy: string;
  openedByName?: string;
  notes?: string;
};

export type PosSessionCloseInput = {
  sessionId: string;
  closedBy?: string;
  notes?: string;
};

export type PosTransaction = {
  transactionId: string;
  sessionId: string;
  deviceId: string;
  branchId: string;
  type: PosTransactionType;
  amount: number;
  paymentMethod: PosPaymentMethod;
  reference?: string; // receipt / invoice number
  customerName?: string;
  processedBy: string;
  processedByName?: string;
  createdAt: string;
  notes?: string;
};

export type PosTransactionInput = {
  sessionId: string;
  deviceId: string;
  branchId: string;
  type: PosTransactionType;
  amount: number;
  paymentMethod: PosPaymentMethod;
  reference?: string;
  customerName?: string;
  processedBy: string;
  processedByName?: string;
  notes?: string;
};

export type PosAuthResult = {
  authenticated: boolean;
  deviceId?: string;
  branchId: string;
  clientIp: string;
  via: 'env_config_key' | 'device_api_key' | 'firestore_api_key' | 'none';
  reason: string;
};

export type PosAuthError = {
  success: false;
  error: string;
  hint?: string;
  status: number;
};

export const FALLBACK_POS_API_KEY = '';

export type DiskPosConfig = {
  apiKey?: string;
  apiEnabled?: boolean;
  allowedIPs?: string[];
  enforceIpWhitelist?: boolean;
  branchId?: string;
};
