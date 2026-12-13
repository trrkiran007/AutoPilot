# ADR-0004: Model gateway and provider strategy

- **Status:** Proposed. The gateway requirement is Decided (blueprint §5). The model tiers are Decided as source
  (report §7). Routing and failover are Proposed and need the week-4 to week-6 evaluation.
- **Date:** 2026-12-13
- **Owner:** Backend/AI engineer #1 (AI lead). Second-provider owner is Gap G-A4 (week 6).

## Context

Every AI call must go through one gateway (blueprint §5). It routes by task, validates output, versions prompts, records
cost, enforces budgets and refuses typed when over budget. The report routes Haiku 5.5 to checks and classification,
Sonnet 5.5 to drafting, and Opus 5.5 to rare synthesis. Image generation is a separate provider (ADR-0014).

**Price verification (2026-12-13).** The Anthropic pricing page was checked on 2026-12-13 through a summarising fetch.
It matches the cost model for Sonnet and Opus. It also shows the Haiku 5.5 price tier for long prompts, which the
cost model omits. Cross-functional review X-03 flagged this.

| Model | Base input / output per MTok (USD) | Notes from the page |
|---|---|---|
| Haiku 5.5, prompt up to 100,000 tokens | $0.10 / $0.50 | Cache write 5-min $0.125; cache hit $0.01 (0.1x). |
| Haiku 5.5, prompt over 100,000 tokens | $0.50 / $2.50 | 5x the base tier. Prompt length counts cache reads and writes. Priced per request. |
| Sonnet 5.5 | $2 / $10 | Cache write 5-min $2.50; cache hit $0.10 (0.05x). |
| Opus 5.5 | $4 / $20 | Cache write 5-min $5; cache hit $0.20 (0.05x). |

Other facts on the same page: batch pricing is 50% of the base for each model, so Haiku 5.5 batch is $0.05 / $0.25 up to
100k. Newer tokenizers (4.7 and later) produce about 30% more tokens for the same text. The page lists display names,
not API strings, so the model IDs `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5` must be confirmed against
the live models list in week 1. Fable and Mythos models are excluded from defaults (cost model §2).

## Decision drivers

1. Cost per approved post stays inside the caps (report B3: ₹4–8 LLM cost per approved post, margin at least 55%).
2. Quality on drafts, Hinglish and Telugu copy, and brand voice.
3. No silent cost cliff. The gateway must know prompt length before the call.
4. Provider failover only where the output has been tested on both providers.
5. Fewer third-party data processors until DPDP position is settled (ADR-0008).

## Options considered

### A. Direct SDK calls from each module
- **Cons:** no single place for budgets, prompt versions or cost. Rejected.

### B. One internal gateway module with provider adapters and a routing table (chosen)
- **Pros:** one enforcement point; typed refusals; cost ledger in one place; provider swap without touching callers.
- **Cons:** we own the retry, timeout and fallback logic.

### C. Third-party gateway or router as a managed service
- **Pros:** less code to write.
- **Cons:** another data processor before DPDP position closes (G-A12). Rejected for v1.

## Decision

Option **B**. The module is `ai_gateway` (architecture §9) with these responsibilities:

1. **Routing by task class**, not by caller. Starting table (cost model §2, to be confirmed by eval):

   | Task | Model | Notes |
   |---|---|---|
   | Classification, variants, image brief, trend relevance scoring | `claude-haiku-5-5` | Short prompts. Batch where not real time. |
   | Routine quality judge (every draft) | `claude-haiku-5-5` | Deterministic rules run first. |
   | Escalated quality judge (about 20% of drafts) | `claude-sonnet-5-5` | Ambiguous or unsupported claims. |
   | Drafts (3 variants), 30-day plan, sales-question reply drafts | `claude-sonnet-5-5` | Brand voice and language quality. |
   | Brand synthesis at onboarding (once per brand) and offline evaluation | `claude-opus-5-5` | Low volume. Under the per-run cap. Not on any per-post path. |

   Architecture §5.2 puts Sonnet on quality review and Opus only offline. The cost model is used here: Haiku for routine
   judging, Opus for onboarding synthesis. This is a deliberate reconciliation, and the eval decides.

