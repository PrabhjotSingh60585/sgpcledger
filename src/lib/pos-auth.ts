import fs from 'fs';
import path from 'path';
import { getAdminDb } from '@/lib/firebase-admin';
import type { PosAuthResult, PosAuthError, DiskPosConfig } from './pos-types';

/**
 * Shared authentication + device resolution for every POS ingest endpoint.
 *
 * Authentication methods (tried in order):
 *   1. Environment variable (POS_API_KEY / POS_KEY / POS_SECRET)
 *   2. Disk config file (pos.config.json)
 *   3. Per-device API key stored in Firestore `pos_devices` collection
 *   4. Global API key stored in Firestore `pos_api_keys` collection
 *
 * The API key can be sent as:
 *   - ?apiKey= or ?key= query parameter
 *   - x-api-key header
 *   - Authorization: Bearer <key> header
 *
 * IP allow-listing is OPT-IN (enabled via POS_ALLOWED_IPS env var or
 * enforceIpWhitelist in the per-device / disk config).
 */

export const POS_FALLBACK_API_KEY = '';

type DiskPosConfigFull = DiskPosConfig & { apiKey?: string };

export function readDiskPosConfig(): DiskPosConfigFull {
  const candidates: string[] = [];
  if (process.env.SGPC_USER_DATA_DIR) {
    candidates.push(path.join(process.env.SGPC_USER_DATA_DIR, 'pos.config.json'));
  }
  if (typeof process.cwd === 'function') {
    candidates.push(path.join(process.cwd(), 'pos.config.json'));
  }
  if (process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'SGPC Ledger', 'pos.config.json'));
  }

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, 'utf-8')) as DiskPosConfigFull;
      }
    } catch (_) {
      // Ignore unreadable / malformed config files and keep looking.
    }
  }
  return {};
}

/** Resolves the API key stored in environment variables or on disk. */
export function getConfiguredPosApiKey(): string {
  return (
    process.env.POS_API_KEY ||
    process.env.POS_KEY ||
    process.env.POS_SECRET ||
    readDiskPosConfig().apiKey ||
    POS_FALLBACK_API_KEY
  );
}

export function extractProvidedPosKey(req: Request): string {
  const url = new URL(req.url);
  const queryKey = url.searchParams.get('apiKey') || url.searchParams.get('key');
  const headerKey = req.headers.get('x-api-key');
  const authorization = req.headers.get('authorization');
  const bearerToken = authorization?.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : '';
  return (queryKey || headerKey || bearerToken || '').trim();
}

export function getClientIp(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('remote-addr') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-vercel-forwarded-for') ||
    'unknown'
  );
}

function isIpAllowed(clientIp: string, allowedIPs: string[]): boolean {
  if (!clientIp || clientIp === 'unknown') return false;
  if (allowedIPs.length === 0) return true;
  return allowedIPs.some((entry) => {
    const trimmed = entry.trim();
    if (!trimmed) return false;
    if (trimmed.includes('/')) {
      const prefix = trimmed.split('/')[0];
      return clientIp.startsWith(prefix.replace(/\.\d+$/, ''));
    }
    return clientIp === trimmed || clientIp.startsWith(trimmed);
  });
}

export function getIpWhitelistPolicy(
  overrideAllowedIPs?: string[],
  overrideEnforce?: boolean
): { enforced: boolean; allowedIPs: string[] } {
  const envAllowed =
    process.env.POS_ALLOWED_IPS ||
    process.env.POS_IP_WHITELIST ||
    '';
  const disk = readDiskPosConfig();
  const allowedIPs = (overrideAllowedIPs ??
    disk.allowedIPs ??
    (envAllowed ? envAllowed.split(',').map((s) => s.trim()) : [])) as string[];
  const enforced =
    overrideEnforce !== undefined
      ? overrideEnforce
      : disk.enforceIpWhitelist === true ||
        process.env.POS_ENFORCE_IP_WHITELIST === 'true' ||
        process.env.POS_ALLOWED_IPS !== undefined;
  return { enforced, allowedIPs };
}

export function buildPosAuthError(result: PosAuthResult): PosAuthError {
  if (result.reason === 'ip_not_allowed') {
    return {
      success: false,
      error: `IP address (${result.clientIp}) is not authorized for POS API access.`,
      hint:
        'IP allow-listing is opt-in. Remove POS_ALLOWED_IPS / enforceIpWhitelist, or add this prefix to the list.',
      status: 403,
    };
  }
  if (result.reason === 'missing_key') {
    return {
      success: false,
      error: 'Unauthorized: Missing POS API Key.',
      hint:
        'Send the key as ?apiKey=YOUR_KEY, x-api-key header, or Authorization: Bearer YOUR_KEY.',
      status: 401,
    };
  }
  return {
    success: false,
    error: 'Unauthorized: Invalid POS API Key.',
    hint:
      'Use the API key shown in POS Device Management, or set POS_API_KEY on the server.',
    status: 401,
  };
}

