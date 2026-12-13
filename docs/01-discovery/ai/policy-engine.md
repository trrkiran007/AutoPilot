# BrandPilot AI: autonomy and policy engine design

Owner seat: Backend/AI Engineer #1. Blueprint sections: §2, §4, §14, §17.
Status legend: **Decided**, **Proposed**, **Gap**. Companion: `agent-workforce.md` (roles and the policy call points).

## 1. Principles (Decided, from blueprint §2 and §4)

- Humans are in control by default. Autonomy is earned per workspace, channel, content type and action.
- The orchestrator owns workflow state. The policy engine owns permission to act. Agents never decide their own permission.
- Every action (generate, edit, approve, publish, reply, spend) is checked before it happens, and every decision is recorded.
- Emergency pause exists at tenant, workspace, channel and campaign level.

## 2. The three modes as data (Proposed)

Modes are rows in `policy_modes` (versioned), not code branches. A workspace points at a mode version, and overrides are per channel, content type and action.

| Mode | Behaviour | Default for |
|---|---|---|
| `copilot` | AI researches and drafts. A person performs the final action (publish, send). No automatic publish or reply. | New workspaces, sensitive brands, any unverified connected account |
| `assisted` | AI prepares and schedules inside policy. Approval required for every publish and reply in v1. | Default after onboarding (blueprint §4) |
| `controlled` | AI may publish or reply without approval, only for allowlisted content classes that pass the unlock evidence threshold (§7). | Nobody at launch. Available only after unlock. |

**Decided (blueprint §4):** default after onboarding is Assisted. **Proposed:** in v1, `controlled` cannot be enabled for replies at all, and for publishing only for the content classes in §7.

Example mode definition (data):
```json
{"mode_id":"assisted","version":"1.0.0","defaults":{"publish":"approval_required","reply":"approval_required","generate":"allow","regenerate_image":"approval_required"},
 "overrides_allowed":["channel","content_type","action"],"quiet_hours":{"tz":"Asia/Kolkata","start":"22:00","end":"08:00"},
 "frequency":{"max_posts_per_channel_per_day":2,"min_gap_minutes":120}}
```

## 3. Policy evaluation order (Proposed)

Every action calls `POST /internal/policy/evaluate` with `{tenant_id, workspace_id, channel, account_id, content_type, action, actor, amount_inr?, content_version_id?}`. Evaluation is deny-first, and the first deny wins, but every rule is still evaluated and logged so the decision record is complete.

| Order | Stage | Rules | Result on fail |
|---|---|---|---|
| 1 | Tenant and status | Tenant active, subscription not suspended, not paused (tenant/workspace/channel/campaign) | `deny: paused` or `deny: suspended` |
| 2 | Identity and role | Actor has role for action (RBAC, agency-client boundary) | `deny: role` |
| 3 | Connection and capability | Account connected, token valid, `capability_snapshots` allows action (e.g. `publish_image`, `reply_comment`) | `deny: capability` or `manual_fallback` |
| 4 | Plan and quota | Plan entitlements: connected accounts, AI usage quota, feature flags | `deny: quota` (upgrade prompt) |
| 5 | Budget | Campaign budget, per-run and per-tenant AI budget | `deny: budget` |
| 6 | Frequency and timing | Max posts per channel per day, min gap, quiet hours in workspace timezone | `defer` to next allowed window (publish) or `deny` (reply) |
| 7 | Content safety and legal | Brand rules, prohibited claims, ASCI-style superlative and testimonial checks, PII, platform policy (blocking Quality checks; see `quality-and-evals.md`) | `deny: quality` with reasons; route to human edit |
| 8 | Escalation triggers | Complaint, refund, legal, sensitive topic, crisis keywords, low confidence (§6) | `escalate` to human queue |
| 9 | Mode and approval | Mode and overrides decide: `approval_required` creates `approval_request`; `allow` proceeds | `approval_required` or `allow` |
| 10 | Emergency pause re-check | Re-read pause flags immediately before side effect (race guard) | `deny: paused` |

Output:
```json
{"decision_id":"uuid","result":"allow|deny|defer|escalate|approval_required","reasons":[{"rule_id":"string","stage":1,"outcome":"pass|fail|skip","detail":"string"}],
 "policy_set_version":"string","mode":"assisted@1.0.0","evaluated_at":"ts","valid_until":"ts"}
```
`valid_until` is short (Proposed 5 min for publish). A publish job must re-evaluate if it runs after `valid_until`.

## 4. Rule types (Proposed)