2. **Structured output.** Every task declares a schema. The gateway validates, performs at most one repair call, then
   fails with a reason. Callers never parse free text. Under D-013 (TypeScript) no Python validator is used.
   **Decided (B-13, D-014, 2026-12-13):** the schemas are declared with zod, and the same declaration exports JSON
   Schema for a provider's structured-output option. The owner's decision covers model outputs along with API
   boundaries, configuration, webhooks and inter-service messages.
3. **Prompt registry.** Prompts are versioned and immutable once used, identified by ID and hash. Every generation stores
   the prompt version and the model ID.
4. **Cost ledger.** Every call writes a usage row with tenant, workspace, task class, model ID, input, output, cache-write
   and cache-read tokens, batch flag, USD cost at the price version in force, the FX rate version, and cost in paise. The
   ledger is the source for the daily tenant report (cost model §6).
5. **Long-prompt guard.** Before a Haiku call, the gateway counts input tokens. A prompt over 100,000 tokens is either
   split, routed to Sonnet with a fresh budget check, or refused with a typed error. It is never silently sent at the
   higher tier.
6. **Budget guard.** Checked before every call:
   - per-run cap (onboarding hard cap ₹60, agent-workforce §4.1);
   - per-tenant monthly allowance from entitlements; warn at 80%; at 100%, the workspace drops to Copilot-only manual
     drafting (cost model §6);
   - refusal is a typed error, never a silent downgrade.
7. **Timeouts and retries.** Per task class. Retry only transient errors (429, 5xx, timeout) with bounded backoff. Never
   retry a schema or policy failure.
8. **Fallback.** Provider failover for a task class only after the eval passes on the second provider (G-A4, week 6). The
   candidate fallback is a Gemini text model, unverified (cost model §7). Until then there is no failover; the circuit
   breaker fails the task with a typed error.
9. **Caching.** The brand core is marked cacheable. Cache writes are amortised across calls in the window. The cache
   multipliers above are used in the cost model.
10. **Privacy.** No end-customer personal data goes to a model provider until G-A7 (retention terms per model) and G-A12
    (DPDP position) close. Brand content is the only v1 input, and personal fields are redacted before the call.
11. **Observability.** One span per call with model, tokens, latency, cost and outcome. No prompt or completion bodies
    in traces by default (ADR-0013).

## Consequences

- Cost figures in the report use the cost model's assumptions. The FX rate is a versioned setting, not a constant. The
  pricing document assumes ₹88 per USD and the cost model assumes ₹93. This conflict is open (Gap G-U3) and changes margins.
- The eval (G-A6, using the ZenStudios brand) decides the routing table before it is locked. Routing is data, so a change
  needs a ledgered prompt or config version and a regression run.
- Opus on onboarding costs about ₹22 per brand (cost model §3.1). It is acceptable only while the per-run cap holds.
- The model IDs are config, not code. A new model is a config change plus an eval run.

## Revisit triggers

- Week-6 eval shows a task class needs a different tier, or Haiku quality is insufficient for Hinglish or Telugu.
- The Haiku long-prompt tier is repriced or the 100k threshold moves.
- Provider terms change on retention or zero-data-retention for any model.
- Second-provider parity is achieved, or G-A7 closes against a particular provider.
- Measured tokens differ from the planning estimate by more than 30% (cost model A5, Gap COST-003).

## Links

- [Discovery report §7 (models, routing), §12 R3](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-03](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [Architecture §5 (model gateway)](../../01-discovery/product/architecture.md)
- [AI cost model §0 to §7](../../01-discovery/ai/ai-cost-model.md)
- [Pricing and unit economics §5 (allowances, caps)](../../01-discovery/product/pricing-and-unit-economics.md)
- [ADR candidates ADR-004](../../01-discovery/product/adr-candidates.md)
- [Decision log D-014 (B-13, zod)](../../DECISIONS.md)
- [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) (checked 2026-12-13)
