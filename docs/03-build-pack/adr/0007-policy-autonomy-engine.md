# ADR-0007: Policy and autonomy engine

- **Status:** Proposed. Requirements are Decided (blueprint §4: default Assisted, four pause levels, immutable audit).
  Mechanics, thresholds and the unlock path are Proposed.
- **Date:** 2026-12-13
- **Owner:** Backend/AI engineer #1 (policy), with Product for the content-class list (open question Q-003 in `DECISIONS.md`).

## Context

Every action (generate, submit, approve, schedule, publish) must be checked before it happens, and each decision recorded
(blueprint §4). The orchestrator owns workflow state. The policy engine owns permission to act. Agents never decide their
own permission. The product's autonomy story is "earned, not assumed". The report puts Controlled Autopilot in v1.1, with
v1 at approval-by-default.

The policy-engine doc has a version of this that the report does not fully match. It includes an unlock workflow
(POL-005) and lets `controlled` mode exist for publishing after unlock. This ADR resolves that (see Decision).

## Decision drivers

1. Nothing publishes without a decision record and, for Assisted, an approval (report §5 G2 and G3).
2. A pause applies to already-scheduled posts, not only to new ones.
3. Permission is deterministic and explainable. A model can inform a rule but cannot grant permission.
4. Mode changes are auditable events, not UI booleans.
5. SME-friendly: over-blocking makes the product unusable (policy-engine §12).

## Options considered

### A. Rules as code only
- **Cons:** every change is a deploy, and history is hard to audit. Rejected.

### B. Declarative, versioned rules and modes as data, evaluated by deterministic code (chosen)
- **Pros:** changes are new rows with a supersedes link; decisions can be replayed against the policy version in force;
  the UI explains each deferral.
- **Cons:** a rule language and evaluator to build and test.

### C. LLM-assisted permission decisions
- **Cons:** a model would decide whether to publish. Rejected. An LLM may score brand fit, but the score feeds a rule.

## Decision

Option **B**.

**Modes are data.** `policy_modes` rows are versioned. A workspace points at a mode version, with overrides per channel,
content type and action.

| Mode | Behaviour | Where it applies in v1 |
|---|---|---|
| `copilot` | AI drafts. A person performs the publish. | Default for new workspaces and any unverified connected account |
| `assisted` | AI schedules inside policy. Approval required for every publish. | Default after onboarding |
| `controlled` | AI may publish without approval for allowlisted classes that pass the unlock evidence | **Not enabled in v1.** The enum value and evaluation branch exist, and a feature flag keeps them off. The unlock UI and workflow (POL-005) are built in v1.1. |

Replies are never allowed under `controlled` in v1. There is no inbox in v1 (ADR-0005).

**Evaluation order** is deny-first. Every rule is evaluated and logged even after a deny, so the record is complete.

1. Tenant and status: active, not suspended, not paused (tenant, workspace, channel, campaign).
2. Identity and role: actor's role allows the action; agency-client boundary (v1.1).
3. Connection and capability: account connected, token valid, snapshot `available` (ADR-0005).
4. Plan and quota: entitlements for accounts, AI units, features.
5. Budget: campaign spend cap and AI budget.
6. Frequency and timing: max posts per channel per day, minimum gap, quiet hours in workspace timezone (default Asia/Kolkata).
   Publish defers to the next allowed window. Replies deny.
7. Content safety and legal: brand rules, claims allowlist, PII patterns, platform policy. Failing gives `deny: quality`
   with reasons and sends the draft to a human edit.
8. Escalation triggers: complaint, refund, legal, sensitive, crisis, low confidence (below 0.8). Routes to a human queue.
9. Mode and approval: `approval_required` creates an `approval_request`; `allow` proceeds.
10. Pause re-check: flags are re-read immediately before the side effect.

**Output.** `allow | require_approval | deny | defer | escalate`, plus reasons and the policy-set and mode versions.
A decision has a `valid_until` of five minutes for publish. A job that runs after that re-evaluates.

**Checkpoints.** (a) generation (quota); (b) submit (is approval required); (c) approve (binds the decision to the
content-version hash, so any edit needs a new approval); (d) **dispatch**, immediately before the external call. Dispatch
re-reads pause, approval validity, capability and quota fresh from the database, not from cache.

**Pause.** Four levels: tenant, workspace, channel (account) and campaign. Pause sets queued items to `paused`; it does not
delete them. Resume requires an explicit unpause. Pause takes effect within 5 seconds for queued jobs (`CLAUDE.md` §4.8, NFR-PAUSE-01, acceptance A-11; POL-004 test).
A pause is itself a policy decision and an audit event. Platform-initiated tenant pause is for abuse or security only and
notifies the tenant owner.

**Immutability.** `policy_decisions` is append-only, with the input snapshot (encrypted) and a previous-hash link. The
application role cannot update or delete policy tables. A nightly hash-chain check verifies this. A publish cannot exist
without an `allow` or `approval_required` decision followed by an approval event.

**Content classes.** Only classes A (evergreen educational) and B (template greetings) are candidates for `controlled`
after unlock. Testimonials, offers, prices, claims, names, refunds and complaints never run without approval.

**Unlock thresholds.** Forty approved items over at least 30 days in Assisted, human override below 5% over the window,
zero post-publish incidents, and a workspace owner's signature. These numbers are hypotheses until the ZenStudios pilot
measures them. Any incident, or an override spike above 15% in a week, reverts the class to Assisted automatically.

## Consequences

- The engine is on the critical path for every publish. It needs a p99 latency budget and failure behaviour: on evaluation error, fail closed (S11).
- Modes and rules must be seeded in migrations and covered by table-driven tests, one row per rule type per mode (policy-engine §10).
- Customer-facing copy for each autonomy mode is set by UX (report B-06), not by the engine.
- Shadow mode ("what I would have done") is a UX proposal. It reuses evaluation without dispatch, and is out of v1 scope unless UX asks for it in the pilot.

## Revisit triggers

- Pilot data measures the unlock thresholds. Change them only with a new `policy_modes` version.
- Controlled Autopilot is scheduled for v1.1. Build POL-005 then.
- Meta edit and delete support under pause is confirmed (POL-006). The pause copy depends on it.
- Override-rate alarm fires for two weeks running (policy-engine §8). That is a suggestion, never an automatic mode change.
- A rule causes a measured over-block that makes the pilot unusable.

## Links

- [Policy engine design §1 to §12](../../01-discovery/ai/policy-engine.md)
- [Architecture §10 (policy engine summary)](../../01-discovery/product/architecture.md)
- [Discovery report §5, §7 (autonomy ladder), §4 (Governed v1 policy)](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-08](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [Critical risk tests §6 (policy bypass, emergency pause)](../../01-discovery/qa/critical-risk-tests.md)
- [ADR candidates ADR-008](../../01-discovery/product/adr-candidates.md)
