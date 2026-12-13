# ADR-0015: Product name

- **Status:** Proposed. This is a business decision (B-02, Q-001). It must be made before Meta Business Verification and
  LinkedIn verification are filed (week 0).
- **Date:** 2026-12-13
- **Owner:** Business (founder) with counsel for the trademark search and Product for the recommendation.

## Context

The brief says "AutoPilot". The blueprint says "BrandPilot AI". Product and UX each independently recommend dropping
"AutoPilot": it conflicts with the advice not to promise autonomy at launch, and UX advises against "Autopilot" as a label
on customer screens (report §2, X-07). Neither name has been cleared through a trademark registry or a domain check.

A later name change restarts Meta and LinkedIn business verifications (report §2). The name also appears in app names,
privacy and deletion URLs, and the Meta app. The repository is named AutoPilot. This ADR covers the product name only, not
the repository.

## Decision drivers

1. Clearance: no trademark or domain conflict in the markets the business plans to serve.
2. Honesty of the claim. The name should not promise autonomy that the product does not yet have (report §2).
3. Avoid re-verification cost, so the decision lands before the filings.
4. Consistent naming across modes: "Draft only", "Approve each post", "Auto within rules" (report §7).

## Options considered

### A. BrandPilot AI
- **Pros:** the blueprint's name; no autonomy promise; Product and UX both support it.
- **Cons:** not yet cleared. Trademark and domain checks are open.

### B. AutoPilot
- **Pros:** already in the brief and the repository.
- **Cons:** conflicts with the launch claim and with UX guidance. Rejected in discovery.

### C. A new name after a counsel search
- **Pros:** clearest if the first two fail.
- **Cons:** delays the filings; more work for the same outcome.

## Decision (proposed)

Use **BrandPilot AI** as the working name, **conditional on** a trademark and domain search that counsel completes before
week 0 filings. Retire "AutoPilot" from customer-facing text. Keep the repository name until the business decides whether to rename it.

If the search clears BrandPilot AI, it becomes the product name. If it does not, option C runs with the same deadline.

## Consequences

- Verification filings wait for the search result. This may delay B-03 by days, which is the cost of avoiding a restart.
- Customer copy uses the mode names from report §7 and does not use "Autopilot" as a label.
- Privacy, terms and deletion URLs and the Meta app name use the final name. Draft them after the decision, not before.
- The repository and internal code names may keep "AutoPilot" until a rename is scheduled, which must not block the build.

## Revisit triggers

- Trademark or domain search finds a conflict.
- Business decides on AutoPilot, which would need the autonomy copy reviewed against the launch claim.
- The launch claim changes, for example after the pilot proves autonomy (report §2).

## Links

- [Discovery report §2 (name, competition), §11 (B-02)](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-07](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [Decision log Q-001](../../DECISIONS.md)
- [ADR candidates ADR-015](../../01-discovery/product/adr-candidates.md)
- [Positioning and market §6 (trademark and domain)](../../01-discovery/product/positioning-and-market.md)
