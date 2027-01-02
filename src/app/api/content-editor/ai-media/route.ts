import { NextResponse } from 'next/server';
import { getAdminRequestContext, getRequestPrincipal } from '@/lib/api-auth';
import {
  DEFAULT_TEXT_MODEL,
  VERCEL_GATEWAY_BASE_URL,
  describeGatewayHttpError,
  isValidGatewayModelId,
  redactSensitiveText,
  resolveVercelGatewayCredential,
} from '@/lib/ai/gateway-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

const RECOMMENDED_IMAGE_MODELS = [
  { id: 'openai/gpt-image-1', label: 'OpenAI GPT Image 1' },
  { id: 'black-forest-labs/flux-schnell', label: 'FLUX Schnell (Fast)' },
  { id: 'google/imagen-3.0-generate-002', label: 'Google Imagen 3' },
];

const ALLOWED_SIZES = new Set(['1024x1024', '1024x1792', '1792x1024', '1024x1536', '1536x1024']);

async function requireAuthenticatedCaller(req: Request) {
  const adminCtx = await getAdminRequestContext(req);
  if (adminCtx) return adminCtx;
  return getRequestPrincipal(req);
}

export async function GET(req: Request) {
  const caller = await requireAuthenticatedCaller(req);
  if (!caller) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }
  const cred = resolveVercelGatewayCredential(req.headers.get('x-vercel-oidc-token'));
  return NextResponse.json(
    {
      ok: true,
      gatewayConfigured: Boolean(cred.token),
      credentialSource: cred.source,
      textModel: DEFAULT_TEXT_MODEL,
      imageModels: RECOMMENDED_IMAGE_MODELS,
    },
    { headers: NO_STORE }
  );
}

export async function POST(req: Request) {
  const caller = await requireAuthenticatedCaller(req);
  if (!caller) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
  }

  const action = String(body.action || '').trim();
  const correlationId = `ce-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const cred = resolveVercelGatewayCredential(req.headers.get('x-vercel-oidc-token'));

  if (!cred.token) {
    return NextResponse.json(
      {
        ok: false,
        gatewayConfigured: false,
        error: 'Vercel AI Gateway is not configured on this server. Set AI_GATEWAY_API_KEY (or OIDC) to enable live AI generation.',
        correlationId,
      },
      { status: 503, headers: NO_STORE }
    );
  }

  if (action === 'generate_image') {
    const rawPrompt = redactSensitiveText(String(body.prompt || '').trim()).slice(0, 1000);
    if (rawPrompt.length < 5) {
      return NextResponse.json(
        { ok: false, error: 'Enter an image prompt of at least 5 characters.' },
        { status: 400, headers: NO_STORE }
      );
    }
    const requestedModel = String(body.model || RECOMMENDED_IMAGE_MODELS[0].id).trim();
    if (!isValidGatewayModelId(requestedModel)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid Gateway model ID. Use creator/model format.' },
        { status: 400, headers: NO_STORE }
      );
    }
    const requestedSize = String(body.size || '1024x1024').trim();
    const size = ALLOWED_SIZES.has(requestedSize) ? requestedSize : '1024x1024';

    try {
      const upstream = await fetch(`${VERCEL_GATEWAY_BASE_URL}/images/generations`, {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${cred.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: requestedModel,
          prompt: rawPrompt,
          size,
          n: 1,
        }),
      });
      const data = (await upstream.json().catch(() => null)) as {
        data?: Array<{ b64_json?: string; url?: string }>;
        error?: { message?: string };
      } | null;

      if (!upstream.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: describeGatewayHttpError(upstream.status, correlationId, data?.error?.message || null),
            correlationId,
          },
          { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, headers: NO_STORE }
        );
      }

      const first = data?.data?.[0];
      if (!first?.b64_json && !first?.url) {
        return NextResponse.json(
          { ok: false, error: 'AI Gateway returned an empty image payload.', correlationId },
          { status: 502, headers: NO_STORE }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          model: requestedModel,
          size,
          correlationId,
          imageDataUrl: first.b64_json ? `data:image/png;base64,${first.b64_json}` : undefined,
          imageUrl: first.url || undefined,
        },
        { headers: NO_STORE }
      );
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? `AI image request failed: ${err.message}` : 'AI image request failed.',
          correlationId,
        },
        { status: 502, headers: NO_STORE }
      );
    }
  }

  if (action === 'enhance_prompt' || action === 'plan_video') {
    const rawInput = redactSensitiveText(String(body.prompt || '').trim()).slice(0, 1200);
    if (rawInput.length < 4) {
      return NextResponse.json(
        { ok: false, error: 'Enter a short topic or prompt first.' },
        { status: 400, headers: NO_STORE }
      );
    }
    const language = body.language === 'pa' ? 'Punjabi (Gurmukhi)' : 'English';
    const systemPrompt =
      action === 'enhance_prompt'
        ? 'You are a school art director for Baba Ajapal Singh Khalsa Public School (SGPC, Nabha). Expand the user prompt into one vivid, respectful, child-safe visual image prompt suitable for institutional graphics. Do not invent awards or real student names. Reply with only the enhanced prompt text.'
        : `You are a school video producer for Baba Ajapal Singh Khalsa Public School (SGPC, Nabha). Return strict JSON: {"scenes":[{"title":"string","shotType":"Wide|Medium|Close-Up|B-Roll|Title Card|Voice-Over","durationSec":5,"visualNotes":"string","scriptText":"string","overlayTitle":"string"}]}. Generate 4-5 respectful, child-safe scenes in ${language}. Never invent real student names, fake awards, or dates.`;

    try {
      const upstream = await fetch(`${VERCEL_GATEWAY_BASE_URL}/chat/completions`, {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${cred.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: DEFAULT_TEXT_MODEL,
          temperature: action === 'enhance_prompt' ? 0.6 : 0.4,
          max_tokens: 900,
          ...(action === 'plan_video' ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: rawInput },
          ],
        }),
      });
      const data = (await upstream.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      } | null;

      if (!upstream.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: describeGatewayHttpError(upstream.status, correlationId, data?.error?.message || null),
            correlationId,
          },
          { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, headers: NO_STORE }
        );
      }

      const content = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!content) {
        return NextResponse.json(
          { ok: false, error: 'AI Gateway returned empty text.', correlationId },
          { status: 502, headers: NO_STORE }
        );
      }

      if (action === 'enhance_prompt') {
        return NextResponse.json({ ok: true, enhancedPrompt: content, model: DEFAULT_TEXT_MODEL, correlationId }, { headers: NO_STORE });
      }

      const parsed = JSON.parse(content) as { scenes?: unknown[] };
      const scenes = Array.isArray(parsed?.scenes) ? parsed.scenes.slice(0, 8) : [];
      return NextResponse.json({ ok: true, scenes, model: DEFAULT_TEXT_MODEL, correlationId }, { headers: NO_STORE });
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? `AI request failed: ${err.message}` : 'AI request failed.',
          correlationId,
        },
        { status: 502, headers: NO_STORE }
      );
    }
  }

  return NextResponse.json({ ok: false, error: `Unsupported action: ${action}` }, { status: 400, headers: NO_STORE });
}
