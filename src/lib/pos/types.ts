/**
 * Provider-neutral POS contracts for SGPC Ledger.
 * Provider adapters must use only bank/manufacturer-approved SDKs and protocols.
 */
export type PosConnectionType = 'ANDROID_SDK' | 'APP_TO_APP' | 'LAN_ECR' | 'WIFI_ECR' | 'USB' | 'SERIAL' | 'CLOUD_API' | 'MANUAL';
export type PosPaymentStatus = 'CREATED' | 'DISPATCHED' | 'PROCESSING' | 'UNKNOWN' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'REVERSED' | 'REFUNDED';
export type PosCapability = 'INITIATE' | 'STATUS_INQUIRY' | 'CANCEL' | 'REFUND' | 'SETTLEMENT';

export interface PosDevice {
  id: string;
  branchId: string;
  providerId: string;
  displayName: string;
  model?: string;
  connectionType: PosConnectionType;
  enabled: boolean;
  merchantId?: string;
  terminalId?: string;
  /** Never store terminal passwords, PIN data, PAN, CVV or cryptographic keys here. */
  config?: Record<string, string | number | boolean>;
}

export interface PosPaymentRequest {
  transactionId: string;
  branchId: string;
  studentId: string;
  feeReference: string;
  amountPaise: number;
  currency: 'INR';
  device: PosDevice;
}

export interface PosProviderResult {
  status: PosPaymentStatus;
  providerTransactionId?: string;
  bankReference?: string;
  authorizationCode?: string;
  responseCode?: string;
  responseMessage?: string;
  /** True only after verification against an authenticated provider source. */
  independentlyVerified: boolean;
  rawReference?: string;
}

export interface PosProviderAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly supportedConnections: readonly PosConnectionType[];
  readonly capabilities: readonly PosCapability[];
  initiate(request: PosPaymentRequest): Promise<PosProviderResult>;
  inquire?(request: PosPaymentRequest): Promise<PosProviderResult>;
  cancel?(request: PosPaymentRequest): Promise<PosProviderResult>;
  refund?(request: PosPaymentRequest & { refundAmountPaise: number }): Promise<PosProviderResult>;
}

export interface PosOrderRecord extends Omit<PosPaymentRequest, 'device'> {
  deviceId: string;
  providerId: string;
  connectionType: PosConnectionType;
  status: PosPaymentStatus;
  providerTransactionId?: string;
  bankReference?: string;
  independentlyVerified: boolean;
  receiptCreated: boolean;
  createdAt: string;
  updatedAt: string;
}
