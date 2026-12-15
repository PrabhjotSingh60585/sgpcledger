import { NextResponse } from 'next/server';
import { getAiProviderDiagnostics, requestAdvisoryChatCompletion, type Provider } from '@/lib/ai/provider-router';
import { AI_FUNCTION_REGISTRY, routeTaskToEngine } from '@/lib/ai/function-registry';
import { getRequestPrincipal } from '@/lib/api-auth';

const VALID_PROVIDERS = new Set<Provider>([
  'nvidia_nim',
  'openai',
  'groq',
  'mistral',
  'gemini',
  'ollama',
  'huggingface',
  'deepseek',
  'custom',
]);

async function resolveConfiguredProviders() {
  const base = getAiProviderDiagnostics();
  try {
    const { credentials, loadPolicy } = await import('@/lib/ai/server-policy');
    const policy = await loadPolicy();
    return { policyAvailable: true, providers: base.map((item) => {
      const savedCreds = credentials(item.provider as Provider, policy, false);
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
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const portal = String(principal.role || 'branch').toLowerCase();
  const { providers, policyAvailable } = await resolveConfiguredProviders();
  const functions = AI_FUNCTION_REGISTRY.filter(
    (fn) => portal === 'developer' || fn.allowedPortals.includes(portal)
  );

  return NextResponse.json({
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
  });
}

export async function POST(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || '');

  if (action === 'test_provider') {
    const requestedProvider = String(body?.provider || '') as Provider;
    if (!VALID_PROVIDERS.has(requestedProvider)) {
      return NextResponse.json({ error: 'Select a valid AI provider.' }, { status: 400 });
    }
    const result = await requestAdvisoryChatCompletion({
      module: 'diagnostics',
      actor: principal.uid || 'user',
      localOnly: requestedProvider === 'ollama',
      testProvider: requestedProvider,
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
    const diagnostics = await resolveConfiguredProviders();
    const providers = diagnostics.policyAvailable
      ? diagnostics.providers.filter((p) => p.configured).map((p) => p.provider)
      : [];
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