export function requirePosAuth(req: Request): {
  authenticated: boolean;
  result?: PosAuthResult;
  error?: PosAuthError;
} {
  const providedKey = extractProvidedPosKey(req);
  if (!providedKey) {
    return {
      authenticated: false,
      error: buildPosAuthError({
        authenticated: false,
        branchId: '',
        clientIp: getClientIp(req),
        via: 'none',
        reason: 'missing_key',
      }),
    };
  }
  return { authenticated: true };
}

export type { PosAuthResult, PosAuthError, DiskPosConfig };

/**
 * Authenticates a POS API request and resolves the associated device + branch.
 */
export async function authenticatePosRequest(
  req: Request
): Promise<PosAuthResult> {
  const providedKey = extractProvidedPosKey(req);
  const clientIp = getClientIp(req);

  let authenticated = false;
  let deviceId: string | undefined;
  let branchId = process.env.POS_BRANCH_ID || '';
  let via: PosAuthResult['via'] = 'none';
  let reason = 'missing_key';

  const diskConfig = readDiskPosConfig();
  const diskBranch = diskConfig.branchId || '';

  // 1. Environment / disk global key
  if (!providedKey) {
    return {
      authenticated: false,
      branchId: diskBranch || branchId,
      clientIp,
      via,
      reason: 'missing_key',
    };
  }

  const configuredGlobalKey =
    getConfiguredPosApiKey() || POS_FALLBACK_API_KEY;
  if (providedKey === configuredGlobalKey && providedKey !== '') {
    authenticated = true;
    via = 'env_config_key';
    branchId = diskBranch || branchId;
    reason = 'ok';
  }

  // 2. Per-device API key (Firestore `pos_devices`)
  if (!authenticated) {
    try {
      const db = getAdminDb();
      if (db) {
        const devicesSnapshot = await db
          .collection('pos_devices')
          .where('apiKey', '==', providedKey)
          .where('status', '==', 'active')
          .limit(1)
          .get();
        if (!devicesSnapshot.empty) {
          const deviceDoc = devicesSnapshot.docs[0];
          const deviceData = deviceDoc.data() as any;
          authenticated = true;
          via = 'device_api_key';
          deviceId = deviceDoc.id;
          branchId = deviceData.branchId || branchId;
          reason = 'ok';
        }
      }
    } catch (e: unknown) {
      console.warn('[POS Auth] Firestore device key lookup notice:', (e instanceof Error ? e.message : String(e)));
    }
  }

  // 3. Global Firestore API key (`pos_api_keys` collection)
  if (!authenticated) {
    try {
      const db = getAdminDb();
      if (db) {
        const keysSnapshot = await db
          .collection('pos_api_keys')
          .where('key', '==', providedKey)
          .where('status', '==', 'active')
          .limit(1)
          .get();
        if (!keysSnapshot.empty) {
          authenticated = true;
          via = 'firestore_api_key';
          const keyDoc = keysSnapshot.docs[0];
          const keyData = keyDoc.data() as any;
          branchId = keyData.branchId || branchId;
          reason = 'ok';
          keyDoc.ref.update({ lastUsedAt: new Date().toISOString() }).catch(() => {});
        }
      }
    } catch (e: unknown) {
      console.warn('[POS Auth] Firestore API key lookup notice:', (e instanceof Error ? e.message : String(e)));
    }
  }

  if (!authenticated) {
    return {
      authenticated: false,
      branchId: diskBranch || branchId,
      clientIp,
      via,
      reason: 'invalid_key',
    };
  }

  // IP allow-list (opt-in)
  const { enforced, allowedIPs } = getIpWhitelistPolicy(
    diskConfig.allowedIPs,
    diskConfig.enforceIpWhitelist
  );
  if (enforced && !isIpAllowed(clientIp, allowedIPs)) {
    return {
      authenticated: false,
      branchId,
      clientIp,
      via,
      reason: 'ip_not_allowed',
    };
  }

  // Record last-seen for device-authenticated requests
  if (deviceId) {
    try {
      const db = getAdminDb();
      if (db) {
        await db
          .collection('pos_devices')
          .doc(deviceId)
          .update({ lastSeenAt: new Date().toISOString() })
          .catch(() => {});
      }
    } catch (_) {}
  }

  return { authenticated: true, deviceId, branchId, clientIp, via, reason: 'ok' };
}