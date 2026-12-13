# ADR-0016: Meta app scope and permission requests

- **Status:** Proposed. The principle (request only what v1 uses) is consistent with blueprint §11 and report §6. The
  exact permission names and access tiers are a Gap (G-A9, week 2).
- **Date:** 2026-12-13
- **Owner:** Backend/AI engineer #2 (integrations), with Product for the use-case text.

## Context

Meta reviews each permission requested. Unneeded permissions are a common reason for rejection (ADR candidates ADR-016).
Blueprint §11 says never promise a capability before the platform has granted and it is tested. Serving customers'
accounts needs Advanced Access, which needs App Review and Business Verification. Discovery estimates Advanced Access
in weeks 9 to 13 if applied in week 0. The pilot runs on Standard Access through app roles (Option A) or the publish kit
(Option B), if Meta allows Option A (Gap G-R3).

The platform capability matrix lists these Instagram permissions: `instagram_business_basic`,
`instagram_business_content_publish`, `instagram_business_manage_comments`, `instagram_business_manage_messages`. It does
not list Facebook Page permissions with the same certainty, so those names are a Gap.

## Decision drivers

1. Approval on the first review, or the fewest rounds (two rounds are likely, per the review timeline).
2. No feature promised in the UI until its permission is granted and tested (capability snapshot, ADR-0005).
3. Less data requested means less to delete on disconnect and less to defend in the privacy policy.
4. Each permission needs a screencast, a privacy URL and a data-deletion URL (matrix M6).

## Options considered

### A. Request every permission the complete product will need, at first submission
- **Cons:** more to justify; more rounds; the inbox permissions bring their own messaging rules. Rejected.

### B. Request only v1 publish permissions and basic account read; expand in later reviews (chosen)
- **Pros:** the smallest review. Comments and messages are separate reviews later (matrix M10 and M11).
- **Cons:** each expansion is another review with a delay of two to six weeks.

## Decision

Option **B**.

**Phase 1 (v1 publish):**
- `instagram_business_basic` for account identity and the publishing limit check (`content_publishing_limit`).
- `instagram_business_content_publish` for publishing feed images (ADR-0005).
- Facebook Page publishing permissions, names to be confirmed (G-A9).
- Not requested: comments, messages, insights beyond what the basic scope grants, ads, or any Threads, WhatsApp or LinkedIn scope.

**Phase 2 (after Phase 1 approval):** `instagram_business_manage_comments` for reading and replying, as a separate review
with its own screencast (M10). It stays out of v1 UI. Replies are not in the v1 port (ADR-0005).

**Phase 3 (optional, later):** `instagram_business_manage_messages`. It brings the 24-hour messaging window and consent rules,
so it is a separate product decision (M11). Not in v1 or v1.1.

**Gating.** A feature appears in the UI only when the capability snapshot is `available` (ADR-0005). Copy for pending states
comes from the Integrations seat, not from the front end.

## Consequences

- The pilot may need Option A (role-based access on the Meta app) if Advanced Access is late. That must be checked with Meta
  before any customer data is held (G-R3).
- The screencasts show the in-app step that uses each permission. Those screens must exist before submission, which
  ties the review date to the build plan.
- Privacy, terms and data-deletion URLs must be live before submission (B-03).
- Removing a permission later is a policy and copy change, not only a code change.

## Revisit triggers

- Meta's review feedback asks for a permission we did not request, or rejects one we did.
- G-A9 names a different permission set for publishing than the one listed above.
- Business decides to pursue comments (Phase 2) or messages (Phase 3) for v2.
- Meta changes the publishing limit or the access tiers for these permissions.

## Links

- [Platform capability matrix, Table B](../../01-discovery/integrations/platform-capability-matrix.md)
- [App review critical path (milestones M1 to M11)](../../01-discovery/integrations/app-review-critical-path.md)
- [Architecture §7.2 (Meta facts)](../../01-discovery/product/architecture.md)
- [Discovery report §6 (platforms, option A and B), §12 R1](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-05](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [ADR candidates ADR-016](../../01-discovery/product/adr-candidates.md)