| Type | Example rule | Parameters |
|---|---|---|
| `approval` | Publish to `instagram` always needs approval in `assisted` | `action`, `channel`, `content_type`, `approver_roles[]`, `min_approvers` |
| `quiet_hours` | No publish 22:00–08:00 IST | `tz`, `start`, `end`, `behaviour: defer` |
| `frequency` | Max 2 posts per channel per day | `window`, `max`, `min_gap_minutes` |
| `budget` | Campaign spend cap | `campaign_id`, `cap_inr`, `period` |
| `quota` | AI generations per month by plan | `metric`, `limit`, `overage: deny|meter` |
| `brand` | Only approved colour palette and forbidden words | `brand_rules_version` |
| `safety` | Block violence, hate, self-harm, minors in imagery | `classifier_version` |
| `legal_claim` | Block unsubstantiated superlatives, price claims without source, medical/financial claims | `claim_patterns_version`, `needs_proof` |
| `pii` | Block phone numbers, emails, Aadhaar/PAN-like patterns in public copy | `detectors_version` |
| `platform_policy` | Capability and content rules per platform (e.g. link restrictions, branded content flags) | `platform`, `rule_version` |
| `escalation` | Route complaints, refunds, legal, sensitive, crisis to human | `keyword_set_version`, `classifier_threshold` |

Every rule has `rule_id`, `version`, `scope` (tenant, workspace, channel, campaign) and `effective_from`. Policy rules are versioned and changes create a new `policy_rules` row. Changing a rule never edits history.

## 5. Escalation triggers (Decided in part, from blueprint §4; Proposed detail)

Escalate to a human, regardless of mode, when any of the following holds:
- Message class is complaint, refund, legal, sensitive, or crisis (keyword set plus classifier).
- Engagement classifier confidence below 0.8 (Proposed).
- Quality verdict is `escalate` (for example, factual claim with no citation).
- A publish is blocked by capability (manual fallback path).
- Three failed publish attempts on one job (dead letter).
- AI budget at 100% for the workspace.
- Override-rate alarm (§8).

Escalation creates an `escalation_events` row and a Command Centre item. Escalations are never auto-resolved by the model.

## 6. Emergency pause (Decided: four levels; Proposed: mechanics)

| Level | Effect | Who can trigger | Mechanism |
|---|---|---|---|
| Tenant | Stops all publish, reply and AI generation for the tenant | Tenant owner, platform on-call | `pause_flags` row, checked at stage 1 and stage 10 |
| Workspace | Same, for one workspace (agency client) | Workspace admin, tenant owner | Same |
| Channel | Stops publish and reply for one connected account | Workspace admin, on-call | Same, scope `account_id` |
| Campaign | Stops scheduled and queued items for one campaign | Campaign owner, approver | Same, scope `campaign_id` |

Rules:
- Pause takes effect in under 60 seconds for queued jobs (Proposed SLO): publish workers check the flag at dequeue and immediately before the platform call.
- Pause does not delete scheduled items. It sets them to `paused` and they resume only on explicit unpause.
- A pause is itself an audit event and a policy decision.
- Platform on-call pause at tenant level is allowed only for abuse or security events and must notify the tenant owner (Proposed).

**Gap (Owner: DevOps + Product):** Whether published posts can be deleted or edited by the platform when paused. Meta's API capabilities for edits and deletes should be confirmed in the capability matrix before the pause copy is written.

## 7. Content classes and unlock path for Controlled Autopilot (Proposed)

### 7.1 Classes and recommended order

| Class | Examples | Risk | Controlled Autopilot in v1? |
|---|---|---|---|
| A. Evergreen educational tips | "3 ways to plan a 2BHK living room", no price, no claim | Low | **First candidate** (after unlock) |
| B. Festival and calendar greetings from approved template | Diwali, Ugadi, Bathukamma greetings with brand logo | Low | **Second candidate**, template-locked |
| C. Re-post of owner-approved content | Re-share of an approved post on schedule | Low | Second candidate |
| D. Behind-the-scenes or process content with approved photos | Site progress photos the customer has approved | Medium (people, locations) | Later (v1.x) |
| E. Portfolio showcase | Finished-project photos | Medium-high (claims about outcomes, client privacy) | No. Requires customer-supplied proof per item |
| F. Testimonials | Customer quotes | High (fabrication, ASCI) | **Never auto. Only human-published, verified quotes.** |
| G. Offers, discounts, prices, financial or "guaranteed" claims | "20% off", "best in Hyderabad" | High | **Never auto** |
| H. Replies to comments (thanks, opening hours, location, FAQ-listed answers) | "Thank you!", "We are at Madhapur" | Medium (public, reputational) | Later (v1.x), allowlist only |
| I. Replies that discuss money, refunds, complaints, legal, health, children, safety | any | High | **Never auto. Always escalate.** |
| J. Direct messages | any | High | Not in v1 |

