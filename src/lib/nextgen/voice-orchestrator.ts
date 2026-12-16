/**
 * SGPC Ledger — Voice 4.0 shared local-first orchestrator.
 *
 * All voice entry points (floating assistant, Voice Centre, wake word, and
 * typed command box) route through this single orchestrator:
 * 1. Deterministic local parser + authorized registry resolution first.
 * 2. Optional authenticated /api/ai/voice structured fallback ONLY when
 *    unresolved locally AND online AND in an authorized live session.
 * 3. Re-validates portal/branch/2FA/offline permissions on every result.
 */

import { parseVoiceCommand, type VoiceLanguage, type VoiceParseResult } from './voice-intents';
import { isVoiceTargetAuthorized, resolveVoiceNavigation } from './voice-navigation';
import type { VoiceSessionDecision } from './voice-session-policy';

export interface OrchestratorCommandInput {
  transcript: string;
  language: VoiceLanguage;
  pathname: string | null;
  session: VoiceSessionDecision;
  authorizedCommands: ReadonlyArray<{ path: string; label: string; punjabiLabel?: string; module: string; code: string }>;
  reports: ReadonlyArray<{ id: string; title: string; punjabiTitle?: string; registryId?: string }>;
  previousContext: VoiceParseResult | null;
  isOnline: boolean;
  getIdToken?: (() => Promise<string>) | null;
  fetchImpl?: typeof fetch;
}

export interface OrchestratorResult {
  result: VoiceParseResult;
  engineClass: 'local' | 'ai_gateway' | 'denied';
  latencyMs: number;
  fallbackNote?: string;
}

const OFFLINE_UNAVAILABLE_RE = /\b(?:live bank|bank feed|brs live|ocr|scan bill|send email|google sheet|sync now|biometric device)\b/i;

export async function orchestrateVoiceCommand(input: OrchestratorCommandInput): Promise<OrchestratorResult> {
  const started = Date.now();
  const text = String(input.transcript || '').replace(/\s+/g, ' ').trim().slice(0, 300);

  if (!input.session.authorized) {
    return {
      result: {
        status: 'blocked',
        action: null,
        intentId: null,
        label: null,
        route: null,
        href: null,
        params: {},
        exportFormat: undefined,
        matchedKeyword: null,
        steps: [],
        transcript: text,
        language: input.language,
        requiresConfirmation: false,
        sensitive: false,
        message: input.session.reason,
        spokenReply: input.session.reason,
        suggestions: [],
      },
      engineClass: 'denied',
      latencyMs: Date.now() - started,
    };
  }

  let local = parseVoiceCommand(text, input.language, {
    pathname: input.pathname,
    previous: input.previousContext,
  });
  local = resolveVoiceNavigation(local, text, input.authorizedCommands, input.reports);

  if (!input.isOnline && local.status === 'unclear' && OFFLINE_UNAVAILABLE_RE.test(text)) {
    return {
      result: {
        ...local,
        message: 'This live external operation requires internet. You can open cached local registers or saved snapshots instead.',
        spokenReply: 'Live external services need internet. Open a cached register instead.',
      },
      engineClass: 'local',
      latencyMs: Date.now() - started,
    };
  }

  // Only ask /api/ai/voice when unresolved locally AND in an online verified session.
  if (local.status === 'unclear' && input.isOnline && input.session.mode === 'online' && input.getIdToken) {
    try {
      const token = await input.getIdToken();
      if (token) {
        const transport = input.fetchImpl ?? fetch;
        const response = await transport('/api/ai/voice', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            transcript: text,
            language: input.language,
            pathname: input.pathname,
          }),
        });
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (response.ok && (contentType.includes('application/json') || contentType.includes('+json'))) {
          const data = (await response.json()) as { result?: VoiceParseResult; routedBy?: string };
          if (data?.result && data.result.status === 'ready') {
            const candidate = data.result;
            const targetAuthorized =
              candidate.action === 'language' ||
              candidate.action === 'export' ||
              candidate.action === 'read-aloud' ||
              isVoiceTargetAuthorized(candidate, input.authorizedCommands);
            if (targetAuthorized) {
              return {
                result: candidate,
                engineClass: data.routedBy === 'ai' ? 'ai_gateway' : 'local',
                latencyMs: Date.now() - started,
              };
            }
            return {
              result: {
                ...candidate,
                status: 'blocked',
                message: 'That screen is not available under your current portal permissions.',
                spokenReply: '',
              },
              engineClass: 'denied',
              latencyMs: Date.now() - started,
            };
          }
        } else if (!response.ok) {
          return {
            result: local,
            engineClass: 'local',
            latencyMs: Date.now() - started,
            fallbackNote: `Online AI routing unavailable (HTTP ${response.status}); local commands continue working.`,
          };
        }
      }
    } catch {
      return {
        result: local,
        engineClass: 'local',
        latencyMs: Date.now() - started,
        fallbackNote: 'Online AI routing could not be reached; local commands remain active.',
      };
    }
  }

  if (local.status === 'ready') {
    const needsCommandCheck = local.action === 'navigate' || local.action === 'filter' || local.action === 'multi';
    if (needsCommandCheck && (!input.authorizedCommands.length || !isVoiceTargetAuthorized(local, input.authorizedCommands))) {
      return {
        result: {
          ...local,
          status: 'blocked',
          message: 'This screen is not available under your current permissions.',
          spokenReply: '',
        },
        engineClass: 'denied',
        latencyMs: Date.now() - started,
      };
    }
  }

  return {
    result: local,
    engineClass: 'local',
    latencyMs: Date.now() - started,
  };
}
