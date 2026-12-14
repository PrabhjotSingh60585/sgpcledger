import { NextRequest, NextResponse } from 'next/server';
import { getAiProviderDiagnostics, requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { AI_FUNCTION_REGISTRY, routeTaskToEngine } from '@/lib/ai/function-registry';
import { getRequestPrincipal } from '@/lib/api-auth';
import { resolvePortalId } from '@/lib/portal-registry';

function permittedFunctions(portal: string) {
  return AI_FUNCTION_REGISTRY.filter((fn) => portal === 'developer' || fn.allowedPortals.includes(portal));
}

export async function GET(req: NextRequest) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const portal = resolvePortalId(principal.role);
  const functions = portal ? permittedFunctions(portal) : [];
  if (!portal || functions.length === 0) return NextResponse.json({ error: 'AI Connect access denied' }, { status: 403 });
  const providers = getAiProviderDiagnostics();

  return NextResponse.json({
    ok: true,
    portal,
    branchId: principal.branchId || null,
    providers,
    functions,
    governance: {
      readOnlyAdvisory: true,
      noAutonomousFinancialWrites: true,
      sensitiveDataLocalFirst: true,
      promptInjectionProtection: true,
    },
  });
}

export async function POST(req: NextRequest) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const portal = resolvePortalId(principal.role);
  const functions = portal ? permittedFunctions(portal) : [];
  if (!portal || functions.length === 0) return NextResponse.json({ error: 'AI Connect access denied' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || '');

  if (action === 'test_provider') {
    const provider = getAiProviderDiagnostics().find((entry) => entry.provider === body?.provider)?.provider;
    if (!provider) return NextResponse.json({ error: 'Unknown AI provider' }, { status: 400 });
    const result = await requestAdvisoryChatCompletion({
      module: 'diagnostics',
      actor: principal.uid || 'user',
      localOnly: provider === 'ollama',
      testProvider: provider,
      institution: principal.branchId,
      systemPrompt: 'Respond with OK for synthetic AI Connect Centre connectivity verification.',
      userPayload: 'Synthetic health check: reply OK.',
    });
    return NextResponse.json({
      ok: result.ok,
      provider: result.provider,
      model: result.model,
      status: result.status,
      latencyMs: result.latencyMs,
      fallbackReason: result.fallbackReason || null,
    });
  }

  if (action === 'route_command') {
    const query = String(body?.query || '').trim().toLowerCase();
    if (!query) return NextResponse.json({ error: 'Query is required' }, { status: 400 });
    const providers = getAiProviderDiagnostics()
      .filter((p) => p.configured)
      .map((p) => p.provider);
    const matched =
      functions.find((fn) =>
        query.includes(fn.module.toLowerCase()) ||
        query.includes(fn.id.toLowerCase()) ||
        (query.includes('fee') && fn.id === 'getFeeOutstanding') ||
        (query.includes('salary') && fn.id === 'analysePayroll') ||
        (query.includes('attendance') && fn.id === 'reconcileAttendance') ||
        (query.includes('tally') && fn.id === 'suggestLedgerMapping') ||
        (query.includes('budget') && fn.id === 'analyseBudgetVariance') ||
        (query.includes('substitution') && fn.id === 'suggestSubstitution')
      );
    if (!matched) return NextResponse.json({ error: 'No permitted function matches this query' }, { status: 404 });

    const selectedEngine = routeTaskToEngine(matched, {
      internetAvailable: true,
      configuredProviders: providers,
    });

    return NextResponse.json({
      ok: true,
      matchedFunction: matched,
      selectedEngine,
      advisoryOnly: true,
    });
  }

  return NextResponse.json({ error: 'Unsupported AI Connect action' }, { status: 400 });
}
