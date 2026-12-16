# I-3 first product journey: planning proposal

**From:** delivery lead (I-3 planning lead) · **Date:** 2026-12-16 · **Status:** Proposal for the owner's review. It decides
nothing. Each decision in §9 is the owner's; the recommendations are only recommendations.
**Baseline:** `main` = `95a62a0de66f22d4cbc510c2b530ae529e4bf153` (PR #17 merged). `openapi.yaml` sha256
`749d4cd1dd5ea11d4083eee696b4882bf40f7a65defc2f989afc82f44908341d`. Line numbers below are at that commit.
**Supersedes:** the earlier chat-only draft `FIRST-JOURNEY-PROPOSAL.md` (2026-12-15, read at `50e7896`; never
committed). §11 lists what changed and why.
**Scope of this PR:** this file only. No application code, migration, contract change, implementation branch or
agent dispatch. No code begins until the owner approves this plan **and** branch protection on `main` is active (§2).

---

## 1. What I-3 is, as adopted

`SPRINT-RESET-2026-12-15.md` §4 (adopted with PR #17) defines I-3 as:

> sign in → one workspace → brand profile → campaign brief → AI draft (Instagram/Facebook) → edit → submit for human
> approval

and says I-3 is done "only when a SYNTHETIC user can complete the journey end to end through the governed model
gateway, with audit and usage records, all five screen states, and tenant isolation, quota, pause and approval
enforced. No Meta publishing in I-3."

The 2026-12-15 draft proposed a smaller first slice (J1: sign in, typed post, approve; no AI, no brand). That
conflicts with the adopted definition. It is **not** carried forward as the plan. It reappears in §3 only as an option
for the owner (Option B, milestone M1), because the conflict is the owner's to resolve, not this lead's
(`AI-TEAM-OPERATING-MODEL.md` §2: "nobody resolves it silently").

## 2. Pre-flight checks (operating model §3.1 and §10), 2026-12-16

| Check | Result |
|---|---|
| `main` | `95a62a0`, matches the baseline. No open PRs. |
| Branch protection (Q13) | **Not active.** `gh api …/branches/main/protection` returns 404 "Branch not protected"; `…/rulesets` returns `[]`. `DECISIONS.md` Q13 records the six required checks as decided and owner-reported as applied. **This blocks all I-3 code (owner condition).** |
| Repository visibility | **Public** (API `visibility: public`), by the owner's choice, recorded in `STATUS.md`. Consequences in §8 (B-10) and §7 (credentials). |
| Live sessions on this repo | One other: "BrandPilot AI team kickoff" (`local_8ba4964b…`), idle, waiting for input, last PR #20 (merged). It holds no I-3 branch. The independent ChatGPT reviewer is outside the machine and read-only. |
| Worktrees | 27, all on branches that are merged or closed (ARC-001, DEL-001, GATES, OPS-001a). None is named for I-3. |
| Unpushed commits | `bp/ARC-001-B2-demo-ac39` (1) and `-ac41` (1): the closed demo PRs #21 and #22. `bp/ARC-001-contract-pipeline-spec` (6, 2026-12-14): phase-A history superseded by PR #6 (`e567f92`). None touches I-3 paths. |
| Untracked files in the main checkout | `docs/04-delivery/brandpilot-ai-team-ramp/` (the ramp package, already committed verbatim as `ai-team-ramp-input/` by #17) and `docs/Human Team Implementation Plan.pdf` (never read or committed). Not touched. |

No branch or worktree for any story below exists yet. This PR's branch is `bp/DEL-002-first-journey-proposal`.

## 3. Scope options for the owner (decision I3-D1)

The adopted I-3 needs three things the repository does not have yet. Each is a dependency, not a reason to drop
the scope:

1. **A contract slice.** The contract has no operation that starts an AI draft or plan, and no operation or job kind
   that starts brand extraction. `createCampaign` stores a brief only (`openapi.yaml:1616`). The `Job.kind` enum
   (`openapi.yaml:3347`) has `knowledge_ingest` but nothing for generation or extraction. The brand profile's
   `content` is an open object (`openapi.yaml:3674`), so the field list G-FE-06 asks for is not pinned.
2. **A schema slice.** The migrations have `usage_ledger`, `usage_counters`, `knowledge_sources`, `knowledge_chunks`,
   `jobs`, `pauses` and `policy_decisions`, but no table for the per-call model ledger (AI-001a, DoD A1) or the
   prompt registry (AI-001b).
3. **Real brand material for the eval gate.** DoD A4 needs the golden set (AI-011), which is blocked on B-10 (§8).

| | **Option A: adopted I-3 in full, one increment** | **Option B: adopted I-3, delivered in three milestones (recommended)** | **Option C: I-3 without extraction** |
|---|---|---|---|
| What | Every step at once, including AI extraction of the brand profile from a URL | M1: the governed loop with a typed brand profile and typed draft. M2: AI drafts through the gateway. M3: URL knowledge source and AI extraction (BE-013 → AI-004a). I-3 is done at M3 | Brand profile is typed (with provenance `user_typed`). AI drafts only. BE-013 and extraction move to I-4 |
| First thing the owner can click | Only at the end | M1, about 2–3 weeks after start | M2-equivalent |
| Blocked by | G-FE-06, G-FE-21, B-10, the contract and schema slices, the IdP/sign-in decision, all at once | M1: only I3-D2, I3-D3, I3-D5. M2: the contract and schema slices, I3-D6, I3-D7. M3: G-FE-06, G-FE-21, I3-D8 | As B's M2 |
| Matches the adopted definition | Yes | Yes, at M3 | **No.** Needs the owner to amend `SPRINT-RESET-2026-12-15.md` §4 |
| Review load | About 40 PRs in one queue; risky PRs bunch up | The same PRs, but each milestone ends in an accepted demo | About 30 PRs |
| Main risk | A long run with nothing accepted; the queue throttle (§6) stalls it | Three demos to prepare; M1 has no AI, so say so plainly at the M1 demo | Blueprint §20's AI brand-profile review in the first weeks (G-FE-21) is not met |

**Recommendation: Option B.** It keeps the adopted definition, gives the owner an accepted, clickable result early,
and lets the open gaps (G-FE-06, G-FE-21, B-10) close while M1 and M2 are built instead of before anything starts.
§4 onward plans Option B. Options A and C use the same stories; only their grouping changes.

## 4. Stories (Option B)

**Columns.** *Seat* is the single writer. *Size*: S = 2 ideal days, M = 4 (`BACKLOG.md` §1). *Risk*: H means
`CLAUDE.md` §5 (security review and line-by-line human review; QA tests committed first, operating model §6). **NEW**
means a split or cut the delivery lead adds to `BACKLOG.md` after the owner approves (I3-D11); the parent ID stays.

### 4.0 Shared foundations (before or alongside M1)

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| UX-I3 **NEW** (cut of UX-002, UX-004, UX-005) | Screens for the whole journey × five states, copy, 375 px layouts. Functional styling only (no tokens, G-FE-18). Meets DoR R4 | bp-ux (design files) | M | — | — |
| QA-001a **NEW** (cut of QA-001) | Playwright harness, Docker Postgres with migrations, SYNTHETIC seed (2 tenants, 3 users), canary strings | bp-qa | M | — | — |
| QA-002a **NEW** (cut of QA-002) | Isolation-suite entries for every new route and table in I-3 (DoR R5) | bp-qa | S | H | BE-004 |

### 4.1 M1: the governed loop without AI

Sign in → workspace → typed brand profile → typed campaign brief → typed Instagram/Facebook draft → submit → approve.

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| BE-004 | `pg` pool; each request is a transaction with `app.tenant_id` set; cross-tenant ids return 404 | bp-backend | M | H | ARC-001 B3 (merged). OPS-002a (AWS) waived for local Postgres (I3-D5) |
| BE-007 | `Idempotency-Key` replay and `409 idempotency_conflict` (required on the POSTs, `openapi.yaml:3187`) | bp-backend | M | — | BE-004 |
| BE-006a **NEW** (split of BE-006) | Audit writer only (DoD B3) | bp-backend | S | H | BE-004 |
| BE-002a **NEW** (split of BE-002) | Sign-in per I3-D2; cookie session, CSRF, `getMe`, `signOut` | bp-backend | M | H | BE-004, I3-D2 |
| BE-011a **NEW** (cut of BE-011) | `createBrand`, profile versions with `If-Match`/ETag (`openapi.yaml:677, 745, 789`); provenance stored as sent | bp-backend | M | — | BE-004, BE-007 |
| BE-015a | Campaigns (brief stored), content items, immutable versions with `content_hash` | bp-backend | M | — | BE-004, BE-007, BE-006a |
| BE-023a **NEW** | `listMembers` only, so a reviewer can be named | bp-backend | S | — | BE-004 |
| BE-016a | Submit, list, get, approve; `version_seen` must match; policy stubbed (I3-D4) | bp-backend | M | H | BE-015a, BE-023a. BE-005 waived (I3-D3) |
| P-02 | Router, layouts, auth guard, 404 and 500 pages | bp-frontend-platform | M | — | ARC-001 B4 (merged) |
| P-03a **NEW** | Sign-in screen for I3-D2 | bp-frontend-platform | S | H | P-02 |
| P-04 | CSRF from `verifyOtp`; 401 to sign-in; logout clears every cache | bp-frontend-platform | M | H | P-03a |
| P-07 | Workspace from `/me`; workspace-scoped query keys | bp-frontend-platform | M | — | P-04 |
| P-11a **NEW** (cut of P-11, P-12a) | Brand profile: create and edit typed fields; version saved | bp-frontend-platform | M | — | P-07 |
| C-02a **NEW** (split of C-02) | `ResourceState` with the five states, without tokens. Offline depends on I3-D9 | bp-frontend-content | S | — | UX-I3, I3-D9 |
| C-07a **NEW** (cut of C-07) | Campaign brief form (goal, audience, offers, dates) | bp-frontend-content | S | — | C-02a, P-07 |
| C-11s **NEW** (cut of C-11a) | Draft editor (2,200-character caption), "My posts", "Send for approval" with a reviewer picker | bp-frontend-content | M | — | C-02a, P-07 |
| C-19 | Approver's pending list and the exact version; one-tap Approve at 375 px | bp-frontend-content | M | H | C-02a, P-07 |
| OPS-e2e **NEW** | CI job that runs the journey test | bp-devops | S | — | QA-001a |

### 4.2 M2: AI drafts through the governed gateway

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| C-I3a **NEW** | Contract PR: a generation operation (for example `POST /campaigns/{id}:generate`, 202 + job), a `Job.kind` for it, and a typed `generation_failed` outcome. D-4 structural review (`CLAUDE.md` rule 12) | bp-architect | M | H | I3-D6 |
| M-I3a **NEW** | Migration: model-call ledger and prompt registry tables, RLS forced | bp-architect | S | H | I3-D6 |
| AI-001a | Gateway core: adapters behind one interface, a deterministic mock provider for CI, timeouts, one ledger row per call with cost in INR (DoD A1) | bp-ai-engineer | M | H | M-I3a, I3-D7 |
| AI-001b | Prompt registry; prompt version on every call | bp-ai-engineer | M | H | AI-001a |
| AI-003a | Quota reserve, commit, release before any provider call (DoD A3) | bp-ai-engineer | M | H | AI-001a, BE-004 |
| POL-001a **NEW** (cut of POL-001) | Pause check before generation: a paused workspace gets a typed refusal, and no provider call is made | bp-ai-engineer | S | H | BE-004, BE-006a |
| AI-006a | Brief to a small plan (I3-D10 sets how many items) | bp-ai-engineer | M | H | C-I3a, AI-001b, AI-003a, BE-015a |
| AI-006b | Instagram and Facebook draft variants, schema-validated, bounded retries | bp-ai-engineer | M | H | AI-006a |
| AI-011s **NEW** (interim) | SYNTHETIC golden set and eval run in CI, labelled interim (I3-D8) | bp-ai-engineer | S | — | AI-001b |
| C-11g **NEW** | "Generate drafts" in the brief, job progress by polling `getJob` (`openapi.yaml:2974`), drafts open in the editor | bp-frontend-content | M | — | C-I3a, C-11s |

### 4.3 M3: knowledge source and AI brand extraction (completes the adopted I-3)

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| C-I3b **NEW** | Contract PR closing G-FE-06: the brand profile `content` fields as a closed schema, an extraction job kind and trigger. D-4 review | bp-architect | M | H | I3-D12 (G-FE-06 fields), I3-D6 |
| **BE-013a** **NEW** (URL cut of BE-013) | Knowledge source registration for **URLs only**: SSRF guard (public address, redirects re-checked), `robots.txt`, ingestion status. S02.6 passes | bp-backend | M | H | BE-004, BE-007, I3-D13 (module owner) |
| INT-ING **NEW** | `knowledge_ingest` worker: claim by job id (D-016), fetch through BE-013a's guard, chunk, store | bp-integrations (`apps/worker/`) | M | H | BE-013a |
| AI-005a **NEW** (cut of AI-005) | Untrusted-content isolation for fetched pages (DoD A6) | bp-ai-engineer | M | H | AI-001b |
| AI-004a | Extraction: URL content and typed input to profile fields with excerpt references and `FieldProvenance` | bp-ai-engineer | M | H | C-I3b, INT-ING, AI-005a |
| P-12a | Review AI-extracted fields, with source and needs-confirmation markers; edit saves a version | bp-frontend-platform | M | — | AI-004a, P-11a |
| P-15a **NEW** (cut of P-15) | Add a website URL and see ingestion status; S02.6 error in plain words | bp-frontend-platform | S | — | BE-013a |

File uploads (BE-014, S3 via OPS-002b) stay out of I-3.

### 4.4 Totals and review load (hypothesis until G-CAL)

| | M1 | M2 | M3 | Shared | Total |
|---|---:|---:|---:|---:|---:|
| Ideal days (implementation) | 60 | 34 | 26 | 10 | **130** |
| QA bundles (§6), ideal days | about 8 | about 6 | about 4 | — | **about 18** |
| PRs (implementation + QA bundles) | about 22 | about 12 | about 8 | 3 | **about 45** |

At D-020's 3–5 PRs a day, with risky PRs counting double (21 of the 38 implementation stories are `H`), that is roughly **15–20 review
days**, or about **6–8 calendar weeks** at 0.5 FTE: M1 at about weeks 2–3, M2 at about weeks 4–5, M3 at about weeks 6–8.
These are forecasts, not commitments (operating model §10).

## 5. Sequencing and parallelism

### 5.1 BE-013 placement

BE-013 needs BE-004 (tenant context) and BE-007 (its POST takes `Idempotency-Key`). Its ingestion runs in the worker,
which `CLAUDE.md` §3 gives to `bp-integrations`. AI-004a cannot start until BE-013a and INT-ING can produce chunks.
So the chain is:

```
BE-004 → BE-007 → BE-013a → INT-ING ─┐
                 AI-001b → AI-005a ──┼→ AI-004a → P-12a
          C-I3b (G-FE-06) ───────────┘
```

BE-013a is in M3, not M1, because nothing in M1 or M2 reads knowledge chunks. It is the first backend story of M3 and
can start as soon as BE-016a merges, so the backend writer never idles.

### 5.2 Writer slots (at most 3; operating model §5)

`bp-qa` writes tests alongside and does not count. `bp-ux` writes design files only and is counted here anyway, to be
safe. Reviewers are read-only.

| Wave | Slot 1 | Slot 2 | Slot 3 | Serialised because |
|---|---|---|---|---|
| **W0** (after owner approval and protection) | bp-ux: UX-I3 | bp-architect: C-I3a, then M-I3a (if I3-D6 agreed) | — | Contract and migrations are shared files with one owner |
| **W1** | bp-backend: BE-004 → BE-007 → BE-006a → BE-002a | bp-frontend-platform: P-02 → P-03a → P-04 → P-07 (on MSW fixtures) | bp-architect continues C-I3a / M-I3a, or empty | All backend modules have one writer |
| **W2** | bp-backend: BE-011a → BE-023a → BE-015a → BE-016a | bp-frontend-content: C-02a → C-07a → C-11s → C-19 (platform hands over its slot) | bp-ai-engineer: AI-001a → AI-001b → AI-003a | Platform's P-11a waits for a slot (it needs P-07 only) |
| **W3 (M1 closes)** | bp-backend: BE-013a | bp-frontend-platform: P-11a, then bp-devops: OPS-e2e | bp-ai-engineer: POL-001a → AI-006a → AI-006b → AI-011s | — |
| **W4 (M2 closes)** | bp-integrations: INT-ING | bp-frontend-content: C-11g | bp-ai-engineer: AI-005a → AI-004a | C-I3b must merge before AI-004a |
| **W5 (M3 closes)** | — | bp-frontend-platform: P-12a, P-15a | — | — |

**A fourth writer** is justified only in W3 or W4. Example: `bp-integrations` starts INT-ING while the ai-engineer is
still on AI-006b, on disjoint paths (`apps/worker/` versus `apps/api/src/modules/{gateway,generation}`). Even then,
only while fewer than 5 PRs await human review (operating model §8). The default is three.

### 5.3 Must be serialised

- Every contract PR (C-I3a, C-I3b) before any code that calls its operations; each with its D-4 structural review.
- Every migration (M-I3a) before the code that uses its tables.
- Within bp-backend: BE-004 first; BE-007 before any POST; BE-006a before any audited mutation.
- `pnpm-lock.yaml` changes go with the `package.json` owner's PR, one at a time.
- QA's tests for a story merge (red) before that story's implementation PR.

### 5.4 Can run in parallel

- UX-I3, QA-001a and C-I3a in W0.
- Backend and frontend-platform in W1: the frontend works on MSW fixtures generated from the contract.
- AI gateway work (AI-001a/b, AI-003a) beside backend W2: disjoint modules.
- Read-only reviews (`bp-reviewer`, `bp-security`) beside everything.

## 6. Test-first plan and QA responsibilities (D-019; operating model §7.1)

`bp-qa` writes every bundle from the acceptance criteria and the contract, **blind to the implementation**, in its own
worktree, on its own branch, and merges it red before the code it covers (as #16 did for B3 and #27 for B4). Every
report lists removed or weakened assertions; "none" is the expected answer.

| Bundle | Covers | Key assertions (beyond each story's AC) | Lands before |
|---|---|---|---|
| Q-I3-1 API foundation | BE-004, BE-007, BE-006a, QA-002a | A second SYNTHETIC tenant gets 404 on every new id; same key and body replays, different body 409, missing key 422; one audit row per mutation with actor, tenant and correlation id | BE-004 |
| Q-I3-2 sign-in | BE-002a, P-03a, P-04 | Per I3-D2. For OTP: always 202, code never in the response or logs, 10-minute expiry, lock after 5 failures, cookie HttpOnly/Secure/SameSite=Lax/Path=/api (QA-019), CSRF refused when missing, `signOut` revokes; the dev email sink refuses to start in production | BE-002a |
| Q-I3-3 governed loop | BE-011a, BE-015a, BE-016a, BE-023a | Versions immutable, `content_hash` = sha256; stale `If-Match` 409; caption over 2,200 characters 422; wrong `version_seen` 409; approval only by a named reviewer with the right role; `approval_events` rows | BE-011a |
| Q-I3-4 web | P-02 to P-11a, C-02a to C-19 | Five states on every screen; axe clean; 375 px approval; logout empties caches; query keys carry the workspace; Approve sends the displayed version id | each UI story |
| Q-I3-5 gateway | AI-001a, AI-001b, AI-003a, POL-001a | One ledger row per call with model, prompt version, tokens, INR (A1); quota checked before the provider, the mock provider's call count stays 0 when exhausted (A3, S08.6); paused workspace makes no provider call; canary strings from another tenant never appear in a prompt (A5) | AI-001a |
| Q-I3-6 generation | C-I3a ops, AI-006a/b, C-11g | Schema-invalid output retried within the bound, then `generation_failed` (A2, S04.4); drafts respect platform limits (S04.2); each draft is a new version with `generated_by: agent` | AI-006a |
| Q-I3-7 knowledge and extraction | BE-013a, INT-ING, AI-005a, AI-004a, P-12a, P-15a | S02.6: `169.254.169.254`, private addresses and redirects to them refused; `robots.txt` honoured; injected instructions in a page have no effect (S02.5, A6); every extracted field has `FieldProvenance` (S02.1); unsourced field marked needs-confirmation (S02.4) | BE-013a |
| Q-I3-E2E journey | all | Playwright: SYNTHETIC editor signs in, creates the brand profile, writes the brief, (M2+) generates drafts, edits one, sends it; SYNTHETIC approver at 375×812 approves the exact version; database checks for the version, approval binding, audit rows, ledger and usage rows; a second-tenant user gets 404 | M1, extended at M2 and M3 |

QA also owns the conformance obligations that become due: QA-016 (`X-Correlation-Id` on every response), QA-018
(`Location` on 201/202, `ETag` on brand profile and content items) and QA-019 (cookie attributes)
(`BACKLOG.md`, ARC-001 obligations).

## 7. Contract slices and file ownership

| Slice | Operations (all exist unless marked NEW) | Owner of the change |
|---|---|---|
| Sign-in | `startOtp`, `verifyOtp` (`openapi.yaml:103, 126`), `signOut` (`:169`), `getMe` (`:223`) | none (exists) |
| Workspace and members | `getWorkspace` (`:434`), `listMembers` (`:478`) | none |
| Brand profile | `createBrand` (`:677`), `getCurrentBrandProfile` (`:745`), `createBrandProfileVersion` (`:789`), `listBrandProfileVersions` (`:765`) | none for M1; **C-I3b** closes the `content` shape (G-FE-06) |
| Knowledge | `createKnowledgeSource` (`:971`, 202 + job), `getKnowledgeSource` (`:1004`) | none for BE-013a; **C-I3b** adds the extraction trigger |
| Brief and drafts | `createCampaign` (`:1616`), `createContentItem` (`:1788`), `createContentVersion` (`:1884`), `getJob` (`:2974`) | **C-I3a** adds the generation operation and job kind |
| Approval | `createApprovalRequest` (`:2106`), `listApprovalRequests` (`:2080`), `getApprovalRequest` (`:2138`), `approveRequest` (`:2155`) | none |

**Paths** (from `CLAUDE.md` §3):
- bp-backend: `apps/api/src/modules/{tenancy,auth,brands,campaigns,content,approvals,audit,members}`.
- bp-ai-engineer: `apps/api/src/modules/{gateway,generation,quality}`, `evals/`.
- bp-integrations: `apps/worker/`.
- bp-frontend-platform: `apps/web/src/{app,features/{auth,onboarding,brands}}`.
- bp-frontend-content: `apps/web/src/features/{editor,approvals}`.
- bp-architect: `docs/03-build-pack/contracts/`, `packages/contracts/` (regenerated), `db/migrations/`.
- bp-qa: `tests/`, `apps/*/test/`, `e2e/`, `apps/*/src/**/*.spec.{ts,tsx}`, `apps/*/vitest*.mts`, `db/tests/`.

**Ownership gaps found (I3-D13):**
- `CLAUDE.md` §3 names no module for knowledge sources. BE-013a could live in `modules/brands` (no change needed) or
  a new `modules/knowledge` row (an owner change to `CLAUDE.md` and `.github/ownership.yaml`).
- `metering` is a bp-backend module, but AI-003a is bp-ai-engineer's story. Either metering moves to the AI seat for
  this story, or AI-003a is split so bp-backend writes the ledger and bp-ai-engineer calls it.
- `policy` is a bp-backend module, but POL-001 is an AI-seat story. The same choice applies to POL-001a.

Cross-area writes need a `Handoff:` line, checked by the ownership job.

**What B3 and B4 already give every story** (merged in #20 and #28):
- API: each route is bound to its `operationId` through B3's contract decorator and registry, which refuses to start
  if a route is unbound or bound to the wrong operation. Requests are validated against the generated zod schemas, and
  responses are checked against them by the response diagnostic; errors use the one envelope, including `not_found` for unmatched routes (#25). Response violations
  and boundary faults are counted as `DECISIONS.md` A-13a–c records. No I-3 story writes its own validation or
  error shapes.
- Web: every call goes through `api` from `apps/web/src/app/api/client.ts`. Errors arrive as `ApiError`; success
  bodies are checked in development and tests only (D-7). No I-3 story creates a second client.

## 8. G-FE-06, G-FE-21, B-10 and other gaps

| Gap | State at `95a62a0` | Effect on I-3 | Proposal |
|---|---|---|---|
| **G-FE-06** brand profile, extraction and ingestion job shape, provenance and confidence fields (`fe-work-breakdown.md:249`; blocks P-12a, BE-011, AI-004a) | **Partly closed by the contract:** `FieldProvenance` has `source`, `source_ref`, `edited_by_human`, `confidence` (`openapi.yaml:3652`); `KnowledgeSource` has `status` values; `knowledge_ingest` is a job kind. **Still open:** the profile `content` is an open object, and there is no extraction job kind or trigger | M1 can store typed fields with `source: user_typed`. M3 cannot be built until the field list and trigger are decided | I3-D12: the AI seat proposes the field list (S02.1 names voice, audience, offers, products, prohibited claims); bp-architect puts it in C-I3b with a D-4 review; the owner merges it |
| **G-FE-21** first-run milestone: AI brand-profile review in week 2 (blueprint §20) or weeks 3–4 (§10) (`screen-inventory.md:77`; `BACKLOG.md` BE-008 Gap) | Open. Owner: Product and Engineering lead | Decides whether AI extraction must be in the first demo (Option A) or can come at M3 (Option B) | I3-D1 and I3-D12 settle it together. Under Option B, the first-run milestone is "AI brand-profile review at M3". BE-008 (onboarding progress) stays out of I-3 |
| **B-10** ZenStudios real brand material and a baseline (`DISCOVERY-REPORT.md:428`; blocks AI-011, DoD G1.7) | Open | DoD A4 (eval gate) cannot be met for AI stories without a golden set. **The repository is now public**, so real client material must not be committed to it | I3-D8: (a) an interim SYNTHETIC golden set, labelled interim, so AI stories can be "Done (interim eval)" and DoD A4 is completed once B-10 arrives; or (b) hold AI stories in AgentReview until B-10 and a private repo. Real material, when it arrives, stays outside this repository until it is private again |
| Network failures not mapped to `ApiError` (B4 review, PR #28) | Open | The five-state rule's Offline state has nothing to key on | I3-D9 |
| Production bundle carries every success schema (ARC-003, PR #28) | Open | Bundle budget (P-25, 180 KB gzip shell) later | Not needed for I-3; note only |
| G-A01 roles; G-FE-18 tokens; SEC-11 IdP vendor | Open | Roles stubbed (I3-D3); plain styling; sign-in per I3-D2 | Out of I-3 scope; tracked |

## 9. Owner decisions needed

IDs are prefixed **I3-** because `DECISIONS.md` already uses D-1 to D-13 for ARC-001. The earlier draft's D1 to D9
map as shown. None of these is decided by this PR.

| ID (old) | Decision | Options and trade-offs | Recommendation | If not decided |
|---|---|---|---|---|
| **I3-D1** (D1) | Scope and shape of I-3 | §3: A full at once; B three milestones; C without extraction (needs §4 of the sprint reset amended) | **B** | Nothing can be dispatched |
| **I3-D2** (D2) | How users sign in for I-3 | (a) **Email one-time code**, as the contract already defines (`openapi.yaml:100-150`, `auth_otp_challenges` and `auth_sessions` tables exist). Codes go to a dev/test capture sink that refuses to start in production; a real email provider is chosen later. Fits ADR-0018's "no homegrown password storage" (`adr/0018…:14, 19`). Trade-off: no real sign-in outside dev until an email provider is chosen; MFA (G-A02) not in I-3. (b) **Wait for the IdP vendor** (SEC-11, ADR-0018 option A). Trade-off: sign-in, and so all of M1, waits for a procurement decision; the contract would change. (c) **Passwords** as `BACKLOG.md` BE-002 says. Contradicts ADR-0018 (rejected there); not recommended | **(a)**, recorded in `DECISIONS.md` with BE-002's "password" wording marked superseded for I-3 | BE-002a, P-03a and P-04 cannot start; M1 stalls in W1 |
| **I3-D3** (D3) | Roles while G-A01 is open | Editor creates and submits; only a named reviewer who holds the approver or owner role approves (`openapi.yaml:2108-2111`). Full matrix stays with BE-005 | Accept | BE-016a cannot define refusals |
| **I3-D4** (D4) | Policy stub in M1 | No `policy_decisions` row in M1; nothing can publish. A real row is due before G2.6. POL-001a (pause check) still arrives in M2 | Accept, tracked as POL-001 | BE-016a waits for the policy engine |
| **I3-D5** (D5) | What "Done" means before staging exists | "Done (local)": CI plus local Docker. DoD D7 (staging) is met later, when OPS-002a lands | Accept | Every story waits for AWS |
| **I3-D6** (new) | Approve the contract and schema slices for M2 and M3 | C-I3a (generation op), M-I3a (ledger and prompt tables), C-I3b (G-FE-06). Each is still its own PR with its own D-4 review and owner merge | Approve the direction now; rule on each PR | M2 and M3 cannot start |
| **I3-D7** (new) | Model provider in dev and CI | CI uses only the deterministic mock provider (no key in CI; the repo is public). Real model calls happen only in a dev environment the owner controls, with a key the owner holds. Agents never handle the key (`CLAUDE.md` rule 3) | Accept | AI-001a has no defined test path |
| **I3-D8** (new) | B-10 and the eval gate | §8: (a) interim SYNTHETIC golden set, A4 completed later; (b) hold AI stories until B-10 and a private repo | (a), with A4 explicitly marked interim on each AI story | M2 cannot reach Done |
| **I3-D9** (new) | Network failures on the web client | Map `fetch` network errors to a typed offline error that `ResourceState` shows as Offline (a B4 follow-up for bp-frontend-platform), or let screens handle `TypeError` themselves | Map to a typed offline error; architect confirms in spec §2.8 | The Offline state has no trigger; R4 fails |
| **I3-D10** (new) | How big the generated plan is in I-3 | S04.1 asks for ≥ 30 items. I-3 could generate the full 30-item plan, or a small plan (for example 3 items) with the 30-item gate in E3 | Small plan in I-3; S04.1 stays a G2 gate | AI-006a sizing is unclear |
| **I3-D11** (D9) | Backlog bookkeeping | The delivery lead adds the NEW IDs and milestones M1–M3 to `BACKLOG.md` and `STATUS.md` in a docs PR; one lead session dispatches I-3 | Accept | Stories have no IDs (DoR fails) |
| **I3-D12** (new) | G-FE-06 and G-FE-21 | Field list for the profile; whether the first-run milestone is M3 | AI seat proposes fields; milestone at M3 | M3 cannot start |
| **I3-D13** (new) | Ownership gaps in §7 | knowledge module; metering and policy seats | `modules/brands` for BE-013a; split AI-003a and POL-001a so each seat writes only its own modules | Cross-area writes need a Handoff on every PR |
| — (D6, D7, D8 of the earlier draft) | Frontend libraries; B4 scope; QA bundling | D7 is done (B4 merged as spec §2.8). D6 (TanStack Query, React Router, MSW 2, Testing Library, Playwright as dev deps) and D8 (QA bundles) are folded into P-02 and §6 | Confirm D6 with P-02's PR | — |

## 10. Definition of Ready and Definition of Done for I-3 stories

These add measurable checks to `DEFINITION-OF-DONE.md` (R1–R10, 2.1–2.6) and the operating model §6. They do not
replace them.

### 10.1 Ready (all must be true before dispatch)

| # | Check | Measured by |
|---|---|---|
| DR1 | The owner has approved this plan (I3-D1) and every decision the story lists | The decision is in `DECISIONS.md` on `main` |
| DR2 | Branch protection on `main` is active with the six Q13 checks | `gh api repos/trrkiran007/AutoPilot/branches/main/protection` returns 200 and lists them |
| DR3 | The story has a backlog ID, seat, size S or M, and acceptance IDs | Row exists in `BACKLOG.md` on `main` |
| DR4 | Its contract and schema dependencies are merged | `git merge-base --is-ancestor` on the contract or migration PR's merge commit |
| DR5 | Its QA bundle is merged (red) on `main`, for risk H stories | The bundle's merge commit precedes the story's branch point |
| DR6 | One writer, a non-overlapping write set, no other live session on the branch | `git worktree list`, open PRs and live sessions checked and recorded in the dispatch |
| DR7 | Fewer than 5 PRs await human review | `gh pr list` count at dispatch |
| DR8 | For UI: UX-I3 covers the screen in all five states at desktop and 375 px | Files exist under `design/` |

### 10.2 Done (story)

| # | Check | Measured by |
|---|---|---|
| DD1 | All QA tests for the story pass, unedited by the implementer | CI at the merged head; `git diff` of QA paths empty except QA commits |
| DD2 | All 7 CI checks pass at the head SHA, none skipped | `gh pr checks` |
| DD3 | `bp-reviewer` approved; `bp-security` approved for risk H | Review comments name the head SHA |
| DD4 | Removed or weakened assertions: none, or each one owner-approved | PR body |
| DD5 | For UI: screenshots at desktop and 375 px; axe clean | PR body and CI |
| DD6 | For AI: DoD A1–A6, with A4 marked interim if I3-D8 (a) | Ledger and eval output in the PR |
| DD7 | Merged by the human tech lead with a merge commit | `git log --merges` |
| DD8 | `STATUS.md` updated from evidence | Delivery-lead docs PR |

### 10.3 Done (milestone)

- **M1:** Q-I3-E2E (M1 part) passes in CI against the real API and database; the owner clicks through it once and
  accepts it.
- **M2:** the journey's draft step goes through the gateway (mock provider in CI, a real provider in the owner's dev
  environment); ledger, usage and audit rows exist; a paused workspace and an exhausted quota both refuse without a
  provider call.
- **M3 (I-3 done):** the adopted definition in §1 is met, including S02.1, S02.4, S02.5 and S02.6; the owner accepts.

## 11. Changes from the 2026-12-15 draft

| Draft | Now | Why |
|---|---|---|
| J1 (no AI, no brand) as the plan | J1 is Option B's M1 only; the plan is the adopted I-3 | `SPRINT-RESET-2026-12-15.md` §4, adopted with #17 |
| "No contract change needed" | Two contract PRs (C-I3a, C-I3b) and one migration (M-I3a) | True for J1 only; the AI and extraction steps need them |
| B4 planned on paper | B4 merged (#28, `4da624b`); its follow-ups are I3-D9 and ARC-003 | Done |
| `vite.config.ts` had no owner | Owned by bp-frontend-platform (web shell) | `CLAUDE.md` §3 since #23 |
| Decisions D1–D9 | I3-D1 to I3-D13 | `DECISIONS.md` already uses D-1 to D-13 |
| G-FE-06, G-FE-21, B-10, BE-013 mentioned in passing or not at all | Each placed in §5.1 and §8 | Owner request |
| "One lead session" | Lead per story, pre-flight checks recorded (§2) | Operating model §3.1 |
| Repo private | Repo public; no real brand material or keys in it | `STATUS.md`, 2026-12-16 |

## 12. Risks

1. **Review load.** About 45 PRs, more than half risk H. The §8 throttle will pause dispatch at times; plan for it.
2. **Gaps not closing in time.** G-FE-06 and B-10 have no owner date in this plan. If they slip, M3 slips; M1 and M2
   do not.
3. **Public repository.** Any accidental real data, key or client material is published at once. The secret scan
   runs on every PR, and all fixtures stay SYNTHETIC.
4. **Seat boundaries** (§7). Unresolved, they add a Handoff to many PRs and invite two-writer conflicts.
5. **Expectation.** M1 has no AI. The M1 demo must say so.
6. **Second lead session.** Only one session dispatches I-3 (I3-D11).
