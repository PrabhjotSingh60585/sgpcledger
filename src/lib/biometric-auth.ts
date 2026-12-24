import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getAdminDb } from '@/lib/firebase-admin';

/**
 * Shared authentication + branch resolution for every biometric ingest endpoint.
 *
 * Before this module existed `/api/biometric/sync` accepted the API key from
 * environment / `biometric.config.json` / Firestore, while
 * `/api/attendance/biometric/sync` accepted ONLY Firestore `api_keys`. The
 * Settings dialog (attendance-tab) advertises the `/api/attendance/biometric/sync`
 * webhook URL to devices, so any device configured with the local/desktop key
 * was rejected with 401. Both endpoints now share this resolver.
 */

export const FALLBACK_BIOMETRIC_KEY = '';

export type BiometricAuthResult = {
  authenticated: boolean;
  branchId: string;
  clientIp: string;
  via: 'env_config_key' | 'firestore_api_key' | 'none';
  reason: string;
};

type DiskBiometricConfig = {
  apiKey?: string;
  apiEnabled?: boolean;
  allowedIPs?: string[];
  enforceIpWhitelist?: boolean;
};

export function readDiskBiometricConfig(): DiskBiometricConfig {
  const candidates: string[] = [];
  if (process.env.SGPC_USER_DATA_DIR) {
    candidates.push(path.join(process.env.SGPC_USER_DATA_DIR, 'biometric.config.json'));
  }
  if (typeof process.cwd === 'function') {
    candidates.push(path.join(process.cwd(), 'biometric.config.json'));
  }
  if (process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'SGPC Ledger', 'biometric.config.json'));
  }

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, 'utf-8')) as DiskBiometricConfig;
      }
    } catch (_) {
      // Ignore unreadable / malformed config files and keep looking.
    }
  }
  return {};
}

/** Resolves the API key stored in environment variables or on disk. */
export function getConfiguredBiometricApiKey(): string {
  return (
    process.env.BIOMETRIC_API_KEY ||
    process.env.BIOMETRIC_KEY ||
    process.env.BIOMETRIC_SECRET ||
    readDiskBiometricConfig().apiKey ||
    FALLBACK_BIOMETRIC_KEY
  );
}

