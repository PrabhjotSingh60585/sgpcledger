import { getAdminDb } from '@/lib/firebase-admin';

/**
 * Records the most recent webhook delivery per branch so the Online Biometric
 * setup screen can show whether RealTime Cloud pushes actually reach the server
 * and why a push was rejected or skipped. Best-effort only: never throws and
 * never blocks the ingest response.
 */
export type BiometricWebhookStatus = {
  receivedAt: string;
  httpStatus: number;
  success: boolean;
  reason: string;
  via?: string;
  clientIp?: string;
  saved: number;
  duplicates: number;
  invalid: number;
  total: number;
  recordKeys: string[];
  sample: string;
  invalidReasonCounts?: Record<string, number>;
  invalidDetails?: Array<{
    index: number;
    reasonCode: string;
    reason: string;
    receivedKeys: string[];
    sample: string;
  }>;
};

export async function recordBiometricWebhookDelivery(
  branchId: string,
  status: Partial<BiometricWebhookStatus>
): Promise<void> {
  try {
    const db = getAdminDb();
    if (!db) return;
    const docId = `biometric_webhook_status_${branchId || 'unknown'}`;
    await db.collection('system_settings').doc(docId).set(
      {
        branchId: branchId || '',
        receivedAt: new Date().toISOString(),
        httpStatus: status.httpStatus ?? 200,
        success: status.success ?? false,
        reason: status.reason || '',
        via: status.via || '',
        clientIp: status.clientIp || '',
        saved: status.saved ?? 0,
        duplicates: status.duplicates ?? 0,
        invalid: status.invalid ?? 0,
        total: status.total ?? 0,
        recordKeys: status.recordKeys || [],
        sample: status.sample || '',
        invalidReasonCounts: status.invalidReasonCounts || {},
        invalidDetails: Array.isArray(status.invalidDetails)
          ? status.invalidDetails.slice(0, 25)
          : [],
      },
      { merge: false }
    );
  } catch (error: unknown) {
    console.warn(
      '[Biometric Webhook Log] Could not save delivery status:',
      error instanceof Error ? error.message : String(error)
    );
  }
}
