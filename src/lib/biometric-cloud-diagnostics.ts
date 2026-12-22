/**
 * Unified Cloud Biometric API Diagnostics Helper (Stable 1.0)
 *
 * Enforces honest status reporting:
 * - Never reports "Connected" unless Firestore is healthy AND real cloud sync activity exists.
 * - Never invents undocumented external RealTime pull endpoints.
 */

export type CloudBiometricStatus = 'connected' | 'awaiting_first_sync' | 'misconfigured' | 'error';

export interface CloudDiagnosticsInput {
  firestoreOk: boolean;
  hasApiKey: boolean;
  branchId: string;
  lastDeliveryAt?: string | null;
  lastDeliverySuccess?: boolean;
  lastRecordTimestamp?: string | null;
  recordsReceived?: number;
  recordsSaved?: number;
  recordsDuplicated?: number;
  recordsRejected?: number;
  documentedPullEndpointConfigured?: boolean;
}

export interface CloudDiagnosticsResult {
  status: CloudBiometricStatus;
  label: string;
  mode: 'webhook_push_and_pull' | 'webhook_push_only';
  summary: string;
  branchId: string;
  metrics: {
    lastDeliveryAt: string | null;
    lastRecordTimestamp: string | null;
    received: number;
    saved: number;
    duplicated: number;
    rejected: number;
  };
  deprecatedMethods: string[];
}

export const DEPRECATED_BIOMETRIC_METHODS = [
  'Direct LAN Socket (TCP/IP 4370)',
  'Direct MySQL / XAMPP Connector',
  'Local Python Biometric Bridge',
  'Legacy Realtime FK Server Probe',
  'Duplicate SQL Webhook Paths',
];

export function evaluateCloudBiometricDiagnostics(
  input: CloudDiagnosticsInput
): CloudDiagnosticsResult {
  const mode = input.documentedPullEndpointConfigured ? 'webhook_push_and_pull' : 'webhook_push_only';
  const metrics = {
    lastDeliveryAt: input.lastDeliveryAt || null,
    lastRecordTimestamp: input.lastRecordTimestamp || null,
    received: Math.max(0, Number(input.recordsReceived || 0)),
    saved: Math.max(0, Number(input.recordsSaved || 0)),
    duplicated: Math.max(0, Number(input.recordsDuplicated || 0)),
    rejected: Math.max(0, Number(input.recordsRejected || 0)),
  };

  if (!input.firestoreOk) {
    return {
      status: 'error',
      label: 'Database Unavailable',
      mode,
      summary: 'Firestore attendance store is unreachable. Incoming cloud syncs cannot be saved.',
      branchId: input.branchId,
      metrics,
      deprecatedMethods: DEPRECATED_BIOMETRIC_METHODS,
    };
  }

  if (!input.branchId || !input.hasApiKey) {
    return {
      status: 'misconfigured',
      label: 'Setup Required',
      mode,
      summary: 'Generate and bind a branch API key before enabling cloud webhook synchronization.',
      branchId: input.branchId,
      metrics,
      deprecatedMethods: DEPRECATED_BIOMETRIC_METHODS,
    };
  }

  if (!input.lastDeliveryAt) {
    return {
      status: 'awaiting_first_sync',
      label: 'Awaiting First Sync',
      mode,
      summary:
        mode === 'webhook_push_only'
          ? 'API key is ready. Waiting for the first authenticated POST batch to /api/biometric/sync.'
          : 'Cloud endpoint configured. Waiting for the first verified synchronization.',
      branchId: input.branchId,
      metrics,
      deprecatedMethods: DEPRECATED_BIOMETRIC_METHODS,
    };
  }

  if (input.lastDeliverySuccess === false) {
    return {
      status: 'error',
      label: 'Last Sync Failed',
      mode,
      summary: 'The most recent cloud sync attempt failed. Check authentication credentials and payload format.',
      branchId: input.branchId,
      metrics,
      deprecatedMethods: DEPRECATED_BIOMETRIC_METHODS,
    };
  }

  return {
    status: 'connected',
    label: 'Connected & Verified',
    mode,
    summary: `Verified cloud sync active for branch ${input.branchId}. Saved ${metrics.saved} record(s).`,
    branchId: input.branchId,
    metrics,
    deprecatedMethods: DEPRECATED_BIOMETRIC_METHODS,
  };
}
