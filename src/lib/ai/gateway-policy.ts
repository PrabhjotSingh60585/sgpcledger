import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  DEFAULT_BACKUP_MODEL,
  DEFAULT_TEXT_MODEL,
  DEFAULT_VISION_BACKUP_MODEL,
  DEFAULT_VISION_MODEL,
  isValidGatewayModelId,
} from './gateway-client';

const modelIdSchema = z
  .string()
  .trim()
  .refine(isValidGatewayModelId, 'Use Vercel AI Gateway creator/model ID (e.g. openai/gpt-4o-mini).');

export const gatewayPolicySchema = z.object({
  paused: z.boolean().default(false),
  primaryModel: modelIdSchema.default(DEFAULT_TEXT_MODEL),
  backupModel: modelIdSchema.nullable().default(DEFAULT_BACKUP_MODEL),
  visionModel: modelIdSchema.default(DEFAULT_VISION_MODEL),
  visionBackupModel: modelIdSchema.nullable().default(DEFAULT_VISION_BACKUP_MODEL),
  dailyLimit: z.number().int().min(0).max(100000).default(500),
  monthlyLimit: z.number().int().min(0).max(1000000).default(10000),
  disabledModules: z.array(z.enum(['copilot', 'voice', 'examinations', 'ocr', 'documents'])).default([]),
  updatedAt: z.string().optional(),
  updatedBy: z.string().optional(),
});

export type GatewayPolicy = z.infer<typeof gatewayPolicySchema>;

export const DEFAULT_GATEWAY_POLICY: GatewayPolicy = gatewayPolicySchema.parse({});

export async function loadGatewayPolicy(): Promise<{
  ok: boolean;
  policy: GatewayPolicy;
  error?: string;
}> {
  try {
    const db = getAdminDb();
    if (!db) {
      return {
        ok: false,
        policy: DEFAULT_GATEWAY_POLICY,
        error: 'Firestore Admin database is unavailable.',
      };
    }
    const snap = await db.collection('ai_private').doc('gateway_policy').get();
    if (!snap.exists) {
      return { ok: true, policy: DEFAULT_GATEWAY_POLICY };
    }
    const parsed = gatewayPolicySchema.safeParse(snap.data() || {});
    if (!parsed.success) {
      return { ok: true, policy: DEFAULT_GATEWAY_POLICY };
    }
    return { ok: true, policy: parsed.data };
  } catch (err) {
    return {
      ok: false,
      policy: DEFAULT_GATEWAY_POLICY,
      error: err instanceof Error ? err.message : 'Could not load AI Gateway policy.',
    };
  }
}

export async function saveGatewayPolicy(
  input: unknown,
  actorUid: string
): Promise<{ ok: boolean; policy?: GatewayPolicy; error?: string }> {
  const parsed = gatewayPolicySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid gateway policy.' };
  }
  try {
    const db = getAdminDb();
    if (!db) return { ok: false, error: 'Firestore Admin database is unavailable.' };
    const next: GatewayPolicy = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
      updatedBy: actorUid,
    };
    await db.collection('ai_private').doc('gateway_policy').set(next, { merge: false });
    return { ok: true, policy: next };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save AI Gateway policy.' };
  }
}

export async function logGatewayEvent(entry: {
  module: string;
  actor: string;
  model: string;
  ok: boolean;
  latencyMs: number;
  totalTokens: number | null;
  correlationId: string;
  error?: string;
}): Promise<void> {
  try {
    const db = getAdminDb();
    if (!db) return;
    await db.collection('ai_private').doc('gateway_logs').collection('entries').add({
      ...entry,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Best-effort telemetry only; never fail the AI request.
  }
}

export async function getRecentGatewayEvents(limitCount = 20): Promise<Array<Record<string, unknown>>> {
  try {
    const db = getAdminDb();
    if (!db) return [];
    const snap = await db
      .collection('ai_private')
      .doc('gateway_logs')
      .collection('entries')
      .orderBy('createdAt', 'desc')
      .limit(Math.min(50, Math.max(1, limitCount)))
      .get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch {
    return [];
  }
}
