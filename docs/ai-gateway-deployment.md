# SGPC Ledger — single Vercel AI Gateway connection

## Deploy and configure

1. In the SGPC Ledger Vercel project, set **AI_GATEWAY_API_KEY** as a server-only environment variable in Production (and Preview if needed). Optional deployment defaults use **AI_GATEWAY_MODEL**, **AI_GATEWAY_BACKUP_MODEL**, **AI_GATEWAY_VISION_MODEL**, and **AI_GATEWAY_VISION_BACKUP_MODEL** (backward-compatible aliases **SGPC_AI_GATEWAY_MODEL** / **SGPC_AI_GATEWAY_VISION_MODEL** are supported; invalid non-`creator/model` env values fail closed). Redeploy. Do not use NEXT_PUBLIC_, put the key in Git, or distribute it with the Windows application.
2. In Vercel's AI Gateway dashboard, optionally configure and test provider credentials using [Bring Your Own Key](https://vercel.com/docs/ai-gateway/authentication-and-byok/byok). These credentials are managed by Vercel, not the ERP. Verify credit/billing status in Vercel.
3. Open AI Connect Centre → Gateway Settings. Load the live model list; select the primary and backup text models and the primary and backup image-input-capable OCR models. Model IDs use Vercel's creator/model format. Save, then test each saved model. Defaults are OpenAI GPT-4o mini and Google Gemini 2.5 Flash, not assertions of live availability.
4. Review module permissions and limits. Old direct-provider credentials, endpoints, model rates and model identifiers are ignored. Legacy privacy permissions are intersected and a former local-only primary is not automatically migrated to cloud permission. Existing request quotas, pause, module disables and USD caps are preserved. Enter a conservative upper-bound pricing estimate for all approved models if keeping spend caps. Image calls remain unavailable with application-side USD caps, because image tokenization is not reliably estimated.
5. Test a synthetic completion, a non-personal sample OCR image, a public Copilot workflow prompt, examination drafting and voice navigation. Validate the authoritative outputs in the ERP, not the model response alone. Confirm the Vercel dashboard records usage. Connection tests prove text completion only; an image sample verifies OCR compatibility separately.
6. Deploy the identical web/desktop code. Electron's local server forwards supported AI requests to the fixed first-party SGPC Ledger cloud API using the existing Firebase bearer token. The cloud enforces its own auth and policy. No AI key is required on the desktop. Known voice commands and deterministic Copilot reports continue locally; no cloud model is used offline. Update installed desktop versions before testing.

## Retired configuration

After the updated deployment is verified, revoke unused direct provider credentials and remove their AI-only environment variables from Vercel and local configuration. Saving new settings clears the previous encrypted provider credentials and endpoint fields from the ERP policy document; historical usage records remain intact. Revoke provider keys separately at the issuer as appropriate. Do not delete Google OAuth, Firebase, email or payment service credentials.

The Gateway's billed cost is authoritative; the ERP's cost totals are estimates. Fallback attempts are individually reserved and logged under the single Gateway identity with the selected model ID. Authentication errors and ambiguous transport failures are not automatically retried. Only approved backup models are tried after explicit model/unavailability/rate-limit errors.

## Verification

Run `node --test scripts/ai-gateway-only.test.js` (dependency-free Node 24 focused checks), then install the project dependencies and run `node --test scripts/ai-routing.test.js`, `npm run typecheck`, `npm run test:6-0` and the Vercel build. Test a production deployment and Windows installer with a real Vercel credential before treating this migration as stable.
