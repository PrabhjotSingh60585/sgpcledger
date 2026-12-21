import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { resolvePortalId } from '@/lib/portal-registry';
import { functionsForPortal } from '@/lib/ai/function-registry';
import {
  discoverGatewayModels,
  resolveVercelGatewayCredential,
  runGatewayCompletion,
  type GatewayModule,
} from '@/lib/ai/gateway-client';
import {
  getRecentGatewayEvents,
  loadGatewayPolicy,
  logGatewayEvent,
  saveGatewayPolicy,
} from '@/lib/ai/gateway-policy';
import { forwardToCloudGateway } from '@/lib/ai/gateway-desktop';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function isPolicyEditorRole(role?: string | null): boolean {
  const normalized = String(role || '').toLowerCase().trim();
  return ['developer', 'superadmin', 'super-admin', 'admin'].includes(normalized);
}

export async function GET(req: Request) {
  const remote = await forwardToCloudGateway(req, '/api/ai/gateway');
  if (remote) return remote;

  if (!/^Bearer\s+\S+$/i.test(req.headers.get('authorization') || '')) {
    return Response.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  if (!getAdminAuth() || !getAdminDb()) {
    return Response.json(
      { ok: false, error: 'Firebase Admin is not initialized on the server.' },
      { status: 503, headers: NO_STORE }
    );
  }

  let principal: Awaited<ReturnType<typeof getRequestPrincipal>> = null;
  try {
    principal = await getRequestPrincipal(req);
  } catch {
    principal = null;
  }
  if (!principal) {
    return Response.json(
      { ok: false, error: 'Firebase session is invalid or expired. Sign in again.' },
      { status: 401, headers: NO_STORE }
    );
  }

  const portal = resolvePortalId(principal.role, principal.profile?.role);
  if (!portal || portal === 'student') {
    return Response.json(
      { ok: false, error: 'AI Connect Centre is not available for this portal.' },
      { status: 403, headers: NO_STORE }
    );
  }

  const oidcToken = req.headers.get('x-vercel-oidc-token');
  const credential = resolveVercelGatewayCredential(oidcToken);
  const policyState = await loadGatewayPolicy();
  const canEditPolicy = isPolicyEditorRole(principal.profile?.role || principal.role);
  const url = new URL(req.url);
  const forceRefresh = url.searchParams.get('refresh') === '1';
  const modelDiscovery = credential.token
    ? await discoverGatewayModels({ oidcToken, forceRefresh })
    : { ok: false, models: [], fetchedAt: new Date().toISOString(), cached: false, error: 'No Vercel AI Gateway credential detected.' };
  const recentEvents = canEditPolicy ? await getRecentGatewayEvents(20) : [];

  return Response.json(
    {
      ok: true,
      health: {
        firebaseSession: { ok: true, portal, role: principal.profile?.role || principal.role },
        firestorePolicy: { ok: policyState.ok, error: policyState.error || null },
        vercelGateway: {
          ok: Boolean(credential.token),
          credentialSource: credential.source,
          modelsOk: modelDiscovery.ok,
          modelCount: modelDiscovery.models.length,
          error: modelDiscovery.error || null,
        },
      },
      canEditPolicy,
      policy: policyState.policy,
      models: modelDiscovery.models,
      modelsFetchedAt: modelDiscovery.fetchedAt,
      functions: functionsForPortal(portal),
      recentEvents,
    },
    { headers: NO_STORE }
  );
}

export async function POST(req: Request) {
  const remote = await forwardToCloudGateway(req, '/api/ai/gateway');
  if (remote) return remote;

  if (!/^Bearer\s+\S+$/i.test(req.headers.get('authorization') || '')) {
    return Response.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  let principal: Awaited<ReturnType<typeof getRequestPrincipal>> = null;
  try {
    principal = await getRequestPrincipal(req);
  } catch {
    principal = null;
  }
  if (!principal) {
    return Response.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const portal = resolvePortalId(principal.role, principal.profile?.role);
  if (!portal || portal === 'student') {
    return Response.json({ ok: false, error: 'AI Connect Centre is not available for this portal.' }, { status: 403, headers: NO_STORE });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body?.action || '');
  const oidcToken = req.headers.get('x-vercel-oidc-token');

  if (action === 'test') {
    const policyState = await loadGatewayPolicy();
    const model =
      typeof body?.model === 'string' && body.model.trim()
        ? body.model.trim()
        : policyState.policy.primaryModel;
    const result = await runGatewayCompletion({
      module: 'diagnostics',
      systemPrompt: 'Reply strictly with OK for a synthetic Vercel AI Gateway health test.',
      userPrompt: 'Ping',
      primaryModel: model,
      disableFailover: true,
      maxTokens: 16,
      oidcToken,
    });
    await logGatewayEvent({
      module: 'diagnostics',
      actor: principal.uid || 'user',
      model: result.model,
      ok: result.ok,
      latencyMs: result.latencyMs,
      totalTokens: result.totalTokens,
      correlationId: result.correlationId,
      error: result.error,
    });
    return Response.json(result, { status: result.ok ? 200 : 502, headers: NO_STORE });
  }

  if (action === 'save_policy') {
    if (!isPolicyEditorRole(principal.profile?.role || principal.role)) {
      return Response.json(
        { ok: false, error: 'Only Admin or Developer users can update AI Gateway settings.' },
        { status: 403, headers: NO_STORE }
      );
    }
    const saved = await saveGatewayPolicy(body?.policy, principal.uid || 'user');
    return Response.json(saved, { status: saved.ok ? 200 : 400, headers: NO_STORE });
  }

  if (action === 'complete') {
    const policyState = await loadGatewayPolicy();
    if (policyState.policy.paused) {
      return Response.json({ ok: false, error: 'AI Gateway is currently paused by policy.' }, { status: 403, headers: NO_STORE });
    }
    const mod = String(body?.module || 'copilot') as GatewayModule;
    if (mod !== 'diagnostics' && policyState.policy.disabledModules.includes(mod as never)) {
      return Response.json({ ok: false, error: `AI module "${mod}" is disabled by policy.` }, { status: 403, headers: NO_STORE });
    }
    const userPrompt = String(body?.prompt || '').trim();
    if (!userPrompt) {
      return Response.json({ ok: false, error: 'Prompt is required.' }, { status: 400, headers: NO_STORE });
    }
    const result = await runGatewayCompletion({
      module: mod,
      systemPrompt:
        typeof body?.systemPrompt === 'string' && body.systemPrompt.trim()
          ? body.systemPrompt.trim()
          : 'You are the SGPC Ledger advisory assistant. Be concise and accurate. Never claim to perform financial writes.',
      userPrompt,
      primaryModel: policyState.policy.primaryModel,
      backupModel: policyState.policy.backupModel,
      jsonMode: Boolean(body?.jsonMode),
      oidcToken,
    });
    await logGatewayEvent({
      module: mod,
      actor: principal.uid || 'user',
      model: result.model,
      ok: result.ok,
      latencyMs: result.latencyMs,
      totalTokens: result.totalTokens,
      correlationId: result.correlationId,
      error: result.error,
    });
    return Response.json(result, { status: result.ok ? 200 : 502, headers: NO_STORE });
  }

  return Response.json({ ok: false, error: 'Unsupported action.' }, { status: 400, headers: NO_STORE });
}
