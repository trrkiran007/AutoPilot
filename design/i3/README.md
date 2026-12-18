# I-3 screen specs (story UX-I3)

Functional screen specs for the whole I-3 journey (sign in, workspace, brand profile, campaign brief, draft, send for
approval, approve; M2 generation and pause; M3 website and extraction). Each spec gives layout at desktop and 375 px, the
components, all five states (Loading, Success, Empty, Error, Offline), the copy, and accessibility notes. Functional styling
only: no tokens, no brand (G-FE-18 is open).

**Status:** Proposed. Written by bp-ux; owner taste-check items and open questions are at the end of this file.
Source rulings used: I3-D1, I3-D9 (typed offline error), I3-D12a (seven fields), I3-D18 (approver is neither the submitter
nor the author of the version). Pending rulings are named in each spec: **I3-D2** (sign-in), **I3-D15** (pause semantics),
**I3-D17** (reject and request changes), **I3-D10** (plan size), **I3-D12b** (extraction trigger and extra fields), **I3-D3** (interim roles), **I3-D4** (policy stub), **I3-D6** (M2 and M3 contract direction), **I3-D13** (ownership gaps).

Start with `00-shared.md` (shell, the five states, copy rules, accessibility baseline). `apps/web/src/ui/` does not exist
yet, so the primitives are listed there as new.

## Index: screen to stories to acceptance

| # | Spec | Screens | Milestone | Builds (backlog stories) | Acceptance IDs | Depends on / subject to |
|---|---|---|---|---|---|---|
| 0 | `00-shared.md` | App shell, `ResourceState`, five-state and form rules, copy and a11y baseline | M1 | P-02, C-02a, P-NET (Offline source) | NFR-A11Y-01; Q-I3-4 (five states; Offline only for the typed offline error) | I3-D9 (decided), S-I3n |
| 1 | `01-sign-in.md` | Sign in (email, then 6-digit code) | M1 | **P-03a**, P-04, BE-002a | Q-I3-2 (UI part); FR-001, FR-002 | **I3-D2 (pending)** |
| 2 | `02-workspace-landing.md` | Home: workspace, mode line, one next step | M1 | **P-07**, P-02, C-02a | Q-I3-4 (workspace-scoped query keys; logout clears caches); FR-009 | I3-D1 |
| 3 | `03-brand-profile.md` | Brand profile create and edit, seven fields | M1 | **P-11a**, BE-011a | S02.2 (edit creates a version); FR-010, FR-012; five states | I3-D12a (decided); field types and limits per **C-I3p** |
| 4 | `04-campaign-brief.md` | Campaigns list; brief form (goal, audience, offers, dates) | M1 | **C-07a**, BE-015a | FR-020 (brief captured and saved); five states | C-02a, P-07 |
| 5 | `05-draft-editor.md` | My posts; draft editor with 2,200-character caption and counter; Send for approval with reviewer picker (including the one-member-workspace state) | M1 | **C-11s**, BE-015a, BE-023a, BE-016-I3 | FR-023, FR-040; caption limit 422 (Q-I3-3); S05.1; S05.6 (picker never offers the submitter) | I3-D18 (decided); I3-D3 and I3-D4 (pending) |
| 6 | `06-approver.md` | Pending list; exact-version view; one-tap Approve at 375×812; the 403 self-approval refusal in plain words | M1 | **C-19**, BE-016-I3 | S05.1, S05.2 (version bound), S05.6 (fixed rule); FR-040, FR-041, FR-042; Q-I3-4 (approve sends the displayed version id; axe clean) | I3-D18 (decided); **I3-D17 (pending)** for Reject and Ask for change |
| 7 | `07-generate-drafts.md` | "Generate drafts" with job progress; `generation_failed`, `paused`, `quota_exceeded` refusals | M2 | **C-11g**, C-I3a, AI-006a, AI-006b, AI-003a.2, POL-001a.2 | S04.2, S04.4; FR-020, FR-023, FR-025; Q-I3-6 (drafts are `generated_by: agent` versions); S08.6 (refusal makes no model call: server side) | C-I3a; I3-D6, I3-D10, I3-D15 (pending) |
| 8 | `08-pause.md` | Pause and resume with a required reason; active-pause banner | M2 | **C-PAUSE**, POL-001a.1, C-I3a | Q-I3-5 (reason required; set and lift audited; only permitted roles); FR-061; five states | **I3-D15 (pending, option (a) assumed)**, I3-D3 |
| 9 | `09-website-and-extraction.md` | Add a website URL with ingestion status; review AI-extracted fields with source and needs-confirmation markers | M3 | **P-15a**, **P-12a**, BE-013a, INT-ING, AI-004a, C-I3b | S02.6 (private addresses refused, plain words), S02.1, S02.4, S02.2; FR-010, FR-011, FR-012, FR-014, FR-016 | **I3-D12b (pending)**, C-I3b, I3-D13 |

Story to spec (for DoR DR8, "UX-I3 covers the screen in all five states at desktop and 375 px"):

| Story | Spec | Five states at both widths in the spec |
|---|---|---|
| P-03a | `01-sign-in.md` | yes (table "Five states") |
| P-07 | `02-workspace-landing.md` | yes |
| P-11a | `03-brand-profile.md` | yes |
| C-07a | `04-campaign-brief.md` | yes (list and form) |
| C-11s | `05-draft-editor.md` | yes (My posts, editor, reviewer picker) |
| C-19 | `06-approver.md` | yes (list and detail) |
| C-11g | `07-generate-drafts.md` | yes (every state, three refusals) |
| C-PAUSE | `08-pause.md` | yes (page, dialogs, banner) |
| P-15a | `09-website-and-extraction.md` section 9a | yes |
| P-12a | `09-website-and-extraction.md` section 9b | yes |
| C-02a | `00-shared.md` section 3 | defines the states |

