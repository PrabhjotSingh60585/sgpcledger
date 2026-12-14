# AI Connect Centre 3.0 — Evidence register (AI-00)

Work package: AI-00 "Inventory and evidence audit", P0.
Checked on: 14 December 2026. Branch: `freebuff/42121d3e492b9fe1a2720029`.
Method: read the existing source, routes, rules and tests. No runtime provider call was made. No live data was used.

Status labels: **EXISTS** (working code found), **PARTIAL** (code exists but a required capability is missing), **MISSING** (no code found), **CHECK** (not proven either way).

## 1. Existing AI surfaces

| Area | Evidence | Status |
|---|---|---|
| AI Connect page | `src/app/dashboard/ai-connect/page.tsx` — 4 tabs: Providers, Provider Settings & Keys, ERP Function Registry, Security & Routing Policy | PARTIAL |
| AI Connect API | `src/app/api/ai-connect/route.ts` — `GET` diagnostics, `POST` `test_provider` and `route_command` | PARTIAL |
| Provider adapters | `src/lib/ai/provider-router.ts` — one OpenAI-compatible call path for 9 providers | PARTIAL |
| Policy, keys, spend caps | `src/lib/ai/server-policy.ts` — `ai_private/policy`, encrypted keys, daily/monthly USD caps, attempt counters | PARTIAL |
| Function registry | `src/lib/ai/function-registry.ts` — 10 functions, portal allow-lists, preferred engine | PARTIAL |
| Institution scope + knowledge | `src/lib/ai/institution.ts` — per-institution policy, keyword retrieval scoped by portal | PARTIAL |
| Document OCR | `src/lib/ai/document-scan.ts`, `src/app/api/scan-bill/route.ts` | EXISTS |
| AI task flows | `src/ai/flows/*.ts` — 15 flows (letters, tally, attendance, procurement, audit) | EXISTS |
| AI settings UI | `src/components/integrations/ai-configuration.tsx`, `src/app/api/settings/ai/route.ts`, `.../ai/scheduled/route.ts` | EXISTS |
| Sidebar entry | `src/components/layout/sidebar.tsx:1106` → `/dashboard/ai-connect` | EXISTS |
| Guard test | `scripts/desktop-6-0-stabilization.test.js` (items 14–16) asserts the page, API actions and Bearer token | EXISTS |

## 2. Gap against the plan

| Plan package | Required deliverable | Existing evidence | Gap |
|---|---|---|---|
| AI-01 | Normalized adapter contract, secret migration | One shared `requestAdvisoryChatCompletion` path; encryapted `ai_private/policy.secrets` | No per-provider adapter object, no `discoverModels`/`healthCheck`/`getQuota` interface, no capability preflight. **Started in this change:** `src/lib/ai/contracts.ts`. |
| AI-02 | Provider/model catalogue with versions and rates | `getAiProviderDiagnostics()` returns 9 rows with model IDs from env | No version, licence, region, retirement, capability matrix or catalogue store. |
| AI-03 | Central gateway, permission gate | API checks the principal and filters functions by portal | No per-function permission check inside the gateway, no cross-tenant test, direct calls still exist in `src/ai/flows/*`. |
| AI-04 | Router with exclusions, budgets, breakers | `routeTaskToEngine()` picks the first configured provider; `reserve()` enforces daily/monthly caps | No hard exclusions, no circuit breaker, no reservation expiry, no per-branch or per-function budget, no bounded retry count. |
| AI-05 / AI-06 / AI-07 | Registry for ERP modules | 10 of the planned modules are registered | No input/output schema, data class, cost ceiling, enable flag or unit test per function. |
| AI-08 | Automation and knowledge | `institution.ts` retrieval; scheduled settings route | No automation rules, no event triggers, no job run history, no citation/expiry handling. |
| AI-09 | Evaluation lab | None | MISSING. |
| AI-10 | Usage metering ledger | `logAttempt` writes one activity row with `tokens` and `estimatedUsd` only | No task/attempt split, no per-dimension meter rows, no unknown-cost state. **Started in this change:** `src/lib/ai/metering.ts`. |
| AI-11 | Rate and cost engine | One USD-per-million-token rate per provider in `policy.rates` | No rate card versions, effective dates, currency or credits. **Started in this change:** `src/lib/ai/cost-engine.ts`. |
| AI-12 | Reconciliation, budget reservations | `reserve()` transaction | No invoice import, no adjustments, no per-branch caps, no concurrency test. |
| AI-13 | Savings and ROI | None | MISSING. Calculation helpers now exist in `cost-engine.ts`; no baseline store. |
| AI-14 / AI-15 | 30 reports, PDF/Excel parity | None AI-specific | MISSING. |
| AI-16 | Security, resilience, diagnostics | Key isolation, redaction of email/PAN/identifier, local-only rule, pause switch | No kill switch per provider/branch/function, no error taxonomy, no dead-letter queue. Taxonomy now in `contracts.ts`. |
| AI-17 | Stable/Beta rollout | Guard test only | No channel flag, no packaging check. |

## 3. Data storage that exists

- `ai_private/policy` — policy document. Subcollections: `activity` (attempt log), `usage` (daily and monthly counters), `institutions/{id}` (policy plus `knowledge`).
- `firestore.rules:226` excludes `ai_private` from every client read, including Super Admin. All AI policy access is server-only. New ledger collections (`ai_invocation_events`, `ai_meter_events`, `ai_cost_ledger`) are therefore also server-only until a report rule is written on purpose.

## 4. Contradictions and risks found

1. `src/app/dashboard/ai-connect/page.tsx` shows "Provider Settings & Keys" and "Security & Routing Policy" tabs with static claims. They are not live measures, and the plan forbids decorative dashboards. These tabs need real data or removal.
2. `POST /api/ai-connect` `route_command` matches by `query.includes(module)`. This is a string match, not routing. It reports `advisoryOnly: true` but never invokes a function.
3. `reserve()` reserves `maxTokens` at the configured rate but `logAttempt()` may settle with a null token count. The held amount then stays reserved until the month counter is reset. This is a real over-reservation path.
4. `policy.dailyUsd`/`monthlyUsd` are compared against a float sum. The plan requires integer micro units. The new cost engine fixes the arithmetic; `server-policy.ts` still uses floats.
5. `logAttempt()` is not idempotent. A retried request writes a second activity row and increments spend twice.

## 5. What this change adds

| File | Purpose |
|---|---|
| `src/lib/ai/contracts.ts` | Capabilities, statuses, error taxonomy, data classes, adapter interface, rate card shape. No behaviour change. |
| `src/lib/ai/cost-engine.ts` | Integer micro-unit cost, effective-dated rate cards, credits, FX with dated source, signed savings, cost per successful task. |
| `src/lib/ai/metering.ts` | Usage normalization without double counting, deterministic attempt IDs, append-only invocation and meter rows, idempotent writes. |
| `src/lib/ai/server-policy.ts` | `logAttempt` now also writes one invocation event and its meter rows, best-effort, so a metering fault never blocks a workflow. |
| `scripts/ai-cost-and-metering.test.js` | 16 tests: pricing, unknown cost, credit cap, effective dating, savings sign, FX, cache double-count, duplicate attempt, invalid dimension. |

Run: `node --test scripts/ai-cost-and-metering.test.js`

## 6. Not yet done

- No UI change. The new ledger has no screen yet.
- No rate card store, no invoice import, no budget reservation changes.
- No adapter objects registered for the 9 providers; `requestAdvisoryChatCompletion` still makes the calls.
- No provider call was tested. Provider prices and model IDs must be verified against vendor documentation before a rate card is entered.
