import type { Firestore } from 'firebase-admin/firestore';
import type { PosDevice, PosOrderRecord, PosPaymentRequest, PosPaymentStatus, PosProviderResult } from './types';
import { PosProviderRegistry } from './registry';

const TERMINAL = new Set<PosPaymentStatus>(['SUCCESS', 'FAILED', 'CANCELLED', 'REVERSED', 'REFUNDED']);
const ALLOWED: Record<PosPaymentStatus, PosPaymentStatus[]> = {
  CREATED: ['DISPATCHED', 'CANCELLED'],
  DISPATCHED: ['PROCESSING', 'UNKNOWN', 'SUCCESS', 'FAILED', 'CANCELLED'],
  PROCESSING: ['UNKNOWN', 'SUCCESS', 'FAILED', 'CANCELLED'],
  UNKNOWN: ['PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED'],
  SUCCESS: ['REVERSED', 'REFUNDED'],
  FAILED: [], CANCELLED: [], REVERSED: [], REFUNDED: [],
};

export function assertPosTransition(from: PosPaymentStatus, to: PosPaymentStatus): void {
  if (from !== to && !ALLOWED[from].includes(to)) {
    throw new Error(`Invalid POS payment transition: ${from} -> ${to}`);
  }
}

export function validatePosDevice(device: PosDevice, expectedBranchId: string): void {
  if (!device.id || !device.branchId || device.branchId !== expectedBranchId) throw new Error('POS device is not assigned to this branch.');
  if (!device.enabled) throw new Error('POS device is disabled.');
  if (!device.providerId || !device.connectionType) throw new Error('POS device configuration is incomplete.');
}

export function validatePosAmount(amountPaise: number): void {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > 1_000_000_000) {
    throw new Error('POS amount must be a positive safe integer in paise.');
  }
}

/**
 * Persists a unique payment intent before any terminal command is dispatched.
 * A repeated idempotency key returns the original order; it never charges again.
 */
export async function createPosOrder(
  db: Firestore,
  input: { idempotencyKey: string; branchId: string; studentId: string; feeReference: string; amountPaise: number; device: PosDevice },
): Promise<{ order: PosOrderRecord; created: boolean }> {
  validatePosDevice(input.device, input.branchId);
  validatePosAmount(input.amountPaise);
  if (!input.idempotencyKey || input.idempotencyKey.length > 120 || !input.studentId || !input.feeReference) {
    throw new Error('A valid idempotency key, student and fee reference are required.');
  }
  const transactionId = input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ref = db.collection('pos_payment_orders').doc(transactionId);
  return db.runTransaction(async tx => {
    const existing = await tx.get(ref);
    if (existing.exists) {
      const order = existing.data() as PosOrderRecord;
      if (order.branchId !== input.branchId || order.studentId !== input.studentId || order.amountPaise !== input.amountPaise || order.deviceId !== input.device.id) {
        throw new Error('Idempotency key was already used for a different payment request.');
      }
      return { order, created: false };
    }
    const now = new Date().toISOString();
    const order: PosOrderRecord = {
      transactionId, branchId: input.branchId, studentId: input.studentId,
      feeReference: input.feeReference, amountPaise: input.amountPaise, currency: 'INR',
      deviceId: input.device.id, providerId: input.device.providerId,
      connectionType: input.device.connectionType, status: 'CREATED',
      independentlyVerified: false, receiptCreated: false, createdAt: now, updatedAt: now,
    };
    tx.create(ref, order);
    return { order, created: true };
  });
}

/**
 * Applies a provider result safely. SUCCESS is rejected unless the adapter
 * confirms independent verification. Receipt creation is intentionally NOT
 * performed here; the existing verified-fee receipt/accounting workflow owns it.
 */
export async function applyPosProviderResult(
  db: Firestore,
  transactionId: string,
  result: PosProviderResult,
): Promise<PosOrderRecord> {
  const ref = db.collection('pos_payment_orders').doc(transactionId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error('POS payment order not found.');
    const current = snap.data() as PosOrderRecord;
    if (result.status === 'SUCCESS' && !result.independentlyVerified) {
      throw new Error('Unverified POS success cannot be recorded as successful.');
    }
    assertPosTransition(current.status, result.status);
    if (current.status === 'SUCCESS' && result.status === 'SUCCESS') return current;
    const updated: PosOrderRecord = {
      ...current, status: result.status,
      providerTransactionId: result.providerTransactionId || current.providerTransactionId,
      bankReference: result.bankReference || current.bankReference,
      independentlyVerified: result.status === 'SUCCESS' ? true : current.independentlyVerified,
      updatedAt: new Date().toISOString(),
    };
    tx.update(ref, updated as unknown as Record<string, unknown>);
    return updated;
  });
}

/** Dispatches once. An uncertain outcome is held for inquiry, never auto-retried. */
export async function dispatchPosPayment(
  db: Firestore,
  registry: PosProviderRegistry,
  request: PosPaymentRequest,
): Promise<PosProviderResult> {
  const adapter = registry.get(request.device.providerId);
  if (!adapter.supportedConnections.includes(request.device.connectionType)) {
    throw new Error('The selected provider adapter does not support this device connection type.');
  }
  if (!adapter.capabilities.includes('INITIATE')) throw new Error('This POS adapter cannot initiate payments.');
  // Persist dispatch state before contacting the terminal. If the process crashes
  // after this point, recovery must inquire about this same transaction ID.
  await applyPosProviderResult(db, request.transactionId, {
    status: 'DISPATCHED', independentlyVerified: false,
  });
  try {
    const result = await adapter.initiate(request);
    await applyPosProviderResult(db, request.transactionId, result);
    return result;
  } catch (error) {
    // Do not infer failure from a transport timeout: the terminal may have charged.
    const unknown: PosProviderResult = {
      status: 'UNKNOWN', independentlyVerified: false,
      responseMessage: error instanceof Error ? error.message : 'POS communication outcome is unknown.',
    };
    await applyPosProviderResult(db, request.transactionId, unknown);
    return unknown;
  }
}
