import { getAiProviderDiagnostics, requestAdvisoryChatCompletion, type Provider } from '@/lib/ai/provider-router';
import { functionsForPortal, routeTaskToEngine } from '@/lib/ai/function-registry';
import { getRequestPrincipal } from '@/lib/api-auth';
import { resolvePortalId } from '@/lib/portal-registry';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

const VALID_PROVIDERS = new Set<Provider>(['vercel_gateway']);

async function resolveConfiguredProviders(oidcTokenHeader?: string | null) {
  const base = getAiProviderDiagnostics(oidcTokenHeader);
  try {
    const { credentials, loadPolicy } = await import('@/lib/ai/server-policy');
    const policy = await loadPolicy();
    return { policyAvailable: true, providers: base.map((item) => {
      const savedCreds = credentials(item.provider as Provider, policy, false, oidcTokenHeader);
      const savedModel = policy.models?.[item.provider as Provider];
      return {
        ...item,
        configured: Boolean(savedCreds),
        model: savedModel || item.model,
      };
    }) };
  } catch (error) {
    console.warn('[AI Connect] Saved provider policy unavailable:', error instanceof Error ? error.name : 'Unknown error');
    return { policyAvailable: false, providers: base };
  }
}

export async function GET(req: Request) {
  let principal: Awaited<ReturnType<typeof getRequestPrincipal>> = null;
  try {
    principal = await getRequestPrincipal(req);
  } catch {
    principal = null;
  }
  if (!principal) {
    return Response.json({ error: 'Authentication required' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }

  const portal = resolvePortalId(principal.role, principal.profile?.role);
  let twoFactorOk = false;
  try {
    twoFactorOk = await hasCompletedAccountingTwoFactor(req, principal);
  } catch {
    twoFactorOk = false;
  }
  if (!portal || portal === 'student' || !twoFactorOk) {
    return Response.json(
      { error: 'AI Connect Centre is unavailable for this portal or session.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const oidcToken = req.headers.get('x-vercel-oidc-token');
  let providers = getAiProviderDiagnostics(oidcToken);
  let policyAvailable = false;
  try {
    const resolved = await resolveConfiguredProviders(oidcToken);
    providers = resolved.providers;
    policyAvailable = resolved.policyAvailable;
  } catch {
    policyAvailable = false;
  }
  const functions = functionsForPortal(portal);

  return Response.json(
    {
      ok: true,
      portal,
      branchId: principal.branchId || null,
      providers,
      policyAvailable,
      functions,
      governance: {
        readOnlyAdvisory: true,
        noAutonomousFinancialWrites: true,
        sensitiveDataLocalFirst: true,
        promptInjectionProtection: true,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  let principal: Awaited<ReturnType<typeof getRequestPrincipal>> = null;
  try {
    principal = await getRequestPrincipal(req);
  } catch {
    principal = null;
  }
  if (!principal) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const portal = resolvePortalId(principal.role, principal.profile?.role);
  let twoFactorOk = false;
  try {
    twoFactorOk = await hasCompletedAccountingTwoFactor(req, principal);
  } catch {
    twoFactorOk = false;
  }
  if (!portal || portal === 'student' || !twoFactorOk) {
    return Response.json({ error: 'AI Connect Centre is unavailable for this portal or session.' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || '');

  if (action === 'test_provider') {
    const requestedProvider = String(body?.provider || '') as Provider;
    if (!VALID_PROVIDERS.has(requestedProvider)) {
      return Response.json({ error: 'Select a valid AI provider.' }, { status: 400 });
    }
    const oidcToken = req.headers.get('x-vercel-oidc-token');
    const result = await requestAdvisoryChatCompletion({
      module: 'diagnostics',
      actor: principal.uid || 'user',
      testProvider: requestedProvider,
      systemPrompt: 'Respond with OK for synthetic AI Connect Centre connectivity verification.',
      userPayload: 'Synthetic health check: reply OK.',
      oidcToken,
    });
    return Response.json({
      ok: result.ok,
      provider: result.provider,
      model: result.model,
      status: result.status,
      latencyMs: result.latencyMs,
      correlationId: result.correlationId || null,
      fallbackReason: result.fallbackReason || null,
    });
  }

  if (action === 'route_command') {
    const query = String(body?.query || '').toLowerCase();
    const oidcToken = req.headers.get('x-vercel-oidc-token');
    const diagnostics = await resolveConfiguredProviders(oidcToken);
    const providers = diagnostics.policyAvailable
      ? diagnostics.providers.filter((p) => p.configured).map((p) => p.provider)
      : [];
    const matched =
      functionsForPortal(portal).find((fn) =>
        query.includes(fn.module.toLowerCase()) ||
        query.includes(fn.id.toLowerCase()) ||
        (query.includes('fee') && fn.id === 'getFeeOutstanding') ||
        (query.includes('salary') && fn.id === 'analysePayroll') ||
        (query.includes('attendance') && fn.id === 'reconcileAttendance') ||
        (query.includes('tally') && fn.id === 'suggestLedgerMapping') ||
        (query.includes('budget') && fn.id === 'analyseBudgetVariance') ||
        (query.includes('substitution') && fn.id === 'suggestSubstitution')
      );
    if (!matched) return Response.json({ error: 'No authorized ERP function matches this command.' }, { status: 404 });

    const selectedEngine = routeTaskToEngine(matched, {
      internetAvailable: true,
      configuredProviders: providers,
    });

    return Response.json({
      ok: true,
      matchedFunction: matched,
      selectedEngine,
      advisoryOnly: true,
    });
  }

  return Response.json({ error: 'Unsupported AI Connect action' }, { status: 400 });
}
