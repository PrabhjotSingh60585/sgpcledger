import { NextResponse, type NextRequest } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';
import { parseVoiceCommand, type VoiceLanguage } from '@/lib/nextgen/voice-intents';
import {
  VOICE_ROUTER_SYSTEM_PROMPT,
  pickVoiceIntent,
  routedCommandText,
  voiceIntentMenu,
} from '@/lib/ai/voice-router';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * AI Connect routing for voice.
 *
 * The deterministic parser runs first and costs nothing. Only a phrase it
 * cannot match is sent to the configured AI provider, and the provider may
 * only return one id from the fixed screen list. The server rebuilds the
 * command from that id, so the model can never invent a route or an action.
 */

function isLanguage(value: unknown): value is VoiceLanguage {
  return value === 'en' || value === 'hi' || value === 'pa';
}

export async function POST(request: NextRequest) {
  const auth = getAdminAuth();
  if (!auth) {
    return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 });
  }

  const header = request.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'Sign in to use voice routing.' }, { status: 401 });
  }
  let actor = '';
  try {
    const decoded = await auth.verifyIdToken(token);
    actor = String(decoded.uid || '');
  } catch {
    return NextResponse.json({ error: 'Your session is not valid. Sign in again.' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { transcript?: unknown; language?: unknown; pathname?: unknown }
    | null;
  if (!body) {
    return NextResponse.json({ error: 'Send a JSON body.' }, { status: 400 });
  }

  const transcript = String(body.transcript ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!transcript) {
    return NextResponse.json({ error: 'Say or type a command.' }, { status: 400 });
  }
  const language: VoiceLanguage = isLanguage(body.language) ? body.language : 'en';
  const pathname = typeof body.pathname === 'string' && body.pathname.startsWith('/dashboard')
    ? body.pathname.slice(0, 300)
    : null;

  const local = parseVoiceCommand(transcript, language, { pathname });
  if (local.status !== 'unclear') {
    return NextResponse.json({ result: local, routedBy: 'local' });
  }

  try {
    const [{getRequestPrincipal},{hasCompletedAccountingTwoFactor}] = await Promise.all([
      import('@/lib/api-auth'), import('@/lib/accounting-auth'),
    ]);
    const principal = await getRequestPrincipal(request);
    if (!principal || principal.uid !== actor || !await hasCompletedAccountingTwoFactor(request,principal)) {
      return NextResponse.json({ result: local, routedBy: 'local' });
    }
    if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
      const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
      const remote = await forwardDesktopAiRequest(new Request(request.url, {
        method:'POST',headers:{Authorization:header,'Content-Type':'application/json'},
        body:JSON.stringify({transcript,language,pathname}),
      }), '/api/ai/voice', true);
      if (remote) return remote;
    }
    const { requestAdvisoryChatCompletion } = await import('@/lib/ai/provider-router');
    const completion = await requestAdvisoryChatCompletion({
      systemPrompt: `${VOICE_ROUTER_SYSTEM_PROMPT}\n\nAllowed ids:\n${voiceIntentMenu()}`,
      userPayload: JSON.stringify({ command: transcript, language }),
      module: 'copilot',
      actor: principal.uid,
      institution: principal.branchId || (principal.isBranch ? principal.uid : undefined),
      jsonResponse: true,
      temperature: 0,
    });

    const intentId = completion.ok ? pickVoiceIntent(completion.text) : null;
    const phrase = intentId ? routedCommandText(intentId, language) : null;
    if (phrase) {
      const routed = parseVoiceCommand(phrase, language, { pathname });
      if (routed.status === 'ready') {
        return NextResponse.json({
          result: { ...routed, transcript: local.transcript, spokenReply: routed.spokenReply || routed.message },
          routedBy: 'ai',
        });
      }
    }
  } catch {
    /* An AI failure never blocks the command; the local answer is returned. */
  }

  return NextResponse.json({ result: local, routedBy: 'local' });
}
