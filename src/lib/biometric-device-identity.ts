/**
 * Shared Biometric Device Identity Resolver (Stable 1.0)
 *
 * Enforces strict separation between:
 *  - deviceId / cloudDeviceId (cloud/FKWeb device identity)
 *  - serialNumber (physical terminal serial)
 *  - employeeBiometricId (staff punch ID — never interchangeable with device ID)
 *  - branchId (institution owning the device)
 *
 * Never invents a generic fallback like `BIOMETRIC_DEVICE`.
 */

export interface RegisteredBiometricDevice {
  id: string;
  deviceId?: string;
  cloudDeviceId?: string;
  serialNumber?: string;
  deviceName?: string;
  model?: string;
  branchId: string;
  provider?: string;
  protocol?: string;
  status?: string;
}

export interface ExtractedDeviceIdentity {
  rawDeviceId: string | null;
  serialNumber: string | null;
  cloudDeviceId: string | null;
  isPresent: boolean;
}

export type DeviceVerificationResult =
  | { ok: true; device: RegisteredBiometricDevice; matchedField: 'deviceId' | 'cloudDeviceId' | 'serialNumber' | 'id' }
  | { ok: false; code: 'missing_device_identity' | 'device_not_registered' | 'device_inactive' | 'cross_branch_mismatch' | 'employee_id_as_device_id'; message: string };

const GENERIC_PLACEHOLDERS = new Set([
  '',
  'biometric_device',
  'unknown',
  'default',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
  '0',
]);

function cleanRealId(value: unknown): string | null {
  const s = String(value ?? '').trim();
  if (!s) return null;
  if (GENERIC_PLACEHOLDERS.has(s.toLowerCase())) return null;
  return s;
}

/**
 * Extracts real device identity fields without inventing placeholders.
 */
export function extractDeviceIdentity(record: Record<string, unknown>): ExtractedDeviceIdentity {
  const serialNumber = cleanRealId(
    record.DeviceSerialNumber ??
      record.device_sn ??
      record.device_serial ??
      record.serialNumber ??
      record.serialnumber ??
      record.SerialNo ??
      record.serial_no ??
      record.DeviceSN ??
      record.TerminalSN ??
      record.terminal_sn ??
      record.cloud_sn ??
      record.SN ??
      record.sn
  );
  const cloudDeviceId = cleanRealId(
    record.cloudDeviceId ?? record.cloud_device_id ?? record.CloudId ?? record.cloud_id
  );
  const rawDeviceId = cleanRealId(
    record.devId ??
      record.dev_id ??
      record.deviceId ??
      record.device_id ??
      record.DeviceId ??
      record.DevicesId ??
      record.DeviceNo ??
      record.device_no ??
      record.TerminalId ??
      record.terminal_id ??
      record.MachineNo ??
      record.machine_no ??
      record.machine_id ??
      record.deviceNo ??
      serialNumber ??
      cloudDeviceId
  );

  return {
    rawDeviceId,
    serialNumber,
    cloudDeviceId,
    isPresent: Boolean(rawDeviceId || serialNumber || cloudDeviceId),
  };
}

/**
 * Verifies incoming device identity against active registered devices and
 * strictly enforces branch ownership (no cross-branch spoofing).
 */
export function verifyRegisteredDeviceBranch(params: {
  extracted: ExtractedDeviceIdentity;
  authenticatedBranchId: string;
  employeeBiometricId?: string | null;
  devices: RegisteredBiometricDevice[];
}): DeviceVerificationResult {
  const { extracted, authenticatedBranchId, employeeBiometricId, devices } = params;

  if (!extracted.isPresent) {
    return {
      ok: false,
      code: 'missing_device_identity',
      message: 'Rejected: real device ID, cloud ID, or serial number is required (no generic fallback allowed).',
    };
  }

  const empId = cleanRealId(employeeBiometricId);
  if (
    empId &&
    extracted.rawDeviceId &&
    !extracted.serialNumber &&
    !extracted.cloudDeviceId &&
    extracted.rawDeviceId === empId
  ) {
    return {
      ok: false,
      code: 'employee_id_as_device_id',
      message: 'Rejected: employee biometric ID cannot be used as the device ID.',
    };
  }

  const candidates = [
    { value: extracted.serialNumber, field: 'serialNumber' as const },
    { value: extracted.cloudDeviceId, field: 'cloudDeviceId' as const },
    { value: extracted.rawDeviceId, field: 'deviceId' as const },
  ].filter((c): c is { value: string; field: 'serialNumber' | 'cloudDeviceId' | 'deviceId' } => Boolean(c.value));

  let matched: RegisteredBiometricDevice | undefined;
  let matchedField: 'deviceId' | 'cloudDeviceId' | 'serialNumber' | 'id' = 'deviceId';

  for (const cand of candidates) {
    const lower = cand.value.toLowerCase();
    const found = devices.find(
      (d) =>
        cleanRealId(d.serialNumber)?.toLowerCase() === lower ||
        cleanRealId(d.cloudDeviceId)?.toLowerCase() === lower ||
        cleanRealId(d.deviceId)?.toLowerCase() === lower ||
        cleanRealId(d.id)?.toLowerCase() === lower
    );
    if (found) {
      matched = found;
      matchedField = cand.field;
      break;
    }
  }

  if (!matched) {
    return {
      ok: false,
      code: 'device_not_registered',
      message: `Rejected: device "${extracted.rawDeviceId || extracted.serialNumber}" is not registered in biometric_devices.`,
    };
  }

  if (matched.status && matched.status.toLowerCase() !== 'active') {
    return {
      ok: false,
      code: 'device_inactive',
      message: `Rejected: device "${matched.deviceId || matched.serialNumber || matched.id}" is inactive.`,
    };
  }

  if (matched.branchId !== authenticatedBranchId) {
    return {
      ok: false,
      code: 'cross_branch_mismatch',
      message: `Rejected: device belongs to branch "${matched.branchId}", not authenticated branch "${authenticatedBranchId}".`,
    };
  }

  return { ok: true, device: matched, matchedField };
}

/**
 * Detects duplicate active device registrations across deviceId, cloudDeviceId, or serialNumber.
 */
export function detectDuplicateDeviceRegistrations(devices: RegisteredBiometricDevice[]): string[] {
  const seen = new Map<string, string>();
  const duplicates = new Set<string>();

  for (const d of devices) {
    if (d.status && d.status.toLowerCase() !== 'active') continue;
    for (const id of [cleanRealId(d.deviceId), cleanRealId(d.cloudDeviceId), cleanRealId(d.serialNumber)]) {
      if (!id) continue;
      const key = id.toLowerCase();
      const prevOwner = seen.get(key);
      if (prevOwner && prevOwner !== d.id) {
        duplicates.add(id);
      } else {
        seen.set(key, d.id);
      }
    }
  }

  return Array.from(duplicates);
}
