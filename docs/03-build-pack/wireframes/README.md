# Wireframes (Governed v1)

The low-fidelity wireframes are in
[`docs/01-discovery/ux/information-architecture-and-wireframes.md`](../../01-discovery/ux/information-architecture-and-wireframes.md) §4.
They stay there, in one place, so they don't drift out of step with the IA. This page records
which wireframes are in v1 and what changed after the cross-functional review.

| Wireframe | Section | In v1? | Notes from review |
|---|---|---|---|
| Command Centre (Home) | §4.1 | ✅ | The performance widget waits until after the pilot. |
| Onboarding wizard (7 steps plus the pending branch) | §4.2 | ✅ | Drafting and approval must work before step 4, connecting an account. Step 4 is where users are most likely to drop off. |
| Calendar | §4.3 | ✅ | |
| Draft editor with platform previews | §4.4 | ✅ | IG and FB previews only. Each preview is labelled "illustrative". |
| Approval Centre | §4.5 | ✅ | Designed for the phone first. |
| External approval page (no login) | §4.6 | ✅ for an SME owner's own approvers | Agency client approvers come in v1.1. |
| Autonomy settings | §4.7 | ⚠️ Reduced | v1 shows the mode, pause and "always asks you" limits. The "Auto within rules" editor comes in v1.1. |
| Connected channels with capability badges | §4.8 | ✅ | Shows a pending/manual state while Meta's review is in progress. |
| Inbox | §4.9 | ❌ v2 | Needs separate Meta permissions (review X-05). |

**Navigation (Proposed, §1):** five main items (Home, Plan, Create, Approve, Inbox) plus More.
In v1 the Inbox slot holds the **Publish queue** until the inbox ships.

**Customer-facing labels (Proposed, review X-07):** the modes are called "Draft only",
"Approve each post" and "Auto within rules". The word "Autopilot" doesn't appear in the product.

**Still to do before design hand-off (Gap, owner UX):**
- high-fidelity designs for the v1 screens
- design tokens, which Frontend story C-01 depends on
- mobile layouts for Approve and the external approval page
