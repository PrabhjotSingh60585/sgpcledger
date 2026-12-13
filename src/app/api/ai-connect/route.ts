import { NextRequest, NextResponse } from 'next/server';
import { getAiProviderDiagnostics, requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { AI_FUNCTION_REGISTRY, routeTaskToEngine } from '@/lib/ai/function-registry';
import { getRequestPrincipal } from '@/lib/api-auth';

export async function GET(req: NextRequest) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const portal = String(principal.role || 'branch').toLowerCase();
  const providers = getAiProviderDiagnostics();
  const functions = AI_FUNCTION_REGISTRY.filter(
    (fn) => portal === 'developer' || fn.allowedPortals.includes(portal)
  );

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

  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || '');

  if (action === 'test_provider') {
    const result = await requestAdvisoryChatCompletion({
      module: 'diagnostics',
      actor: principal.uid || 'user',
      localOnly: body?.provider === 'ollama',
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
    const query = String(body?.query || '').toLowerCase();
    const providers = getAiProviderDiagnostics()
      .filter((p) => p.configured)
      .map((p) => p.provider);
    const matched =
      AI_FUNCTION_REGISTRY.find((fn) =>
        query.includes(fn.module.toLowerCase()) ||
        query.includes(fn.id.toLowerCase()) ||
        (query.includes('fee') && fn.id === 'getFeeOutstanding') ||
        (query.includes('salary') && fn.id === 'analysePayroll') ||
        (query.includes('attendance') && fn.id === 'reconcileAttendance') ||
        (query.includes('tally') && fn.id === 'suggestLedgerMapping') ||
        (query.includes('budget') && fn.id === 'analyseBudgetVariance') ||
        (query.includes('substitution') && fn.id === 'suggestSubstitution')
      ) || AI_FUNCTION_REGISTRY[0];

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