Each spec shows its layout in a text wireframe for desktop and for 375 px. "Five states at both widths" means the state
applies at both breakpoints with the same copy; only layout differs, and the layout differences are drawn or stated in the
spec. If a story builder needs a drawing of a state, the table in the spec is the source and bp-ux adds it.

## Proposed change to the wireframes index (not made here)

`docs/03-build-pack/wireframes/README.md` is outside this story's write set for edits that change meaning; bp-ux
**proposes** adding one line under the table: "I-3 screens (sign-in, home, brand profile, campaign brief, draft editor,
approval) are specified in `design/i3/`; where `design/i3/` and §4 of the IA document differ for those screens, `design/i3/`
wins for I-3." Reason: the IA wireframes show multi-platform previews, a checks panel and a LinkedIn tab that I-3 does not
build.

## Where I-3 deliberately differs from the discovery wireframes

- No platform previews, checks panel, hashtags, link or images in the editor (the I-3 stories are caption only).
- Approval has one reviewer and one tap; no external approver page.
- No autosave: each Save is an immutable version (the contract's `createContentVersion`).
- No autonomy settings screen; the only mode text is the **Draft only** chip.

## Owner taste-check (visual or tone choices a person should approve)

- **T1. One-tap Approve with no confirmation** (`06-approver.md`). A decision is final in the contract, so a confirmation
  step is the usual safeguard; the spec omits it to meet "one tap" and relies on showing the exact full version plus an
  honest line "Approving doesn't post anything yet." Say if you want a confirm step.
- **T2. Tone of the 403 refusal** and the one-member-workspace copy (`06-approver.md`, `05-draft-editor.md`). They explain
  the rule rather than blame; check the wording reads right to a shop owner.
- **T3. No "confirm all" for AI-suggested fields** (`09-website-and-extraction.md`). Slower, but a one-tap confirm-everything
  defeats the review.
- **T4. Chips "AI drafted" / "Written by you" and the mode chip "Draft only"**: names and placement.
- **T5. Navigation at 375 px**: bottom tab bar (Home, My posts, Approvals, More) with a count on Approvals.
- **T6. Home's single "next step" card**, ordered so an approver sees waiting posts first.

## Open questions (need an answer; none is guessed in the specs)

1. **Q1. Can the `403` on `approveRequest` carry a reason** (submitter, author, or missing role) in `error.details`, so the copy
   can say which? (For C-I3p.) The generic copy works without it.
2. **Q2. Mode labels conflict** between `wireframes/README.md` ("Approve each post", "Auto within rules") and
   `autonomy-and-trust-ux.md` ("Ask before posting", "Post on its own within rules"). I-3 uses only "Draft only". A ruling is needed
   before the autonomy settings screen. Also: `CLAUDE.md` does not itself contain autonomy labels, so I took them from the
   discovery document.
3. **Q3. Which roles count as "owner" in the reviewer picker?** The contract says "approver or owner role"; the `Role` enum has
   `tenant_owner`, `workspace_admin`, `approver`. The spec lists all three; confirm for I3-D3 and BE-016-I3.
4. **Q4. The brief needs a `name`** (required by `CampaignCreate`); the backlog lists only goal, audience, offers, dates. The spec adds
   a name field.
5. **Q5. How does a one-member workspace get a second member in I-3?** There is no add-member screen or invite story. The copy
   says "Members are added by a workspace admin"; if I-3 has no such path, the demo needs a seeded second user (QA-001a does this)
   and the copy should say so in non-production builds.
6. **Q6. What happens to a pending approval when the author saves a new version?** Not specified for BE-016-I3. The editor banner is
   worded to be true either way.
7. **Q7. Editor scope:** one caption for all ticked platforms; no per-platform text, hashtags, link or media in I-3. Confirm.
8. **Q8. Brand profile history and restore** (contract operations exist) are not in any I-3 story; the screen shows the current
   version only.
9. **Q9. Do generated drafts exist as posts as each one finishes** (so "leave this page" is true)? Depends on C-I3a and AI-006b.
10. **Q10. Does `Pause` expose the lift reason**, and does it resolve `set_by_ref` to a name? The spec degrades without them.
11. **Q11. Failure-reason wording for robots.txt and any "ignored injected text" flag** is BE-013a and AI-005a's to expose; the
    spec shows generic copy until they do.
12. **Q12. Extraction output as a system-made profile version**, and whether `source_ref` can show more than a host (an excerpt);
    owner of the answer is C-I3b with I3-D12b.
13. **Q13. Unicode counting:** the caption limit counts characters in the contract's sense (code points); QA should assert an
    emoji caption at the boundary.

## Answers needed before the stories start

| Item | Must be answered before |
|---|---|
| Q3 (which roles are "owner") and Q6 (edit versus pending approval), with I3-D3 | BE-016-I3, C-11s, C-19 |
| Q5 (how a second member joins) | C-11s |
| Q9 (drafts exist as each finishes) | C-11g |
| Q12 (extraction output and `source_ref`), with I3-D12b | P-12a |
| T1 (one-tap Approve without a confirm step) | C-19 |
| T5 (bottom tab bar at 375 px) | P-02 |
