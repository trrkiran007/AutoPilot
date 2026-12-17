# I-3 first product journey: planning proposal

**From:** delivery lead (I-3 planning lead) · **Date:** 2026-12-16 · **Revision:** 3.1, after the independent reviews of
revision 1 (`b094fd1`), revision 2 (`738c1ac`) and revision 3 (`3476c14`); §13 maps each finding to its fix · **Status:** **Approved plan** (merged by the owner as PR #29,
`96040ee`, 2026-12-17; I3-D1 Option B decided the same day). The proposal itself decides nothing: every decision in §9 is the owner's, and
the owner's rulings are in `docs/DECISIONS.md`, "I-3 first journey: owner decision register" (PR #30, `927cb65`). Where
a ruling differs from this text, the ruling wins. Seven rows are decided (I3-D1, I3-D5, I3-D9, I3-D11, I3-D12a, I3-D14,
I3-D18); the others are pending.
**Baseline:** `main` = `95a62a0de66f22d4cbc510c2b530ae529e4bf153` (PR #17 merged). `openapi.yaml` sha256
`749d4cd1dd5ea11d4083eee696b4882bf40f7a65defc2f989afc82f44908341d`. Line numbers below are at that commit.
**Supersedes:** the earlier chat-only draft `FIRST-JOURNEY-PROPOSAL.md` (2026-12-15, read at `50e7896`; never
committed). §11 lists what changed from it.
**Scope of this PR:** this file, and the test-first procedure in `SPRINT-PLAYBOOK.md` §2 (§6.1). No application code, migration, contract change, implementation branch or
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
| `main` | `95a62a0`, matches the baseline. The only open PR is this one (#29). |
| Branch protection (Q13) | **Active since 2026-12-16** (checked by the delivery lead after the owner applied it). Earlier the same day: 404 "Branch not protected" while public, then 403 "Upgrade to GitHub Pro or make this repository public" while briefly private. Now `gh api …/branches/main/protection` returns 200 with exactly the six Q13 checks (`toolchain`, `contracts`, `ownership`, `lint, typecheck, test, build, audit`, `database suite`, `secret scan`), pull request required (0 approvals), conversation resolution required, admins included, linear history off, force pushes and deletions off, branches not required to be up to date. No rulesets. **DR2 is met.** The other owner condition, approval of this plan, was met on 2026-12-17: I3-D1 Option B decided and this plan merged (PR #29, `96040ee`). See `DECISIONS.md` for every ruling |
| Repository visibility | **Public** (API `visibility: public`), by the owner's choice, recorded in `STATUS.md`. It was briefly private on 2026-12-16 and was made public again so that branch protection works on the current GitHub plan. Consequences in §8 (B-10) and §7 (credentials). |
| Live sessions on this repo | One other: "BrandPilot AI team kickoff" (`local_8ba4964b…`), idle, waiting for input, last PR #20 (merged). It holds no I-3 branch. The independent ChatGPT reviewer is outside the machine and read-only. |
| Worktrees | 27, all on branches that are merged or closed (ARC-001, DEL-001, GATES, OPS-001a), plus this PR's. None is named for an I-3 story. |
| Unpushed commits | `bp/ARC-001-B2-demo-ac39` (1) and `-ac41` (1): the closed demo PRs #21 and #22. `bp/ARC-001-contract-pipeline-spec` (6, 2026-12-14): phase-A history superseded by PR #6 (`e567f92`). None touches I-3 paths. |
| Untracked files in the main checkout | `docs/04-delivery/brandpilot-ai-team-ramp/` (the ramp package, already committed verbatim as `ai-team-ramp-input/` by #17) and `docs/Human Team Implementation Plan.pdf` (never read or committed). Not touched. |

No branch or worktree for any story below exists yet. This PR's branch is `bp/DEL-002-first-journey-proposal`.

## 3. Scope options for the owner (decision I3-D1)

The adopted I-3 needs four things the repository does not have yet. Each is a dependency, not a reason to drop
the scope:

1. **Contract slices.** The brand profile's `content` is an open object (`openapi.yaml:3674`, and `:3691` for the
   create body), so a "typed" profile is not pinned by the contract. The contract has no operation that starts an AI
   draft, and no operation or job kind that starts brand extraction: `createCampaign` stores a brief only
   (`openapi.yaml:1616`), and the `Job.kind` enum (`openapi.yaml:3347`) has `knowledge_ingest` but nothing for
   generation or extraction.
2. **A schema slice.** The migrations have `usage_ledger`, `usage_counters`, `knowledge_sources`, `knowledge_chunks`,
   `jobs`, `pauses` and `policy_decisions`, but no table for the per-call model ledger (AI-001a, DoD A1) or the
   prompt registry (AI-001b).
3. **A pause control, and what a pause means in I-3.** The contract already has `listPauses`, `createPause` and
   `resumePause` (`openapi.yaml:1497-1585`) and the `pauses` table exists, but nothing implements them and no screen
   sets a pause. The contract describes the operation as "Pause publishing", and I-3 has no publishing, so the
   contract's wording must change for a pause to stop anything in I-3 (I3-D15, carried by C-I3a).
4. **Real brand material for the eval gate.** DoD A4 needs the golden set (AI-011), which is blocked on B-10 (§8).

| | **Option A: adopted I-3 in full, one increment** | **Option B: adopted I-3, delivered in three milestones (recommended)** | **Option C: I-3 without extraction** |
|---|---|---|---|
| What | Every step at once, including AI extraction of the brand profile from a URL | M1: the governed loop with a typed brand profile (closed M1 schema) and typed draft. M2: AI drafts through the gateway, with quota and a working pause control. M3: URL knowledge source and AI extraction (BE-013a → AI-004a). I-3 is done at M3 | Brand profile is typed (with provenance `user_typed`). AI drafts only. BE-013 and extraction move to I-4 |
| First thing the owner can click | Only at the end | M1, about 3–4 weeks after start | M2-equivalent |
| Blocked by | G-FE-06, G-FE-21, B-10, the contract and schema slices, the sign-in decision, all at once | M1: I3-D2, I3-D3, I3-D5, I3-D9, I3-D12a, I3-D14, I3-D17, I3-D18. M2: I3-D6, I3-D7, I3-D13, I3-D15, I3-D16. M3: I3-D8, I3-D12b | As B's M2 |
| Matches the adopted definition | Yes | Yes, at M3 | **No.** Needs the owner to amend `SPRINT-RESET-2026-12-15.md` §4 |
| Review load | About 43 merged PRs in one queue; risky PRs bunch up | The same PRs, but each milestone ends in an accepted demo | About 36 merged PRs |
| Main risk | A long run with nothing accepted; the queue throttle (§5.2) stalls it | Three demos to prepare; M1 has no AI, so say so plainly at the M1 demo | Blueprint §20's AI brand-profile review in the first weeks (G-FE-21) is not met |

**Recommendation: Option B.** It keeps the adopted definition, gives the owner an accepted, clickable result early,
and lets the open gaps (G-FE-21, B-10) close while M1 and M2 are built instead of before anything starts. §4 onward
plans Option B. Options A and C use the same stories; only their grouping changes.

## 4. Stories (Option B)

**Columns.** *Seat* is the single writer, and every story's write set is inside that seat's `CLAUDE.md` §3 paths
(§7). *Size*: S = 2 ideal days, M = 4 (`BACKLOG.md` §1). *Risk*: H means `CLAUDE.md` §5 (security review and
line-by-line human review). **NEW** means a split or cut the delivery lead adds to `BACKLOG.md` after the owner
approves (I3-D11); the parent ID stays, and §4.5 lists what each child takes from its parent and what it defers.
*Depends on* lists only things that must be **merged** first. A story's QA part is not a dependency: it lands in the
same merge (§6.1).

### 4.0 Shared foundations

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| UX-I3 **NEW** (cut of UX-002, UX-004, UX-005) | Screens for the whole journey, including the pause control, × five states, copy, 375 px layouts. Functional styling only (no tokens, G-FE-18). Meets DoR R4 | bp-ux (design files) | M | — | — |
| QA-001a **NEW** (cut of QA-001) | Playwright harness, Docker Postgres with migrations, SYNTHETIC seed (2 tenants, **2 users each**: in each tenant one editor and one distinct approver, so the approval journey and the self-approval refusal can run in every workspace, I3-D18 ruling), canary strings. Test infrastructure only: no test in it is red on `main` | bp-qa | M | — | — |
| QA-002a **NEW** (cut of QA-002) | Isolation-suite entries for every new route and table in I-3 (DoR R5). Written from the contract and migrations, not from code. Delivered as QA parts: the first part lands **with** BE-004 (§6.1); each later story's QA part carries that story's entries | bp-qa | S | H | — (lands with BE-004) |

### 4.1 M1: the governed loop without AI

Sign in → workspace → typed brand profile → typed campaign brief → typed Instagram/Facebook draft → submit → approve.

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| **C-I3p** **NEW** | M1 contract PR. (1) Closes the brand profile `content` (`openapi.yaml:3674, 3691`) as a closed M1 schema with the fields I3-D12a names, typed and length-bounded; `field_provenance` keys limited to those fields. M3 may only **add optional** fields to it (§7.1). (2) Adds the self-approval refusal to `approveRequest` (`:2155`): if I3-D18 (a), the approver may not be the request's submitter or the author of the version being approved, refused with `403 forbidden` (an existing code, `:3301`). D-4 structural review (`CLAUDE.md` rule 12) | bp-architect | M | H | I3-D12a, I3-D18 |
| **S-I3n** **NEW** (B4 follow-up) | Spec amendment, `CONTRACT-PIPELINE-SPEC.md` §2.8 (`:632`): how the web client reports a network failure, per I3-D9 (a typed offline error instead of a raw `TypeError`), and what `client.ts` exports for it | bp-architect | S | — | I3-D9 |
| BE-004 | `pg` pool; each request is a transaction with `app.tenant_id` set; cross-tenant ids return 404 | bp-backend | M | H | ARC-001 B3 (merged). OPS-002a (AWS) waived for local Postgres (I3-D5) |
| BE-007 | `Idempotency-Key` replay and `409 idempotency_conflict` (required on the POSTs, `openapi.yaml:3187`) | bp-backend | M | — | BE-004 |
| BE-006a **NEW** (split of BE-006) | Audit writer only (DoD B3) | bp-backend | S | H | BE-004 |
| BE-002a **NEW** (split of BE-002) | Sign-in per I3-D2; cookie session, CSRF, `getMe`, `signOut` | bp-backend | M | H | BE-004, I3-D2 |
| BE-011a **NEW** (cut of BE-011) | `createBrand`, profile versions with `If-Match`/ETag (`openapi.yaml:677, 745, 789`) against the closed M1 schema; provenance stored as sent | bp-backend | M | — | BE-004, BE-007, C-I3p |
| BE-023a **NEW** | `listMembers` only, so a reviewer can be named | bp-backend | S | — | BE-004 |
| BE-015a | Campaigns (brief stored), content items, immutable versions with `content_hash` | bp-backend | M | — | BE-004, BE-007, BE-006a |
| **BE-016-I3** **NEW** (cut of BE-016a and BE-016b; §4.5) | Submit, list, get, approve; the approval is bound to the exact version (`version_seen`); I3-D3 role rule; self-approval refused per I3-D18; scope per I3-D17 | bp-backend | M | H | BE-015a, BE-023a, C-I3p, I3-D3, I3-D17, I3-D18 |
| P-02 | Router, layouts, auth guard, 404 and 500 pages | bp-frontend-platform | M | — | ARC-001 B4 (merged) |
| **P-NET** **NEW** (B4 follow-up) | `apps/web/src/app/api/`: map `fetch` network failures to the typed offline error S-I3n defines, so no raw `TypeError` reaches a screen; tests from `bp-qa` (Q-I3-4) | bp-frontend-platform | S | — | S-I3n |
| P-03a **NEW** | Sign-in screen for I3-D2 | bp-frontend-platform | S | H | P-02 |
| P-04 | CSRF from `verifyOtp`; 401 to sign-in; logout clears every cache | bp-frontend-platform | M | H | P-03a |
| P-07 | Workspace from `/me`; workspace-scoped query keys | bp-frontend-platform | M | — | P-04 |
| P-11a **NEW** (cut of P-11, P-12a) | Brand profile: create and edit the M1 fields; version saved | bp-frontend-platform | M | — | P-07, C-I3p |
| C-02a **NEW** (split of C-02) | `ResourceState` with the five states, without tokens. Offline is driven by P-NET's typed error | bp-frontend-content | S | — | UX-I3, P-NET |
| C-07a **NEW** (cut of C-07) | Campaign brief form (goal, audience, offers, dates) | bp-frontend-content | S | — | C-02a, P-07 |
| C-11s **NEW** (cut of C-11a) | Draft editor (2,200-character caption), "My posts", "Send for approval" with a reviewer picker | bp-frontend-content | M | — | C-02a, P-07 |
| C-19 | Approver's pending list and the exact version; one-tap Approve at 375 px | bp-frontend-content | M | H | C-02a, P-07 |
| OPS-e2e **NEW** | CI job that runs the journey test | bp-devops | S | — | QA-001a |

### 4.2 M2: AI drafts through the governed gateway, with quota and pause

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| C-I3a **NEW** | M2 contract PR. (1) A generation operation (for example `POST /campaigns/{id}:generate`, 202 + job), a `Job.kind` for it, a typed `generation_failed` outcome, and the `409 paused` (`:3311`) and `quota_exceeded` refusals. (2) The pause semantics I3-D15 decides, written into `createPause`, `resumePause` and `Pause` (`:1526-1585`, `:4018`): what a pause stops, the scopes I-3 accepts (others refused with `409 capability_unavailable`, an existing code), who sets and lifts it, and that human approval is unaffected. D-4 structural review | bp-architect | M | H | I3-D6, I3-D15 |
| M-I3a **NEW** | Migration: model-call ledger and prompt registry tables, RLS forced | bp-architect | S | H | I3-D6 |
| AI-001a (reduced for I-3, I3-D16) | Gateway core: provider interface; a deterministic mock provider for CI; **one** real provider adapter with the model configurable (Haiku and Sonnet model ids as configuration); timeouts; one ledger row per call with cost in INR (DoD A1). **No automatic provider fallback in I-3:** a provider failure is a typed failure (S04.4 path). Fallback is AI-001c (§4.5) | bp-ai-engineer | M | H | M-I3a, I3-D7, I3-D16 |
| AI-001b | Prompt registry; prompt version on every call | bp-ai-engineer | M | H | AI-001a |
| **AI-003a.1** **NEW** (split of AI-003a) | `modules/metering`: reserve, commit, release over `usage_ledger` and `usage_counters`; idempotent usage events; quota refusal typed. Exposes one service interface | bp-backend | M | H | BE-004, BE-007, I3-D13 |
| **AI-003a.2** **NEW** (split of AI-003a) | `modules/gateway`: call AI-003a.1's reserve before any provider call, commit or release after; mock provider call count stays 0 when exhausted | bp-ai-engineer | S | H | AI-001a, AI-003a.1 |
| **POL-001a.1** **NEW** (cut of POL-001) | `modules/policy`: `createPause`, `listPauses`, `resumePause` (`openapi.yaml:1497-1585`) for the scopes I3-D15 names; reason required; audit rows for set and lift; one read interface "is this workspace or campaign paused" | bp-backend | M | H | BE-004, BE-007, BE-006a, I3-D13, I3-D15 |
| **POL-001a.2** **NEW** (cut of POL-001) | `modules/generation`: pause check through POL-001a.1's interface before generation: a paused scope gets the typed refusal and no provider call is made | bp-ai-engineer | S | H | AI-001a, POL-001a.1, C-I3a |
| **C-PAUSE** **NEW** (cut of the pause screens in UX-I3) | `features/pause`: pause and resume with a reason, an active-pause banner on the workspace, the refusal shown in plain words | bp-frontend-content | S | H | POL-001a.1, C-02a |
| AI-006a | Brief to a small plan (I3-D10 sets how many items) | bp-ai-engineer | M | H | C-I3a, AI-001b, AI-003a.2, POL-001a.2, BE-015a |
| AI-006b | Instagram and Facebook draft variants, schema-validated, bounded retries | bp-ai-engineer | M | H | AI-006a |
| AI-011s **NEW** (interim) | SYNTHETIC golden set and eval run in CI, labelled interim (I3-D8) | bp-ai-engineer | S | — | AI-001b |
| C-11g **NEW** | "Generate drafts" in the brief, job progress by polling `getJob` (`openapi.yaml:2974`), drafts open in the editor | bp-frontend-content | M | — | C-I3a, C-11s |

### 4.3 M3: knowledge source and AI brand extraction (completes the adopted I-3)

| ID | Slice | Seat | Size | Risk | Depends on |
|---|---|---|---|---|---|
| C-I3b **NEW** | Contract PR completing G-FE-06: an extraction job kind and trigger, and any further profile fields I3-D12b adds, all optional (§7.1). D-4 review | bp-architect | M | H | C-I3p, I3-D12b, I3-D6 |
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
| Stories | 21 | 13 | 7 | 3 | **44** |
| Ideal days (implementation) | 68 | 42 | 26 | 10 | **146** |
| QA parts (§6), ideal days | about 10 | about 7 | about 4 | — | **about 21** |
| PRs merged to `main` (QA parts land inside them, §6.1; QA-002a's first part lands with BE-004) | 21 | 13 | 7 | 2 | **43** |
| Risk H among merged PRs | 8 | 11 | 5 | 0 | **24** |

At D-020's 3–5 PRs a day, with risky PRs counting double (43 + 24 = 67 review units), that is roughly **14–23 review
days**. Each QA part is also reviewed by `bp-reviewer` on its own draft PR before the implementer starts (§6.1); that
adds agent review time, not human merges.

The path through the waves (§5.2) is about **68 ideal days** of agent work (W0 8, W1 16, W2 18, W3 14, W4 12). How many
calendar days an agent's ideal day takes is what G-CAL measures, so the calendar forecast is a hypothesis: about
**7–9 calendar weeks** at 0.5 FTE review if agent work keeps ahead of review (M1 at about weeks 3–4, M2 at about weeks
5–7, M3 at about weeks 7–9), longer if it does not. These are forecasts, not commitments (operating model §10).

Revision 1 said 130 ideal days, about 45 PRs and 6–8 weeks; revision 2 said 142, 41 and 7–9. The increase is C-I3p
(+4), the pause control (+6: POL-001a.1 and C-PAUSE, less the old POL-001a), the metering split (+2) and, in
revision 3, the offline error (+4: S-I3n and P-NET). The self-approval rule and the pause semantics add text to C-I3p
and C-I3a and a check to BE-016-I3 and POL-001a.1, within their sizes. Removing fallback from AI-001a keeps it at M
(it was the part most likely to push it over). The PR count is lower than revision 1's because QA parts no longer
merge as separate PRs.

### 4.5 Traceability of the split and cut stories

Each child keeps its parent ID. What it takes and what stays with the parent:

| Child | Takes from the parent | Stays with the parent (deferred out of I-3) |
|---|---|---|
| **BE-016-I3** | From BE-016a (FR-040): submit, list, get, approve. From BE-016b (FR-041): version binding by `version_seen`. From BE-016b (FR-042), if I3-D18 (a): self-approval refusal as a fixed I-3 rule (approver ≠ submitter and ≠ author of the approved version), not yet a policy setting. Its own interim role check (I3-D3) in place of BE-005 | BE-016a: reject (`rejectRequest`, `openapi.yaml:2185`) and request changes (`requestChanges`, `:2211`) unless I3-D17 brings them in; the full state machine. BE-016b: stale-approval reset on edit (S05.4), the policy-driven form of the separate-approver rule, policy snapshot in the approval event (needs POL-001). BE-005 stays a prerequisite of what remains; when it lands, BE-016-I3's interim check is replaced, not extended |
| | **Acceptance in I-3:** S05.1 for submit and approve only; S05.2 for "an approval is bound to one version"; S05.6 for the fixed rule, if I3-D18 (a). S05.3 and S05.4 are not claimed. The backlog row for BE-016a stays open, marked "partly delivered by BE-016-I3" | |
| AI-001a | Provider interface, mock provider, one real adapter with the model configurable, timeouts, the per-call ledger (DoD A1) | **Automatic provider fallback**, moved to **AI-001c** **NEW** (bp-ai-engineer, S, after AI-001a; not in I-3). AI-001c is the one place the deferred fallback is recorded; AI-001a's row is marked "reduced for I-3; fallback moved to AI-001c" |
| AI-003a.1 / .2 | All of AI-003a (S08.1, S08.4, S08.5, S08.6, S15.1), split by module owner | Nothing; both children together close AI-003a |
| POL-001a.1 / .2 | From POL-001: the `pauses` table in use (it exists), the pause read path, and set and lift through the contract's operations, for the scopes and meaning I3-D15 fixes | POL-001: `policy_modes`, `policy_rules`, versioned pause flags, append-only `policy_decisions` with `prev_hash` (I3-D4). Tenant and channel scopes, and the pause's effect on publishing, arrive with publishing (E3) |
| BE-011a | BE-011 for the M1 fields: versions, ETag, If-Match (S02.2, S02.3) | Restore as a new version (S02.7), and the M3 fields |
| BE-013a | BE-013 for URLs | Files (S3) |
| S-I3n / P-NET | The B4 review's open item: network failures not mapped to `ApiError` (PR #28) | — |
| QA-002a | QA-002's suite entries for I-3's routes and tables | The CI guard that fails a new tenant-scoped resource with no entry (S13.1) |

## 5. Sequencing and parallelism

### 5.1 Dependency chains

**BE-013.** BE-013a needs BE-004 (tenant context), BE-007 (its POST takes `Idempotency-Key`) and I3-D13 (which module
holds it). Ingestion runs in the worker, which `CLAUDE.md` §3 gives to `bp-integrations`. AI-004a cannot start until
BE-013a and INT-ING can produce chunks, and until C-I3b has merged:

```
BE-004 → BE-007 → BE-013a → INT-ING ──────────┐
                  AI-001b → AI-005a ───────────┼→ AI-004a → P-12a
I3-D12a → C-I3p ──→ I3-D12b → C-I3b ───────────┘
```

BE-013a is M3 work but starts in W3, as soon as the backend lane finishes M2's backend stories, so that INT-ING and
AI-004a are not waiting on it.

**Pause.** `I3-D15 → C-I3a → POL-001a.1 → {POL-001a.2, C-PAUSE}`. C-I3a carries the pause semantics and `409 paused`.

**Quota.** `I3-D13 → AI-003a.1 → AI-003a.2 → AI-006a`.

**Profile and approval.** `{I3-D12a, I3-D18} → C-I3p → {BE-011a, P-11a, BE-016-I3}`. This is on M1's critical path,
which is why C-I3p is the architect's first story.

**Offline.** `I3-D9 → S-I3n → P-NET → C-02a`. S-I3n follows C-I3p in W0; P-NET follows P-02 in W1, so it merges well
before C-02a in W2.

### 5.2 Writer slots (at most 3; operating model §5)

`bp-qa` writes tests alongside and does not count. `bp-ux` writes design files only and is counted anyway, to be
safe. Reviewers are read-only. A slot is a lane that seats hand over to each other; a seat never holds two slots.

| Wave | Slot 1 (backend lane) | Slot 2 (frontend lane) | Slot 3 (contract and AI lane) | Wave ends when |
|---|---|---|---|---|
| **W0** (after owner approval and protection) | bp-backend: BE-004 (with QA-002a's first part) → BE-007 | bp-ux: UX-I3 | bp-architect: C-I3p → S-I3n | C-I3p, S-I3n and UX-I3 merged |
| **W1** | bp-backend: BE-006a → BE-002a → BE-011a | bp-frontend-platform: P-02 → P-NET → P-03a → P-04 → P-07 (on MSW fixtures from the contract) | bp-architect: C-I3a → M-I3a | M-I3a merged |
| **W2 (M1 closes)** | bp-backend: BE-023a → BE-015a → BE-016-I3 | bp-frontend-platform: P-11a, then bp-frontend-content: C-02a → C-07a → C-11s → C-19, then bp-devops: OPS-e2e | bp-ai-engineer: AI-001a → AI-001b | M1 accepted |
| **W3 (M2 closes)** | bp-backend: AI-003a.1 → POL-001a.1 → BE-013a | bp-frontend-content: C-PAUSE → C-11g, then bp-architect: C-I3b | bp-ai-engineer: AI-003a.2 → POL-001a.2 → AI-006a → AI-006b → AI-011s | M2 accepted |
| **W4 (M3 closes)** | bp-integrations: INT-ING | bp-frontend-platform: P-15a → P-12a | bp-ai-engineer: AI-005a → AI-004a | M3 accepted |

Wave lengths in ideal days are set by the longest lane in each wave:

| Wave | Backend lane | Frontend lane | Contract and AI lane | Wave length |
|---|---:|---:|---:|---:|
| W0 | 8 | 4 | 6 | 8 |
| W1 | 10 | 16 | 6 | 16 |
| W2 | 10 | 18 | 8 | 18 |
| W3 | 12 | 10 | 14 | 14 |
| W4 | 4 | 12 (P-12a waits for AI-004a) | 8 | 12 |
| **Total** | | | | **68** |

W2's frontend lane is the longest stretch in the plan, which is why OPS-e2e is the first fourth-writer candidate.

**Serialised inside the waves.** C-I3b is drafted in W3 in the frontend lane, which has slack there (C-PAUSE and
C-11g take about 6 of W3's 14 days), and it must merge before AI-004a starts in W4. I3-D12b must be ruled
before C-I3b starts.

**A fourth writer** is justified only when all of these hold: its paths are disjoint from all three active write sets;
it shortens the critical path; and fewer than 5 PRs await human review at dispatch (operating model §8; DR7). The
candidates are:
- **OPS-e2e in W2** (`.github/` only), so the M1 journey test is in CI before C-19 finishes.
- **C-I3b in W3** (contract files only), if the frontend lane runs late.
- **AI-005a in W3** (bp-ai-engineer is busy, so this is not possible: one seat, one slot). It is listed so nobody tries.

The default is three.

### 5.3 Must be serialised

- Every contract PR (C-I3p, C-I3a, C-I3b) before any code that calls its operations or schemas; each with its D-4
  structural review and an owner merge. The spec amendment S-I3n before P-NET.
- Every migration (M-I3a) before the code that uses its tables.
- Within bp-backend: BE-004 first; BE-007 before any POST; BE-006a before any audited mutation.
- `pnpm-lock.yaml` changes go with the `package.json` owner's PR, one at a time.
- Each story's QA part is frozen and reviewed before the implementer starts (§6.1).
- POL-001a.1 before POL-001a.2 and C-PAUSE; AI-003a.1 before AI-003a.2.

### 5.4 Can run in parallel

- UX-I3, C-I3p and BE-004 in W0.
- Backend and frontend-platform in W1: the frontend works on MSW fixtures generated from the contract.
- AI gateway work (AI-001a/b) beside backend W2: disjoint modules.
- QA parts for the next stories in any lane, beside everything (QA does not take a slot).
- Read-only reviews (`bp-reviewer`, `bp-security`) beside everything.

## 6. Test-first plan and QA responsibilities (D-019; operating model §7.1)

### 6.1 How tests come first without turning `main` red (proposal for I3-D14)

**The conflict revision 1 had.** It said QA's tests merge to `main` red before the code. But Q13 requires the `lint,
typecheck, test, build, audit` check on `main`, and `SPRINT-PLAYBOOK.md:142` says "CI is red on `main`: stop all
dispatch". A red bundle on `main` would stop every other lane. PR #16 avoided that only by keeping its tests out of
the default `test` script (a separate `test:contract` that CI did not run). PR #27 never merged on its own: its
commits were merged into B4's branch and landed on `main` with B4 in #28 (`5ec258a`, `4da624b`).

**Proposed process, "frozen QA part, joint merge"** (what #27 and #28 did, written down). This PR also amends
`SPRINT-PLAYBOOK.md` §2 to match: its state diagram's `TestsFirst --> Building: bp-qa tests merged (failing)` becomes
"tests frozen and reviewed (QA freeze SHA), not merged", and a new §2.1 states the steps below. That keeps one
procedure, not two. If the owner rules I3-D14 differently, the playbook change comes out of this PR before it merges.

1. `bp-qa` writes the story's QA part from the acceptance criteria and the contract, **blind to the implementation**,
   in its own worktree, on `bp/<story>-qa`, branched from `main`. It opens a **draft** PR to `main` that states it is
   not merged on its own.
2. `bp-reviewer` reviews the QA part for test quality: each assertion traces to an acceptance ID, and the tests fail
   for the right reason against `main` (the #16 classification: correctly red, red because of a test defect,
   unexpectedly green). The delivery lead records the reviewed head as the **QA freeze SHA** in the story's dispatch.
3. The implementer's branch starts **from the QA freeze SHA**, so the tests are ancestors of the code and the history
   shows them first. The implementer never edits QA paths.
4. If a test is wrong, only `bp-qa` changes it, on its QA branch, with the reason and each affected assertion
   (operating model §7.1). The implementer merges the new QA head. Each such change is listed in the implementation PR.
5. The implementation PR contains the QA commits unchanged. It is green on all required checks, and it is the only
   merge to `main`. GitHub then shows the QA PR as merged, as it did for #27.
6. Evidence in the PR body: the QA freeze SHA; `git diff <freeze SHA> <head> -- <QA paths>` is empty, or contains
   only `bp-qa` commits listed by SHA; removed or weakened assertions: "none" or each one listed.

`main` stays green, and the QA author, the QA commits and their order stay independent and visible.

**Alternatives for I3-D14:**
- **(b) Quarantine on `main`.** As #16: red tests merge to `main` but outside the required suite, and the
  implementation PR moves them into it. Trade-off: the tests are on `main` early and visible to every lane; but they
  run in no required check until enabled, and the PR that enables them edits QA-owned test configuration. Useful
  only for the cross-story E2E journey (Q-I3-E2E's M2 and M3 steps can wait in quarantine until their milestone).
- **(c) Merge red and accept a red `main`.** This contradicts `SPRINT-PLAYBOOK.md:142` and Q13. Not recommended.

**Recommendation:** (a), mandatory for `risk:high` stories (operating model §6) and used for every other story that
has a QA part; (b) only for Q-I3-E2E's later-milestone steps.

### 6.2 QA bundles and parts

A bundle is a group of related QA parts, one part per story. Each part follows §6.1 and lands with its story.

| Bundle | Parts for | Key assertions (beyond each story's AC) |
|---|---|---|
| Q-I3-1 API foundation | BE-004 (with QA-002a's first part), BE-007, BE-006a | A second SYNTHETIC tenant gets 404 on every new id; same key and body replays, different body 409, missing key 422; one audit row per mutation with actor, tenant and correlation id |
| Q-I3-2 sign-in | BE-002a, P-03a, P-04 | Per I3-D2. For OTP: always 202, code never in the response or logs, 10-minute expiry, lock after 5 failures, cookie HttpOnly/Secure/SameSite=Lax/Path=/api (QA-019), CSRF refused when missing, `signOut` revokes; the dev email sink refuses to start in production |
| Q-I3-3 governed loop | C-I3p (contract tests), BE-011a, BE-015a, BE-023a, BE-016-I3 | Profile fields outside the M1 schema refused with 422; versions immutable, `content_hash` = sha256; stale `If-Match` 409; caption over 2,200 characters 422; wrong `version_seen` 409; approval only by a named reviewer with the role I3-D3 gives; if I3-D18 (a): the submitter, and the author of the approved version, each get `403 forbidden` on approve even when they hold the approver or owner role, the request stays pending and no decision row is written; `approval_events` rows |
| Q-I3-4 web | P-02 to P-11a, P-NET, C-02a to C-19 | A network failure reaches screens only as the typed offline error (no raw `TypeError`), and `ResourceState` shows Offline; five states on every screen; axe clean; 375 px approval; logout empties caches; query keys carry the workspace; Approve sends the displayed version id |
| Q-I3-5 gateway, quota and pause | AI-001a, AI-001b, AI-003a.1, AI-003a.2, POL-001a.1, POL-001a.2, C-PAUSE | One ledger row per call with model, prompt version, tokens, INR (A1); quota checked before the provider, the mock provider's call count stays 0 when exhausted (A3, S08.6); a pause needs a reason and writes audit rows for set and lift; only the roles I3-D15 names can set or lift it; scopes I-3 does not support get `409 capability_unavailable`; a paused scope makes no provider call; submitting and approving still work while paused; canary strings from another tenant never appear in a prompt (A5) |
| Q-I3-6 generation | C-I3a (contract tests), AI-006a/b, C-11g | Schema-invalid output retried within the bound, then `generation_failed` (A2, S04.4); drafts respect platform limits (S04.2); each draft is a new version with `generated_by: agent` |
| Q-I3-7 knowledge and extraction | C-I3b, BE-013a, INT-ING, AI-005a, AI-004a, P-12a, P-15a | S02.6: `169.254.169.254`, private addresses and redirects to them refused; `robots.txt` honoured; injected instructions in a page have no effect (S02.5, A6); every extracted field has `FieldProvenance` (S02.1); unsourced field marked needs-confirmation (S02.4); an M1 profile version still validates after C-I3b |
| Q-I3-E2E journey | all | Playwright: SYNTHETIC editor signs in, creates the brand profile, writes the brief, (M2+) generates drafts, edits one, sends it; SYNTHETIC approver at 375×812 approves the exact version; (M2+) a workspace pause refuses generation and the approver can still approve; (M1) the submitter cannot approve their own post; database checks for the version, approval binding, audit rows, ledger and usage rows; a second-tenant user gets 404. The M1 part lands with OPS-e2e; the M2 and M3 steps wait in quarantine (§6.1 (b)) until their milestone |

**No circular dependency.** No QA part depends on an implementation story being merged. QA-002a's first part is
written from the contract and migrations and lands with BE-004. Revision 1 listed "QA-002a depends on BE-004" while
also requiring its tests before BE-004; that edge is removed.

QA also owns the conformance obligations that become due: QA-016 (`X-Correlation-Id` on every response), QA-018
(`Location` on 201/202, `ETag` on brand profile and content items) and QA-019 (cookie attributes)
(`BACKLOG.md`, ARC-001 obligations).

## 7. Contract slices and file ownership

| Slice | Operations (all exist unless marked NEW) | Change needed, and by whom |
|---|---|---|
| Sign-in | `startOtp`, `verifyOtp` (`openapi.yaml:103, 126`), `signOut` (`:169`), `getMe` (`:223`) | none |
| Workspace and members | `getWorkspace` (`:434`), `listMembers` (`:478`) | none |
| Brand profile | `createBrand` (`:677`), `getCurrentBrandProfile` (`:745`), `createBrandProfileVersion` (`:789`), `listBrandProfileVersions` (`:765`) | **C-I3p** (M1) closes `content` with the M1 fields; **C-I3b** (M3) may add optional fields |
| Knowledge | `createKnowledgeSource` (`:971`, 202 + job), `getKnowledgeSource` (`:1004`) | none for BE-013a; **C-I3b** adds the extraction trigger and job kind |
| Brief and drafts | `createCampaign` (`:1616`), `createContentItem` (`:1788`), `createContentVersion` (`:1884`), `getJob` (`:2974`) | **C-I3a** adds the generation operation, job kind, and the paused and quota refusals |
| Pause | `listPauses`, `createPause` (`:1497-1552`), `resumePause` (`:1553-1585`); schemas `Pause` (`:4018`), `PauseCreate` (`:4043`) | **C-I3a** rewrites the descriptions to the I3-D15 semantics (today they say "Pause publishing") and names the I-3 scopes; operations and schemas otherwise unchanged |
| Approval | `createApprovalRequest` (`:2106`), `listApprovalRequests` (`:2080`), `getApprovalRequest` (`:2138`), `approveRequest` (`:2155`); `rejectRequest` (`:2185`) and `requestChanges` (`:2211`) only if I3-D17 brings them in | **C-I3p** adds the self-approval refusal to `approveRequest` if I3-D18 (a) |
| Web client errors | Spec §2.8 (`CONTRACT-PIPELINE-SPEC.md:632`), not `openapi.yaml` | **S-I3n** (bp-architect) defines the offline error; P-NET implements it |

### 7.1 Rule for extending the profile schema

C-I3p makes `content` closed. Stored M1 versions must stay valid after M3, so C-I3b may only **add optional**
properties. Renaming, removing, retyping or making a field required needs a data migration and its own owner
decision. The web client and API are generated from the same contract in one repository, so an additive change
reaches both in the same PR. Q-I3-7 checks that an M1 version still validates.

### 7.2 Paths

From `CLAUDE.md` §3 (lines 65–69 at the baseline):
- bp-backend: `apps/api/src/modules/{tenancy,auth,brands,campaigns,content,approvals,policy,audit,metering,members}`.
- bp-ai-engineer: `apps/api/src/modules/{gateway,generation,quality}`, `evals/`.
- bp-integrations: `apps/worker/` (and its API modules).
- bp-frontend-content: `apps/web/src/features/{home,calendar,editor,approvals,publishing,pause,audit}`.
- bp-frontend-platform: `apps/web/src/{app,features/{auth,onboarding,brands,channels,settings,usage}}`.
- bp-architect: `docs/03-build-pack/contracts/`, `packages/contracts/` (regenerated), `db/migrations/`.
- bp-qa: `tests/`, `apps/*/test/`, `e2e/`, `apps/*/src/**/*.spec.{ts,tsx}`, `apps/*/vitest*.mts`, `db/tests/`.

### 7.3 Ownership: how this plan resolves the seat conflicts (I3-D13)

Revision 1 gave AI-003a and POL-001a to the AI seat although `metering` and `policy` are bp-backend's modules. This
revision splits them so that every story writes only its own seat's paths:

| Backlog story | Module owner's part | AI seat's part | Interface between them |
|---|---|---|---|
| AI-003a | **AI-003a.1**, bp-backend, `modules/metering` | **AI-003a.2**, bp-ai-engineer, `modules/gateway` | One metering service (reserve, commit, release), defined in AI-003a.1's PR and called by AI-003a.2 |
| POL-001 (pause part) | **POL-001a.1**, bp-backend, `modules/policy` | **POL-001a.2**, bp-ai-engineer, `modules/generation` | One read interface ("is this scope paused") from POL-001a.1 |

The pause UI is `features/pause`, which `CLAUDE.md` already gives to bp-frontend-content (C-PAUSE).

**Still open for I3-D13:** `CLAUDE.md` §3 names no module for knowledge sources. BE-013a could live in
`modules/brands` (no ownership change) or a new `modules/knowledge` row (an owner change to `CLAUDE.md` and
`.github/ownership.yaml`). The alternative to the splits, moving `metering` and `policy` to the AI seat, is also an
owner change to those files.

I3-D13 is a **predecessor of M2** (AI-003a.1, POL-001a.1) and of BE-013a. Cross-area writes that remain need a
`Handoff:` line, checked by the ownership job.

### 7.4 What B3 and B4 already give every story (merged in #20 and #28)

- API: each route is bound to its `operationId` through B3's contract decorator and registry, which refuses to start
  if a route is unbound or bound to the wrong operation. Requests are validated against the generated zod schemas,
  and responses are checked against them by the response diagnostic; errors use the one envelope, including
  `not_found` for unmatched routes (#25). Response violations and boundary faults are counted as `DECISIONS.md`
  A-13a–c records. No I-3 story writes its own validation or error shapes.
- Web: every call goes through `api` from `apps/web/src/app/api/client.ts`. Errors arrive as `ApiError`; success
  bodies are checked in development and tests only (D-7). No I-3 story creates a second client.

## 8. G-FE-06, G-FE-21, B-10 and other gaps

| Gap | State at `95a62a0` | Effect on I-3 | Proposal |
|---|---|---|---|
| **G-FE-06** brand profile, extraction and ingestion job shape, provenance and confidence fields (`fe-work-breakdown.md:249`; blocks P-12a, BE-011, AI-004a) | **Partly closed by the contract:** `FieldProvenance` has `source`, `source_ref`, `edited_by_human`, `confidence` (`openapi.yaml:3652`); `KnowledgeSource` has `status` values; `knowledge_ingest` is a job kind. **Still open:** the profile `content` is an open object (`:3674`, `:3691`), and there is no extraction job kind or trigger | M1's "typed" profile is not typed until `content` is closed. M3 cannot be built until the trigger is decided | **Close it in two steps.** I3-D12a (before M1): the M1 field list, put in C-I3p. I3-D12b (before M3): the extraction trigger and any added optional fields, put in C-I3b. Both PRs get a D-4 review and an owner merge |
| **G-FE-21** first-run milestone: AI brand-profile review in week 2 (blueprint §20) or weeks 3–4 (§10) (`screen-inventory.md:77`; `BACKLOG.md` BE-008 Gap) | Open. Owner: Product and Engineering lead | Decides whether AI extraction must be in the first demo (Option A) or can come at M3 (Option B) | I3-D1 and I3-D12b settle it together. Under Option B, the first-run milestone is "AI brand-profile review at M3" (about weeks 7–9). BE-008 (onboarding progress) stays out of I-3 |
| **B-10** ZenStudios real brand material and a baseline (`DISCOVERY-REPORT.md:428`; blocks AI-011, DoD G1.7) | Open | DoD A4 (eval gate) cannot be met for AI stories without a golden set. **The repository is now public**, so real client material must not be committed to it | I3-D8: (a) an interim SYNTHETIC golden set, labelled interim, so AI stories can be "Done (interim eval)" and DoD A4 is completed once B-10 arrives; or (b) hold AI stories in AgentReview until B-10 and a private repo. Real material, when it arrives, stays outside this repository until it is private again |
| Network failures not mapped to `ApiError` (B4 review, PR #28) | Open | The five-state rule's Offline state has nothing to key on | I3-D9, then S-I3n and P-NET before C-02a |
| Production bundle carries every success schema (ARC-003, PR #28) | Open | Bundle budget (P-25, 180 KB gzip shell) later | Not needed for I-3; note only |
| G-A01 roles; G-FE-18 tokens; SEC-11 IdP vendor | Open | Roles interim (I3-D3); plain styling; sign-in per I3-D2 | Out of I-3 scope; tracked |

## 9. Owner decisions needed

IDs are prefixed **I3-** because `DECISIONS.md` already uses D-1 to D-13 for ARC-001. The earlier draft's D1 to D9
map as shown. None of these is decided by this PR. *Needed by* is the first story that cannot start without it.

| ID (old) | Decision | Options and trade-offs | Recommendation | Needed by | If not decided |
|---|---|---|---|---|---|
| **I3-D1** (D1) | Scope and shape of I-3 | §3: A full at once; B three milestones; C without extraction (needs §4 of the sprint reset amended) | **B** | Any dispatch | Nothing can be dispatched |
| **I3-D2** (D2) | How users sign in for I-3 | (a) **Email one-time code**, as the contract already defines (`openapi.yaml:100-150`; the `auth_otp_challenges` and `auth_sessions` tables exist). Codes go to a dev/test capture sink that refuses to start in production; a real email provider is chosen later. Fits ADR-0018's "no homegrown password storage" (`adr/0018…:14, 19`). Trade-off: no real sign-in outside dev until an email provider is chosen; MFA (G-A02) not in I-3. (b) **Wait for the IdP vendor** (SEC-11, ADR-0018 option A). Trade-off: sign-in, and so all of M1, waits for a procurement decision; the contract would change. (c) **Passwords**, as `BACKLOG.md` BE-002 says. Contradicts ADR-0018 (rejected there) | **(a)**, recorded in `DECISIONS.md` with BE-002's "password" wording marked superseded for I-3 | BE-002a (W1) | BE-002a, P-03a and P-04 cannot start; M1 stalls in W1 |
| **I3-D3** (D3) | Roles while G-A01 is open | Editor creates and submits; only a named reviewer who holds the approver or owner role approves (`openapi.yaml:2108-2111`). Workspace pause and resume by the owner role (see I3-D15). Full matrix stays with BE-005; this interim check is replaced when it lands | Accept | BE-016-I3 (W2) | BE-016-I3 cannot define refusals |
| **I3-D4** (D4) | Policy stub in M1 | No `policy_decisions` row in I-3; nothing can publish. A real row is due before G2.6. The pause control and its checks arrive in M2 (POL-001a.1/.2) | Accept, tracked as POL-001 | BE-016-I3 | BE-016-I3 waits for the policy engine |
| **I3-D5** (D5) | What "Done" means before staging exists | "Done (local)": CI plus local Docker. DoD D7 (staging) is met later, when OPS-002a lands. **Ruled 2026-12-17:** the interim status is "Locally complete (staging pending)", which is **not** Done; D7 is complete only when the staging checks and demonstrations actually pass, not when OPS-002a arrives | Accept | BE-004 (W0) | Every story waits for AWS |
| **I3-D6** (new) | Approve the direction of the M2 and M3 contract and schema slices | C-I3a (generation op and pause semantics), M-I3a (ledger and prompt tables), C-I3b (extraction). Each is still its own PR with its own D-4 review and owner merge. C-I3p is **not** under I3-D6: I3-D12a and I3-D18 are the owner decisions for it, and its own PR review and merge | Approve the direction now; rule on each PR | C-I3a (W1) | M2 and M3 cannot start |
| **I3-D7** (new) | Model provider in dev and CI | CI uses only the deterministic mock provider (no key in CI; the repo is public). Real model calls happen only in a dev environment the owner controls, with a key the owner holds. Agents never handle the key (`CLAUDE.md` rule 3) | Accept | AI-001a (W2) | AI-001a has no defined test path |
| **I3-D8** (new) | B-10 and the eval gate | §8: (a) interim SYNTHETIC golden set, A4 completed later; (b) hold AI stories until B-10 and a private repo | (a), with A4 explicitly marked interim on each AI story | AI-011s (W3) | M2 cannot reach Done |
| **I3-D9** (new) | Network failures on the web client | Map `fetch` network errors to a typed offline error that `ResourceState` shows as Offline (a B4 follow-up for bp-frontend-platform), or let screens handle `TypeError` themselves | Map to a typed offline error, specified in S-I3n and built in P-NET | S-I3n (W0) | The Offline state has no trigger; R4 fails |
| **I3-D10** (new) | How big the generated plan is in I-3 | S04.1 asks for ≥ 30 items. I-3 could generate the full 30-item plan, or a small plan (for example 3 items) with the 30-item gate in E3 | Small plan in I-3; S04.1 stays a G2 gate | AI-006a (W3) | AI-006a sizing is unclear |
| **I3-D11** (D9) | Backlog bookkeeping | The delivery lead adds the NEW IDs, the §4.5 traceability and milestones M1–M3 to `BACKLOG.md` and `STATUS.md` in a docs PR; one lead session dispatches I-3 | Accept | Any dispatch (DR3) | Stories have no IDs (DoR fails) |
| **I3-D12a** (new; was part of I3-D12) | M1 brand profile fields (G-FE-06, first half) | (a) The seven fields the contract already names in `BrandProfileVersion.content`'s description (`openapi.yaml:3674`: name, story, audience, products, tone, languages, prohibited topics), each typed and length-bounded. (b) A smaller set (for example name, audience, tone). (c) A larger set now, including what extraction will fill. Trade-off: (b) is faster but M3 then adds more; (c) fixes fields before extraction has shown what it can fill | **(a)**; the architect proposes exact types in C-I3p and the owner rules on that PR | C-I3p (W0) | BE-011a and P-11a cannot start; M1 stalls |
| **I3-D12b** (new; was part of I3-D12) | Extraction trigger and the G-FE-21 milestone (G-FE-06, second half) | How extraction starts (a new job kind triggered by a knowledge source finishing, or an explicit operation), which further optional fields it fills, and whether the first-run milestone is M3 | AI seat proposes; architect puts it in C-I3b; milestone at M3 | C-I3b (W3) | M3 cannot start |
| **I3-D13** (new) | Ownership gaps (§7.3) | (a) Split AI-003a and POL-001a by module owner as §7.3 shows, and put BE-013a in `modules/brands`. (b) Move `metering` and `policy` to the AI seat (an owner change to `CLAUDE.md` and `.github/ownership.yaml`). (c) Keep revision 1's assignment and accept a `Handoff:` on every such PR | **(a)** | AI-003a.1 (W3), BE-013a (W3) | M2's quota and pause stories have no single writer |
| **I3-D14** (new) | How tests come first without a red `main` | §6.1: (a) frozen QA part, joint merge; (b) quarantine on `main`; (c) red `main` (contradicts the playbook) | **(a)**, with (b) only for the later E2E steps | BE-004 (W0) | Either the playbook's red-main stop or D-019's tests-first cannot both hold, and every lane is at risk |
| **I3-D15** (new) | What a pause is, now that I-3 has generation and no publishing | Today the contract's `createPause` is "Pause publishing" with scopes tenant, workspace, channel, campaign, and roles per scope (`openapi.yaml:1526-1535`). **(a) One automation pause** (recommended): a pause stops every **automated** action at its scope: in I-3 that is AI generation (no new provider call; `409 paused`), and when publishing exists, publishing too, as the contract already says. So there is one switch, not a generation pause and a later publishing pause. **Scopes in I-3:** workspace and campaign; tenant and channel get `409 capability_unavailable` until E3. **Who:** as the contract already says: workspace scope by admin or owner, campaign scope by the campaign owner or an approver; lifting needs a reason and the same roles. **Human actions continue:** editing, submitting and approving are not paused, because they are not automated. **(b) Two kinds of pause:** add an `applies_to` field (`generation`, `publishing`); more control, but a larger contract change and two switches to explain. **(c) As (a), but also block submit and approve:** needs a new refusal on `createApprovalRequest` and `approveRequest`, and stops people reviewing during an incident. All options change contract text in C-I3a | **(a)** | C-I3a (W1) | "Pause enforced" has no defined behaviour; C-I3a, POL-001a.1 and M2 acceptance cannot proceed |
| **I3-D16** (new) | AI-001a's scope in I-3 | `BACKLOG.md` AI-001a: "Haiku and Sonnet adapters, fallback, timeouts, cost ledger". (a) **All of it**, likely more than one M story. (b) **Reduced AI-001a:** provider interface, mock provider, one real provider adapter with the model configurable, timeouts and the ledger, and **no automatic provider fallback in I-3**; fallback becomes **AI-001c** (S, bp-ai-engineer, outside I-3). (c) Mock provider only; real adapter later. Trade-off: (b) keeps the M size and shows real calls in the owner's dev environment at M2, but a provider outage fails a generation (typed failure) instead of falling back; (c) means M2's demo never calls a real model | **(b)**. AI-001c is the authoritative record of the deferred fallback; AI-001a's row says "reduced for I-3; fallback moved to AI-001c" (I3-D11) | AI-001a (W2) | AI-001a's size and tests are unclear |
| **I3-D17** (new) | Approval scope in I-3 (§4.5) | (a) Submit and approve only, plus version binding (BE-016-I3 as written). (b) Also reject and request changes (`openapi.yaml:2185, 2211`), +S, so a reviewer can say no. Both defer stale-approval reset and the policy snapshot. Self-approval is governed separately by I3-D18: option (a) includes the fixed refusal in I-3; option (b) requires explicit owner risk acceptance and does not claim S05.6. Trade-off: (a) is the adopted definition's minimum; (b) is a more honest demo of review | **(b)** if the owner wants the M1 demo to show a "no"; otherwise (a). This lead has no strong preference | BE-016-I3 (W2) | BE-016-I3's acceptance criteria are not fixed |
| **I3-D18** (new) | Self-approval in I-3 | With roles stubbed (I3-D3), the person who wrote or submitted a post may also hold the approver or owner role and be named as its reviewer. (a) **Refuse it** (recommended): approver ≠ submitter and ≠ author of the approved version, `403 forbidden`, as a fixed I-3 rule; the policy-driven form (FR-042, S05.6) comes with POL-001. Consequence: a workspace with only one member cannot complete an approval; the SYNTHETIC seed has two per tenant. (b) **Allow it, as an owner risk acceptance:** recorded in `DECISIONS.md`; consequence: in I-3 the approval step does **not** guarantee a second person looked at the post, and the M1 and M2 demos must say so | **(a)** | C-I3p (W0) | BE-016-I3's acceptance is not fixed, and the plan cannot say whether approval means a second person |
| — (D6, D7, D8 of the earlier draft) | Frontend libraries; B4 scope; QA bundling | D7 is done (B4 merged as spec §2.8). D6 (TanStack Query, React Router, MSW 2, Testing Library, Playwright as dev deps) and D8 (QA bundles, now §6) are folded into P-02 and §6 | Confirm D6 with P-02's PR | P-02 | — |

The decisions needed **before W0** are I3-D1, I3-D5, I3-D9, I3-D11, I3-D12a, I3-D14 and I3-D18. The rest are needed by the wave the
*Needed by* column names.

## 10. Definition of Ready and Definition of Done for I-3 stories

These add measurable checks to `DEFINITION-OF-DONE.md` (R1–R10, 2.1–2.6) and the operating model §6. They do not
replace them.

### 10.1 Ready (all must be true before dispatch)

| # | Check | Measured by |
|---|---|---|
| DR1 | The owner has approved this plan (I3-D1) and every decision the story's *Depends on* lists | The decision is in `DECISIONS.md` on `main` |
| DR2 | Branch protection on `main` is active with the six Q13 checks | `gh api repos/trrkiran007/AutoPilot/branches/main/protection` returns 200 and lists the six, or the owner pastes the settings page showing them (the integration may get 403) |
| DR3 | The story has a backlog ID, seat, size S or M, acceptance IDs, and for a child story its §4.5 row | Row exists in `BACKLOG.md` on `main` |
| DR4 | Its contract, schema and story dependencies are merged | `git merge-base --is-ancestor <dependency's merge commit> origin/main` |
| DR5 | Its QA part is frozen and reviewed (§6.1) | The QA freeze SHA is recorded in the dispatch, `bp-reviewer`'s review names it, and the story branch's base is that SHA |
| DR6 | One writer, a write set inside the seat's `CLAUDE.md` §3 paths, no other live session on the branch | `git worktree list`, open PRs and live sessions checked and recorded in the dispatch |
| DR7 | Fewer than 5 PRs await human review, and at most 3 writers are active (4 only under §5.2's conditions) | `gh pr list` count and the active dispatch list, recorded at dispatch |
| DR8 | For UI: UX-I3 covers the screen in all five states at desktop and 375 px | Files exist under `design/` |
| DR9 | `main` is green on the six required checks | The latest `main` run, at dispatch |

### 10.2 Done (story)

**Under the I3-D5 ruling,** a story that meets DD1–DD8 below is **"Locally complete (staging pending)"**, not Done.
It becomes Done under `DEFINITION-OF-DONE.md` §2 only when D7 (deployed to staging through the pipeline and
demonstrated against the gate checklist) has actually passed, after OPS-002a provides staging.

| # | Check | Measured by |
|---|---|---|
| DD1 | All QA tests for the story pass, unedited by the implementer | CI at the merged head; `git diff <QA freeze SHA> <head> -- <QA paths>` empty or only `bp-qa` commits listed by SHA |
| DD2 | The six Q13 required checks pass at the head SHA. `fresh checkout` passes too; when the PR changes `packages/contracts/`, `.nvmrc`, `pnpm-lock.yaml` or `scripts/fresh-checkout.sh` (`.github/workflows/ci.yml`, job `fresh-checkout`), its log shows the full run, not the out-of-scope skip | `gh pr checks`; the `fresh checkout` log's scope step |
| DD3 | `bp-reviewer` approved; `bp-security` approved for risk H; D-4 structural review for contract PRs | Review comments name the head SHA |
| DD4 | Removed or weakened assertions: none, or each one listed with `bp-qa`'s agreement and owner approval | PR body |
| DD5 | For UI: screenshots at desktop and 375 px; axe clean | PR body and CI |
| DD6 | For AI: DoD A1–A6, with A4 marked interim if I3-D8 (a) | Ledger and eval output in the PR |
| DD7 | Merged by the human tech lead with a merge commit; `main` green after the merge | `git log --merges`; the post-merge `main` run |
| DD8 | `STATUS.md` updated from evidence | Delivery-lead docs PR |

### 10.3 Done (milestone)

- **M1:** Q-I3-E2E (M1 part) passes in CI against the real API and database; the brand profile refuses a field
  outside the M1 schema; if I3-D18 (a), a submitter cannot approve their own post; with the network off, screens show
  Offline; the owner clicks through it once and accepts it.
- **M2:** the journey's draft step goes through the gateway (mock provider in CI, a real provider in the owner's dev
  environment); ledger, usage and audit rows exist; a user with the I3-D15 role sets a workspace pause from the UI,
  generation is then refused with no provider call while approval still works, and lifting it with a reason restores
generation; an exhausted
  quota refuses with no provider call.
- **M3 (I-3 done):** the adopted definition in §1 is met, including S02.1, S02.4, S02.5 and S02.6; an M1 profile
  version still validates; the owner accepts.

## 11. Changes from the 2026-12-15 draft

| Draft | Now | Why |
|---|---|---|
| J1 (no AI, no brand) as the plan | J1 is Option B's M1 only; the plan is the adopted I-3 | `SPRINT-RESET-2026-12-15.md` §4, adopted with #17 |
| "No contract change needed" | Three contract PRs (C-I3p, C-I3a, C-I3b) and one migration (M-I3a) | True for J1 only; the typed profile, AI and extraction steps need them |
| B4 planned on paper | B4 merged (#28, `4da624b`); its follow-ups are I3-D9 and ARC-003 | Done |
| `vite.config.ts` had no owner | Owned by bp-frontend-platform (web shell) | `CLAUDE.md` §3 since #23 |
| Decisions D1–D9 | I3-D1 to I3-D18 | `DECISIONS.md` already uses D-1 to D-13 |
| G-FE-06, G-FE-21, B-10, BE-013 mentioned in passing or not at all | Each placed in §5.1 and §8 | Owner request |
| "One lead session" | Lead per story, pre-flight checks recorded (§2) | Operating model §3.1 |
| Repo private | Repo public; no real brand material or keys in it | `STATUS.md`, 2026-12-16 |
| Playbook: "bp-qa tests merged (failing)" | Tests frozen and reviewed, joint green merge (`SPRINT-PLAYBOOK.md` §2.1, amended here) | Revision 2 review, finding 1 |

## 12. Risks

1. **Review load.** 43 merged PRs, 24 of them risk H. The §5.2 throttle will pause dispatch at times; plan for it.
2. **Gaps not closing in time.** I3-D12a is on M1's critical path (C-I3p is the first architect story). I3-D12b and
   B-10 have no owner date in this plan. If they slip, M3 slips; M1 and M2 do not.
3. **Public repository.** Any accidental real data, key or client material is published at once. The secret scan
   runs on every PR, and all fixtures stay SYNTHETIC.
4. **The frontend lane sets W1 and W2** (14 and 18 ideal days). If it runs late, OPS-e2e and then C-I3b move to a
   fourth writer (§5.2), or M1 and M3 slip.
5. **Expectation.** M1 has no AI. The M1 demo must say so.
6. **One-member workspaces.** If I3-D18 (a), a workspace needs two members to complete an approval. That matches the
   product's intent but must be said at the demos.
7. **Interim role check (I3-D3).** BE-016-I3 and POL-001a.1 check roles without BE-005. When BE-005 lands, both checks
   are replaced; that is a known, small rework.
8. **Second lead session.** Only one session dispatches I-3 (I3-D11).

## 13. Responses to the independent reviews

### 13.1 Revision 2: response to the review of revision 1 (`b094fd1`)

| # | Finding | Fix in this revision |
|---|---|---|
| 1 | **Critical.** Test-first versus a green `main`: QA bundles merging red conflict with Q13 and the playbook's red-main stop | §6.1 "frozen QA part, joint merge", with alternatives as I3-D14; DR5, DR9, DD1 and §5.3 rewritten; QA parts no longer merge on their own |
| 2 | **Critical.** M1 promised a typed profile while `content` stays open until M3 | New contract story **C-I3p** in W0, closing `content` with the M1 fields (I3-D12a); §7.1 limits M3 to additive optional fields; BE-011a and P-11a depend on it |
| 3 | **Critical.** No pause control, only a pause check | The contract already has `createPause`, `listPauses` and `resumePause` (`openapi.yaml:1497-1585`). New **POL-001a.1** (backend implements them), **C-PAUSE** (`features/pause` UI), and **I3-D15** (what a pause stops in I-3, and who sets it). M2's done criteria include setting and lifting a pause from the UI |
| 4 | **High.** AI-003a and POL-001a assigned to the AI seat although `metering` and `policy` are bp-backend's | Split into AI-003a.1/.2 and POL-001a.1/.2 by module owner, with the interface between them (§7.3); I3-D13 is now a predecessor of M2 |
| 5 | **High.** BE-016a cut silently mixed BE-016a, BE-016b and the BE-005 waiver | Renamed **BE-016-I3**; §4.5 states exactly what it takes from BE-016a and BE-016b, which acceptance IDs it claims, and what stays deferred; reject and request changes are I3-D17 |
| 6 | **High.** QA-002a depended on BE-004 yet had to land before it | Dependency removed: QA-002a is written from the contract and migrations, and its first part lands with BE-004 (§4.0, §6.2) |
| 7 | **High.** C-I3b had no slot | Scheduled in W3's frontend lane (which has slack), after I3-D12b, before AI-004a in W4; a fourth-writer fallback in §5.2 |
| — | DD2 required "all 7 checks, none skipped", but `fresh checkout` is conditional and not required | DD2 now names the six Q13 checks, plus `fresh checkout`'s full run only when its scope paths change |
| — | AI-001a's Haiku and Sonnet adapters and fallback: in or out? | I3-D16, with (b) recommended: one real adapter with both models, fallback deferred to a NEW AI-001c |
| — | Estimates not recalculated | §4.4: 142 ideal days, 41 merged PRs (24 H), 13–22 review days, about 66 ideal days through the waves, about 7–9 weeks (revision 2 figures; revision 3 in §13.2) |

### 13.2 Revision 3: response to the review of revision 2 (`738c1ac`)

| # | Finding | Fix in this revision |
|---|---|---|
| 1 | I3-D14 conflicts with `SPRINT-PLAYBOOK.md`'s `TestsFirst --> Building: bp-qa tests merged (failing)` | The playbook is amended in this PR: the transition now reads "tests frozen and reviewed (QA freeze SHA), not merged", step 1 of §1 says the same, and a new §2.1 states the frozen-QA, joint-green-merge procedure. §6.1 says so, and that the playbook change comes out if the owner rules I3-D14 otherwise |
| 2 | I3-D6 covered C-I3p but was needed only by W1 | I3-D6 narrowed to C-I3a, M-I3a and C-I3b. C-I3p's owner decisions are I3-D12a and I3-D18, both before W0 |
| 3 | I3-D9 had no implementation story | **S-I3n** (bp-architect, S, W0): spec §2.8 amendment for the typed offline error. **P-NET** (bp-frontend-platform, S, W1): implements it in `apps/web/src/app/api/`, tests in Q-I3-4. C-02a now depends on P-NET; I3-D9 is needed before W0 |
| 4 | Pause semantics conflict with "Pause publishing"; §7 said no contract change | I3-D15 rewritten: one automation pause (generation now, publishing later), scopes, roles, approval unaffected, and how it differs from the two-pause alternative. C-I3a now carries the pause semantics; §7's pause row names the change |
| 5 | Self-approval possible | **I3-D18**: (a) refuse, approver ≠ submitter and ≠ author, `403 forbidden`, in C-I3p, BE-016-I3 and Q-I3-3, claiming S05.6 for the fixed rule; or (b) an explicit owner risk acceptance, with the consequence stated |
| 6 | Fallback deferral recorded against AI-001a | **AI-001c** is now the only record of the deferred fallback (§4.5); AI-001a's row states its reduced scope and "no automatic provider fallback in I-3"; size stays M |
| — | Estimates | 44 stories, 146 ideal days, 43 merged PRs (24 H), 14–23 review days, about 68 ideal days through the waves, about 7–9 weeks |

### 13.3 Revision 3.1: response to the review of revision 3 (`3476c14`)

| # | Finding | Fix |
|---|---|---|
| 1 | I3-D17 said both options defer self-approval refusal, contradicting I3-D18 and §4.5 | I3-D17's sentence replaced with the reviewer's wording: both options defer stale-approval reset and the policy snapshot; self-approval is governed only by I3-D18, where (a) includes the fixed refusal and (b) needs an explicit owner risk acceptance and does not claim S05.6 |
