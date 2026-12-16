# SGPC Ledger — Vercel AI Gateway
## Production installation
1. In Vercel AI Gateway → API Keys, create a team key. Never paste it into chat, Git, browser code, Electron, or the ERP's settings.
2. In the SGPC Ledger Vercel project → Settings → Environment Variables, set the secret `AI_GATEWAY_API_KEY` and non-secret `SGPC_AI_MODE=single_gateway` for Production. The explicit mode prevents accidental direct-provider fallback if the key is removed.
3. Optional deployment-managed IDs: `SGPC_AI_GATEWAY_MODEL` for advisory text and `SGPC_AI_GATEWAY_VISION_MODEL` for OCR; both default to `openai/gpt-4o-mini`. Use a compatible, approved gateway model ID (creator/model). Review input/output capabilities, privacy and prices before changing either.
4. Configure Gateway team budgets and spend limits, then redeploy. In AI Connect Centre, verify the Vercel AI Gateway card and run Test Connection and model discovery. Run synthetic text and approved test OCR; verify other existing workflows, permissions and fallbacks before production use.
5. Only after verification, revoke unused legacy inference keys. Firebase, Gmail, payment and other independent integration credentials remain necessary.

## Behavior and limitations
- All centralized advisory calls use the fixed https://ai-gateway.vercel.sh/v1/chat/completions endpoint when gateway mode is active. No direct-provider backup is attempted, even when legacy credentials remain configured. The gateway handles provider routing.
- Existing Firestore policy, module/privacy restrictions, institution-local-only rules, usage reservations and approval boundaries are preserved. If Firestore or quota reservation fails, no inference is sent. The key cannot repair unrelated application or Firebase failures.
- Restricted local tasks use deterministic fallback in this hosted single-key mode. Cloud OCR is only permitted under existing policy; an administrator must verify applicable data transfer requirements. This change does not certify redaction or regulatory compliance.
- Provider/model ID is recorded in existing activity logs; spend values remain estimates from the configured rate. Set a conservative rate covering all deployed models if using ERP text spending caps. Existing image spending caps deny image requests; Vercel-side budget controls are recommended. Pricing and supported models are not guaranteed.
- Model discovery lists available IDs, not authorization to send restricted data. Model configuration is deployment-managed and changes require redeployment.
- The change does not revive retired flows, introduce AI payment/write permissions, implement new speech/video/image generation features, or eliminate Firebase/Gmail/payment credentials.
- Run `node --test scripts/ai-routing.test.js` and the existing production build/test gates. A successful mock test is not proof that a production credential works.
