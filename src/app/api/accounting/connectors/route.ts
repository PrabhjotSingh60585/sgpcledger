import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];

export type AccountingConnectorConfig = {
  id: string;
  connectorType: 'tally_prime' | 'tally_bridge' | 'custom_erp_api' | 'approved_file_bridge';
  name: string;
  endpointUrl: string;
  port?: number;
  companyName: string;
  companyGuid?: string;
  branchMapping: Record<string, string>; // branchId -> externalCompany/branch
  financialYear: string;
  status: 'connected' | 'disconnected' | 'testing' | 'error';
  lastPingAt?: string;
  lastSyncAt?: string;
  lastError?: string;
  isReadOnly: boolean;
  autoPostEnabled: boolean;
  twoFactorVerifiedAt?: string;
  configuredBy: string;
  createdAt: string;
  updatedAt: string;
};

/**
 * GET /api/accounting/connectors
 * Returns all active accounting connector configurations with credentials stripped.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Two-factor verification required for connector management.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) {
    return jsonError('Only authorized central finance administrators can access connectors.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  try {
    const snap = await db.collection('accounting_connectors').get();
    const connectors = snap.docs.map(doc => {
      const data = doc.data() as any;
      // Strip any sensitive credentials
      const { clientSecret, apiToken, password, ...safeData } = data;
      return { id: doc.id, ...safeData };
    });

    return NextResponse.json({ success: true, connectors }, {
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch (err: unknown) {
    console.error('[Accounting Connectors GET] Error reading connectors', err);
    return jsonError('Could not retrieve connector configurations.', 500);
  }
}

/**
 * POST /api/accounting/connectors
 * Create, update, or test an ERP / Tally connector configuration securely server-side.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Two-factor verification required for connector configuration.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) {
    return jsonError('Only authorized central finance administrators can configure connectors.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const {
    id,
    action, // 'save' | 'test' | 'toggle_auto_post'
    connectorType = 'tally_prime',
    name,
    endpointUrl,
    port,
    companyName,
    companyGuid,
    branchMapping = {},
    financialYear,
    isReadOnly = true,
    autoPostEnabled = false,
  } = body;

  const connectorId = id || `conn-${Date.now()}`;
  const now = new Date().toISOString();

  // Handle action: test ping
  if (action === 'test') {
    let pingSuccess = false;
    let message = '';
    const cleanUrl = String(endpointUrl || 'http://localhost:9000').trim();

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const pingRes = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/xml' },
        body: '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export Data</TALLYREQUEST><TYPE>Data</TYPE><ID>List of Companies</ID></HEADER><BODY><DESC></DESC></BODY></ENVELOPE>',
        signal: controller.signal
      });
      clearTimeout(timeout);
      pingSuccess = pingRes.ok;
      message = pingSuccess ? 'Connection to Tally/ERP endpoint verified.' : `Endpoint returned HTTP ${pingRes.status}`;
    } catch (e: unknown) {
      pingSuccess = false;
      message = (e as { name?: string; message?: string }).name === 'AbortError' ? 'Connection timed out (4s).' : `Cannot reach endpoint: ${(e as { name?: string; message?: string }).message || 'Network unreachable'}`;
    }

    return NextResponse.json({
      success: pingSuccess,
      pingSuccess,
      message,
      testedAt: now
    });
  }

  // Handle action: save configuration
  if (!name || !endpointUrl || !companyName) {
    return jsonError('Connector Name, Endpoint URL, and Company Name are required.', 400);
  }

  const connectorDocRef = db.collection('accounting_connectors').doc(connectorId);

  const connectorRecord: AccountingConnectorConfig = {
    id: connectorId,
    connectorType,
    name: String(name).trim(),
    endpointUrl: String(endpointUrl).trim(),
    port: port ? Number(port) : 9000,
    companyName: String(companyName).trim(),
    companyGuid: companyGuid ? String(companyGuid).trim() : undefined,
    branchMapping: typeof branchMapping === 'object' ? branchMapping : {},
    financialYear: financialYear || '2026-2027',
    status: 'connected',
    isReadOnly: Boolean(isReadOnly),
    autoPostEnabled: Boolean(autoPostEnabled),
    twoFactorVerifiedAt: now,
    configuredBy: principal.uid,
    createdAt: body.createdAt || now,
    updatedAt: now,
  };

  try {
    await connectorDocRef.set(connectorRecord, { merge: true });

    // Log audit event
    await db.collection('audit_logs').add({
      action: 'ACCOUNTING_CONNECTOR_CONFIGURED',
      module: 'accounting_connectors',
      recordId: connectorId,
      branchId: 'ALL',
      actorUid: principal.uid,
      actorRole: principal.role,
      details: `Configured ${connectorType} connector: ${name} (${companyName})`,
      createdAt: now,
    });

    return NextResponse.json({
      success: true,
      connector: connectorRecord,
      message: `Connector "${name}" configured successfully.`
    });
  } catch (err: unknown) {
    console.error('[Accounting Connectors POST] Error saving connector', err);
    return jsonError(`Failed to save connector: ${(err instanceof Error ? err.message : String(err))}`, 500);
  }
}
