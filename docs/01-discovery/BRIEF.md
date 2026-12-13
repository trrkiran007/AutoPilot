# Discovery brief (shared by every seat)

**Source of truth:** `docs/00-inputs/BrandPilot_AI_Product_Blueprint_and_Development_Plan.pdf`, called
"the blueprint" below. It is 10 pages in 21 sections. Read the sections your seat owns in full.
This brief summarises the blueprint and adds what the discovery team already knows.

## What the blueprint says (summary)

- **Product:** BrandPilot AI, a multi-tenant SaaS platform for social media marketing operations,
  owned by BlueMount Software. It has agency client workspaces and could be white-labelled later.
- **Market:** India first, then other countries. Customers are SMEs and digital marketing agencies.
- **Posture (§2, §4):** humans are in control by default, and the product earns autonomy over time.
  It has three modes: Copilot (a human takes the final action), Assisted Autopilot (approval
  needed for selected actions; the default after onboarding) and Controlled Autopilot (acts on its
  own within explicit permissions). Autonomy is set per workspace, channel, content type and
  action. A policy engine checks every action. Audit events are immutable, and there is an
  emergency pause at every level.
- **Modules (§3):** Tenant and Workspace, Brand Intelligence, Social Connectors, Content
  Intelligence, Creative Studio, Publishing Engine, Approval Centre, Social Inbox, Trend
  Intelligence, Analytics and Optimisation.
- **Architecture (§5):** a modular monolith with async workers. Frontend: React, TypeScript,
  Tailwind and shadcn. Backend: Python FastAPI. Data: PostgreSQL with pgvector, Redis, Cloudflare
  R2. Workflows: Temporal, or Celery to start lighter. All AI calls go through a model gateway.
  Observability uses OpenTelemetry.
- **Data (§6) and API (§7):** entity lists per domain, tenant_id on every row, row-level security
  (RLS) where it fits, a vault for tokens, versioned records and idempotent publish jobs. REST
  under `/api/v1`, async job resources, and `/webhooks/{provider}` with signature checks.
- **AI agents (§8):** Brand, Research, Trend, Strategy, Content, Creative, Quality, Publishing,
  Engagement and Analytics. They are workflow roles under deterministic orchestration, each with a
  schema, permitted tools, a timeout, a retry policy, a confidence rule, a budget and an audit
  record. The orchestrator owns workflow state and the policy engine owns permission to act.
- **UX (§9):** a Command Centre home screen, a 10-item main navigation, and a 7-step onboarding that
  ends with the first approved post going live.
- **Roadmap (§10):** 16 weeks with 7.5–8 FTE. Meta is the first connector (weeks 7–9). The pilot
  is ZenStudios Interiors (Hyderabad residential interiors) and runs 30 days on Instagram and
  Facebook with approval required for every post (§13).
- **Integrations (§11):** Meta (Instagram and Facebook), LinkedIn, YouTube and WhatsApp Business.
  WhatsApp is a messaging product, not a channel to post to. A capability matrix and
  manual/assisted fallbacks are required. Never promise a capability before the platform has
  approved it.
- **Pricing hypotheses (§12), per month:** Starter ₹1,499, Growth ₹3,999, Professional ₹7,999,
  Agency ₹14,999+, Enterprise custom. AI usage is metered and never unlimited.
- **Security (§14), go-to-market (§15), governance (§16), risks (§17), V1 acceptance criteria
  (§18), recommendation (§19), next steps (§20) and settled vs open decisions (§21).**

## What the discovery team adds

1. **Name conflict.** The business brief calls the product "AutoPilot", but the blueprint settles
   on "BrandPilot AI". Treat "BrandPilot AI" as the product name and mark the conflict as a Gap
   for business to resolve. The Product seat checks whether either name collides with existing
   products or trademarks (for example SocialPilot, an India-founded scheduling tool).
2. **Positioning tension.** The pitch sells an *autonomous* marketing department, while the
   blueprint sells a *governed* platform where autonomy is earned. Discovery must say how both
   can be true and what we can honestly claim at launch.
3. **Lessons from earlier BlueMount work (AdPilot):** unattended posting or replying only through
   official APIs, an assisted mode where none exists, and no scraping, CAPTCHA defeat or UI
   automation. Platform costs and review timelines get raised up front.
4. **Existing BlueMount stack.** Other BlueMount products (Chintu/GetIt, mate) use Node/TypeScript
   backends (NestJS) with PostgreSQL. The blueprint picks Python/FastAPI. The Architect seat weighs
   this, given who will staff the team.
5. **The `adsapp_full` folder next to this repo is unrelated** (a classified-ads marketplace).
   Nothing in it is reused.
6. **India market facts to check:** TikTok is banned in India. X (Twitter) API access is now paid
   and tiered. Strong local and low-priced competitors exist (Zoho Social, SocialPilot,
   Statusbrew, Predis.ai). Payment rails need GST invoicing, and UPI/Razorpay autopay limits
   affect recurring billing. The DPDP Act 2023 governs personal data.

## Rules for every seat's output

- Write **only** in your own folder under `docs/01-discovery/<seat>/`. Use Markdown. Diagrams go
  in Mermaid code blocks.
- Mark every claim, choice and requirement **Decided** (the blueprint or business already settled
  it), **Proposed** (our recommendation) or **Gap** (unknown; name an owner and say how to close
  it).
- Today is 2026-12-13. Platform facts (API permissions, pricing, rate limits, review rules) change
  often. When you rely on the web, cite the URL and the date you checked it. If you are unsure,
  mark the item Gap. Don't present memory as fact.
- Challenge the blueprint where it is wrong, missing something or optimistic. Agreeing with it is
  not the goal.
- Be concrete enough that a developer could start a ticket from your text.
