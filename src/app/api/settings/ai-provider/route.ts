import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { DEFAULT_MODEL, getRuntimeAiConfig, saveRuntimeAiConfig, clearRuntimeAiConfig } from '@/lib/ai/runtime-config';

export const dynamic = 'force-dynamic';

async function authorize(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return { response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }) };
  if (!principal.isSuperAdmin) return { response: NextResponse.json({ error: 'Only a Super Administrator can manage AI provider credentials.' }, { status: 403 }) };
  return { principal };
}

export async function GET(request: Request) {
  const auth = await authorize(request);
  if ('response' in auth) return auth.response;
  try {
    const config = await getRuntimeAiConfig();
    return NextResponse.json({ success: true, configured: config.configured, model: config.model, keyHint: config.apiKey ? `••••••••${config.apiKey.slice(-4)}` : '' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Could not load AI settings.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await authorize(request);
  if ('response' in auth) return auth.response;
  try {
    const body = await request.json();
    const apiKey = String(body.apiKey || '').trim();
    const model = String(body.model || DEFAULT_MODEL).trim();
    if (apiKey.length > 500 || !/^[\w./:-]{1,160}$/.test(model)) {
      return NextResponse.json({ error: 'Enter a valid NVIDIA API key and model name.' }, { status: 400 });
    }
    if (!apiKey && !body.keepExisting) {
      return NextResponse.json({ error: 'Enter a new API key, or choose to keep the saved key.' }, { status: 400 });
    }
    await saveRuntimeAiConfig(apiKey, model);
    const config = await getRuntimeAiConfig();
    return NextResponse.json({ success: true, configured: config.configured, model: config.model, keyHint: config.apiKey ? `••••••••${config.apiKey.slice(-4)}` : '' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Could not save AI settings.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await authorize(request);
  if ('response' in auth) return auth.response;
  try {
    await clearRuntimeAiConfig();
    return NextResponse.json({ success: true, configured: false });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Could not clear AI settings.' }, { status: 500 });
  }
}