Blueprint §17: "Default to drafts; narrow allowlists." Blueprint §21 leaves the precise autonomy policy open. **Proposed:** classes A and B are the only Controlled Autopilot candidates for publishing in v1.

### 7.2 Evidence threshold to unlock a class (Proposed)

All conditions must hold for the same brand, same channel and same class, over a rolling window:

| Evidence | Threshold |
|---|---|
| Minimum approved items in class | 40 approved and published items |
| Time window | At least 30 calendar days in Assisted mode |
| Human override rate (edited or rejected before approval) | Below 10% over last 20 items, and below 5% over the window |
| Post-publish incidents (corrections, takedowns, platform flags) | Zero in window for the class |
| Quality gate false-pass rate | Measured by seeded-error test set: 0 known-bad items pass in CI (see `quality-and-evals.md`) |
| Unlock approval | Workspace owner signs the unlock; platform admin cannot unlock for them |
| Revocation | Any incident or override spike above 15% in a week reverts the class to Assisted automatically |

**Gap (Owner: Product + QA):** These numbers are reasoned, not measured. The ZenStudios pilot (blueprint §13) is the first place to measure. Treat thresholds as hypotheses until the pilot produces data.

## 8. Override rate as a control (Proposed)

- Override rate = (items edited or rejected before approval + items rejected after approval) / items generated, per brand, per class, per week.
- Shown on the Command Centre. Used by the policy engine to suggest (never auto-apply) a mode change.
- Alarm when a class exceeds 25% for two consecutive weeks: the class is moved back to `copilot` for that channel and an escalation is created.

## 9. Recording decisions immutably (Decided: immutable; Proposed: mechanics)

- `policy_decisions` is append-only. Each row has: `decision_id`, `tenant_id`, `workspace_id`, `action`, `subject_ref` (content_version_id, job_id or reply id), `input_snapshot_hash`, `policy_set_version`, `mode_version`, the full `reasons[]`, `result`, `actor`, `created_at`, `prev_hash`.
- The input snapshot is stored (encrypted) so a decision can be replayed against the policy set that was in force.
- `policy_rules`, `policy_modes` and `pause_flags` are versioned; an UPDATE is a new row with `supersedes_id`. Rows are never deleted.
- `audit_events` (see `agent-workforce.md` §6) carries `policy_decision_ids` for every side effect. A publish cannot exist without a `policy_decision` with `result=allow` or `approval_required` followed by an approval event.
- The app DB role cannot UPDATE or DELETE these tables. Verification is a nightly hash-chain check (Proposed).

## 10. Testing the policy engine (Proposed)

- Table-driven tests: one row per rule type per mode, including order-of-evaluation cases.
- Property test: no path to `publish` without a decision record.
- Cross-tenant test: a decision for tenant A cannot be read or evaluated with tenant B's rules.
- Replay test: a stored snapshot re-evaluated under the same policy version returns the same result.

## 11. Ticket-ready list

| ID | Ticket | Status |
|---|---|---|
| POL-001 | Implement `policy_modes`, `policy_rules`, `pause_flags` as versioned tables | Proposed |
| POL-002 | Implement evaluate endpoint with 10-stage order and reason list | Proposed |
| POL-003 | Publish worker: re-evaluate at dequeue and before platform call | Proposed |
| POL-004 | Emergency pause UI and API at four levels; under-60 s propagation test | Proposed |
| POL-005 | Unlock workflow for Controlled Autopilot (owner signs; auto-revert) | Proposed |
| POL-006 | Confirm which Meta post edits and deletes are supported under capability matrix | Gap (Integrations) |
| POL-007 | Legal review of claim patterns (ASCI, sector rules) | Gap (Legal, owner TBD) |
| POL-008 | Define keyword sets for complaints, legal, sensitive, crisis (Hindi, Telugu, Hinglish) | Gap (Product + Backend/AI #1) |

## 12. Risks

- **Policy as UI state.** If modes are implemented as booleans in the UI, autonomy spreads silently. Mitigation: modes are versioned data and every change is a decision.
- **Over-blocking.** Too many deny rules make the product unusable for SMEs. Mitigation: Copilot is always an explicit, visible state; the Command Centre explains each deferral.
- **Quiet hours in the wrong timezone.** Mitigation: workspace timezone stored, default Asia/Kolkata, tested.