export function extractProvidedBiometricKey(req: Request): string {
  const url = new URL(req.url);
  const queryKey = url.searchParams.get('apiKey') || url.searchParams.get('key');
  const headerKey = req.headers.get('x-api-key');
  const authorization = req.headers.get('authorization');
  const bearerToken = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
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

/**
 * IP allow-listing is OPT-IN.
 *
 * The repository `biometric.config.json` ships with private-LAN prefixes
 * (127.0.0.1 / 192.168. / 10.) which are meaningless for a hosted deployment,
 * so the whitelist is only enforced when the operator explicitly opts in via
 * `BIOMETRIC_ENFORCE_IP_WHITELIST=true` (or an env allowlist with that flag),
 * or `enforceIpWhitelist: true` in the config file / branch settings. A bare
 * `BIOMETRIC_ALLOWED_IPS` value alone does not block cloud webhook sources.
 */
export function getIpWhitelistPolicy(): { enforced: boolean; allowedIPs: string[] } {
  const disk = readDiskBiometricConfig();
  const enforceFlag = process.env.BIOMETRIC_ENFORCE_IP_WHITELIST;
  const enforceByEnv =
    !!enforceFlag && enforceFlag !== 'false' && enforceFlag !== '0';
  const enforceByDisk = disk.enforceIpWhitelist === true;

  if (enforceByEnv || enforceByDisk) {
    const envList = process.env.BIOMETRIC_ALLOWED_IPS || process.env.BIOMETRIC_IP_WHITELIST || '';
    const envAllowed = envList
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
    const allowed = envAllowed.length > 0 ? envAllowed : (disk.allowedIPs || []).filter(Boolean);
    const allowAll = allowed.includes('*') || allowed.length === 0;
    return { enforced: !allowAll, allowedIPs: allowed };
  }

  return { enforced: false, allowedIPs: [] };
}

function timingSafeKeyEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeClientIp(ip: string): string {
  const trimmed = String(ip || '').trim();
  return trimmed.toLowerCase().startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

export async function isClientIpAllowed(clientIp: string, branchId = ''): Promise<boolean> {
  const normalizedIp = normalizeClientIp(clientIp);
  if (!normalizedIp || normalizedIp === 'unknown') return true; // Cannot evaluate an unknown client.
  const matches = (allowedIPs: string[]) => allowedIPs.some((entry) => {
    const value = normalizeClientIp(entry);
    if (!value) return false;
    if (value === '*') return true;
    // Accept exact addresses, explicit prefix entries ending in '.' or ':', and CIDR /32 entries.
    const [address, mask] = value.split('/');
    if (mask === '32') return normalizedIp === address;
    if (value.endsWith('.') || value.endsWith(':')) return normalizedIp.startsWith(value);
    return normalizedIp === value;
  });

  // A deployment IP list alone does not enforce the allowlist: cloud platforms
  // (RealTime Cloud, Vercel) publish changing addresses. Enforce only when the
  // operator explicitly enables BIOMETRIC_ENFORCE_IP_WHITELIST or the branch
  // config sets enforceIpWhitelist: true.
  const enforceFlag = process.env.BIOMETRIC_ENFORCE_IP_WHITELIST;
  const enforceByEnv =
    !!enforceFlag && enforceFlag !== 'false' && enforceFlag !== '0';
  const deploymentList = process.env.BIOMETRIC_ALLOWED_IPS || process.env.BIOMETRIC_IP_WHITELIST;
  const deploymentPolicy =
    enforceByEnv && deploymentList
      ? deploymentList.split(',').map((entry) => entry.trim()).filter(Boolean)
      : null;
  let branchPolicy: { enforced: boolean; allowedIPs: string[] } | null = null;

  try {
    const db = getAdminDb();
    if (db) {
      let cloudConfig: any = null;
      if (branchId) {
        const branchConfig = await db.collection('system_settings').doc(`biometric_config_${branchId}`).get();
        if (branchConfig.exists) cloudConfig = branchConfig.data();
      }
      if (!cloudConfig) {
        const globalConfig = await db.collection('system_settings').doc('biometric_config').get();
        if (globalConfig.exists) cloudConfig = globalConfig.data();
      }
      if (cloudConfig && Array.isArray(cloudConfig.allowedIPs) && typeof cloudConfig.enforceIpWhitelist === 'boolean') {
        const allowedIPs = cloudConfig.allowedIPs.map((value: unknown) => String(value).trim()).filter(Boolean);
        branchPolicy = {
          enforced: cloudConfig.enforceIpWhitelist && !allowedIPs.includes('*'),
          allowedIPs,
        };
      }
    }
  } catch (error) {
    console.warn('[Biometric Auth] Could not read branch IP policy:', error);
  }

  // The API's setup guidance permits either source to authorize an address.
  // Evaluate both so a saved branch allowlist entry is not defeated by a
  // separate deployment list (and vice versa).
  if (deploymentPolicy?.includes('*') || branchPolicy?.allowedIPs.includes('*')) return true;
  if (deploymentPolicy && matches(deploymentPolicy)) return true;
  if (branchPolicy?.enforced) return matches(branchPolicy.allowedIPs);

  if (deploymentPolicy || branchPolicy) {
    return !deploymentPolicy && !branchPolicy?.enforced;
  }

  const fallbackPolicy = getIpWhitelistPolicy();
  return !fallbackPolicy.enforced || matches(fallbackPolicy.allowedIPs);
}

/**
 * Verifies the API key (environment / disk config key first, then Firestore
 * `api_keys`) and applies the opt-in IP policy.
 */
export async function authenticateBiometricRequest(
  req: Request,
  options: { enforceIpWhitelist?: boolean } = {}
): Promise<BiometricAuthResult> {
  const providedKey = extractProvidedBiometricKey(req);
  const clientIp = getClientIp(req);

  let authenticated = false;
  let branchId = process.env.BIOMETRIC_BRANCH_ID || '';
  let via: BiometricAuthResult['via'] = 'none';

  if (!providedKey) {
    return { authenticated: false, branchId, clientIp, via, reason: 'missing_key' };
  }

  if (timingSafeKeyEqual(providedKey, getConfiguredBiometricApiKey())) {
    authenticated = true;
    via = 'env_config_key';
  }

  if (!authenticated) {
    try {
      const db = getAdminDb();
      if (db) {
        // Keep this to a single-field lookup so newly provisioned projects do
        // not need a composite Firestore index just to authenticate a device.
        const apiKeysSnapshot = await db.collection('api_keys')
          .where('key', '==', providedKey)
          .limit(5)
          .get();
        const activeApiKey = apiKeysSnapshot.docs.find((doc: any) => doc.data()?.status === 'active');

        if (activeApiKey) {
          authenticated = true;
          via = 'firestore_api_key';
          const apiKeyDoc = activeApiKey;
          branchId = apiKeyDoc.data().branchId || branchId;
          apiKeyDoc.ref.update({ lastUsedAt: new Date().toISOString() }).catch(() => {});
        } else {
          // Check system_settings if collection lookup had no match
          const bioConfigSnap = await db.collection('system_settings').doc('biometric_config').get();
          if (bioConfigSnap.exists && bioConfigSnap.data()?.apiKey === providedKey) {
            authenticated = true;
            via = 'firestore_api_key';
            branchId = bioConfigSnap.data()?.branchId || branchId;
          }
        }
      }
    } catch (e: unknown) {
      console.warn('[Biometric Auth] Firestore API key lookup notice:', (e instanceof Error ? e.message : String(e)));
    }
  }

  if (!authenticated) {
    return { authenticated: false, branchId, clientIp, via, reason: 'invalid_key' };
  }

  if (options.enforceIpWhitelist !== false && !(await isClientIpAllowed(clientIp, branchId))) {
    return { authenticated: false, branchId, clientIp, via, reason: 'ip_not_allowed' };
  }

  return { authenticated: true, branchId, clientIp, via, reason: 'ok' };
}

/**
 * Falls back to the branch of the supplied Firestore handle when the API key did
 * not carry one, mirroring the behaviour of the original sync endpoint.
 */
export async function resolveBiometricBranchId(
  preferredBranchId: string,
  db: any
): Promise<string> {
  if (preferredBranchId) return preferredBranchId;
  try {
    if (!db) return 'central';
    const branchSnapshot = await db.collection('branches').limit(1).get();
    if (!branchSnapshot.empty) return branchSnapshot.docs[0].id;
    return 'central';
  } catch (_) {
    return 'central';
  }
}

export function buildBiometricAuthError(result: BiometricAuthResult): {
  success: false;
  error: string;
  hint?: string;
} {
  if (result.reason === 'ip_not_allowed') {
    return {
      success: false,
      error: `IP address (${result.clientIp}) is not authorized for biometric sync.`,
      hint:
        'Add the device public IP to the branch Biometric Setup allowlist, or update BIOMETRIC_ALLOWED_IPS in the deployment environment if that variable is configured.',
    };
  }
  if (result.reason === 'missing_key') {
    return {
      success: false,
      error: 'Unauthorized: Missing Biometric API Key.',
      hint: 'Send the key as ?apiKey=YOUR_KEY, x-api-key header, or Authorization: Bearer YOUR_KEY.',
    };
  }
  return {
    success: false,
    error: 'Unauthorized: Invalid Biometric API Key.',
    hint:
      'Use the API key shown in Attendance > Biometric Integration, or set BIOMETRIC_API_KEY on the server.',
  };
}
