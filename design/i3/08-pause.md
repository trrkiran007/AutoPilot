# Screen group 8 (M2): Pause control

**Builds:** C-PAUSE. **Acceptance:** set and lift from the UI with a reason; banner shown; five states; Q-I3-5; FR-061.
Needs POL-001a.1 (API: `createPause`, `listPauses`, `resumePause`) and C-I3a.
**Subject to I3-D15.** I3-D15 is pending. This spec is recommended option (a): **one automation pause**. A pause stops
automated actions, which in I-3 means AI generation (publishing later); it applies at **workspace** or **campaign** scope;
human actions (editing, saving, submitting, approving) **continue**. If the owner rules (b) (two kinds of pause) or (c)
(also blocking submit and approve), the copy in this file changes (marked "(a) wording") and the banner and dialogs gain a
kind or a longer list; layout stays. Also subject to the roles in the contract (`createPause`: workspace scope needs admin or
owner; campaign scope needs the campaign owner or approver) and I3-D3.

The contract's wording is "Pause publishing at a scope"; under (a) the product copy says "automated actions" and names the
only one that exists in I-3, so a user is not told something that is not built.

## Where it appears

| Place                                                                                  | What                                                                                                           |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Banner**, on Home, the campaign page, and the Generate drafts section                | Shown to every member while a pause covering that place is active.                                             |
| **Pause page** (`/pause`, "Pause" in the nav, only for roles that may pause or resume) | Active pauses with Resume, recent lifted pauses, and "Pause AI drafting".                                      |
| **Campaign page**                                                                      | A "Pause drafting for this campaign" link in the Generate drafts section (campaign scope), for roles that may. |

Other members see the banner but not the Pause page or the controls. Scopes `tenant` and `channel` are **not offered** in I-3
(the UI never sends them. Today's contract allows those scopes; whether the API answers `409 capability_unavailable` for them is **per C-I3a (pending)**).

## The banner

```
+--------------------------------------------------------------+
| (i) AI drafting is paused for this workspace.                |
| Reason: "Checking our prices before more drafts are written."|
| Paused by Dev Patel, 17 Dec 2026, 4:20 pm.                   |
| You can still write, edit, send and approve posts.           |
|                                              [Resume drafting]|
+--------------------------------------------------------------+
```

- `role="status"`, persistent (no dismiss), placed under the page header on Home, the campaign page, and above Generate drafts.
  At 375 it is full width, the Resume button full width inside it. Resume is shown only to permitted roles.
- Wording by scope: "for this workspace" or "for this campaign" ("for the campaign {name}" on Home).
- (a) wording: "You can still write, edit, send and approve posts." Under (c) it becomes "Sending and approving are paused too." and
  the mode line changes. Under (b) it names the kind.
- The reason is the text the pauser typed, shown in quotes and visible to every member (the dialog says so).
- "Paused by {name}" is resolved from `set_by_ref` through `listMembers`; if not found, "Paused by a workspace member."
- If a workspace pause and a campaign pause are both active, Home shows the workspace one and says "{n} campaigns are also
  paused." linking to the Pause page.
- The Approvals screens and the editor show **no** pause banner (they are unaffected under (a); showing it there would
  suggest they are blocked).

## Pause page (`/pause`)

```
DESKTOP                                         375 x 812
+---------------------------------------+     +---------------------+
| Pause                                 |     | Pause               |
| Stop BrandPilot's automated actions.  |     | Stop BrandPilot's   |
| Today that means AI drafting.         |     | automated actions.  |
|                                       |     | Today that means AI |
| ACTIVE                                |     | drafting.           |
| Workspace · paused 17 Dec, 4:20 pm    |     | Active              |
| by Dev Patel                          |     | Workspace · paused  |
| "Checking our prices..."              |     | 17 Dec by Dev Patel |
| [Resume drafting]                     |     | "Checking our ..."  |
|                                       |     | [ Resume drafting ] |
| [Pause AI drafting]                   |     | [ Pause AI drafting]|
|                                       |     | Recent (lifted)     |
| RECENT                                |     |  ...                |
| Workspace · 15 Dec to 15 Dec ...      |     +---------------------+
+---------------------------------------+     |Home Posts Appr. More|
```

Data: `listPauses` (active) and `listPauses` with `active=false` for the recent five. Row shows scope, set time, by whom,
reason, and for lifted pauses "Lifted {date} by {name}: "{lift reason}"" when the response carries it (the contract's `Pause`
carries `lifted_at`; the lift reason may not be in the response, in which case the row shows only "Lifted {date}": Q10 in
`README.md`).

### Pause dialog ("Pause AI drafting")

`Dialog` (desktop) / `Sheet` (375). Fields:

| Field   | Spec                                                                                                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope   | `RadioGroup` "What to pause": **This workspace** (default) / **One campaign** (reveals a `Select` of campaigns; preselected when opened from a campaign page, and then the radio is fixed to that campaign). Only scopes the user's role may set are offered. |
| Reason  | `TextArea`, label "Why are you pausing?", **required**, 3 to 500 characters (contract: `minLength 3`, `maxLength 500`), counter shown. Help: "Everyone in this workspace can read this."                                                                      |
| Buttons | "Pause AI drafting" (primary), "Cancel". Disabled until the reason has at least 3 characters (non-blank after trimming).                                                                                                                                      |

Intro text: "While paused, BrandPilot won't write drafts for {scope}. Nothing already written is deleted. You and your team can still
write, edit, send and approve posts. You can resume at any time." ((a) wording.)

Success: dialog closes, banner appears, status message "AI drafting is paused for {scope}." Focus moves to the banner.
Effect is shown honestly: no "stopped within 60 seconds" promise on screen (the contract's 60 s target is Proposed); the line
after pausing is "Drafting requests from now on will be refused."

### Resume dialog ("Resume AI drafting")

Same shape: intro "BrandPilot will be able to write drafts again for {scope}." Field "Why are you resuming?", required, 3 to
500 characters, `TextArea` with counter. Buttons "Resume AI drafting", "Cancel". Success: banner disappears, status "AI drafting
is on again for {scope}." A resumed workspace pause whose campaign pause is still active keeps the campaign banner.

## Five states

| State       | Pause page                                                                                                                                                     | Dialogs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | "Loading pauses..." and two skeleton rows.                                                                                                                     | Dialog opens at once; campaign list loads inside with "Loading campaigns..." only if needed.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Success** | Active and recent lists as above.                                                                                                                              | After success, closes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Empty**   | "Nothing is paused. BrandPilot's automated actions, which today means AI drafting, are running." Button "Pause AI drafting". Recent empty: "No pauses so far." | Not applicable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Error**   | Error panel with "Try again".                                                                                                                                  | Alert inside the dialog, text and selection kept: `403 forbidden` "Your role can't pause or resume this. Ask a workspace admin or owner."; "already paused" and "already lifted" refusals: no contract text defines them, so the copy "This is already paused." / "This pause was already lifted." is **per C-I3a (pending)**; `409 capability_unavailable` "That kind of pause isn't available yet. Choose workspace or campaign." is **per C-I3a (pending)**; `422` "Enter a reason of at least 3 characters." |
| **Offline** | Offline panel.                                                                                                                                                 | Offline copy inside the dialog; reason kept; "Try again" (same `Idempotency-Key`). The banner is **not** changed until the server confirms.                                                                                                                                                                                                                                                                                                                                                                      |

The banner on Home and elsewhere loads from `listPauses`; if that call fails the page shows its content **without** a banner
and without an error for the banner alone (a missing banner must not hide the page), but Generate drafts remains protected by
the server's refusal (`07-generate-drafts.md`).

## Accessibility notes

- Banner: `role="status"` (not `alert`) so it is not shouted at on every page load; it is the first element after the h1.
  Appearing after a user's own pause or resume is announced by a separate status message.
- Dialogs trap focus; focus starts on the Scope control (pause) or the Reason field (resume); Escape cancels; focus returns to
  the button that opened them, or to the banner heading after success.
- The Reason field has `aria-required="true"`, its counter announces at 450 and 500 characters only; the disabled primary
  button explains itself ("Enter a reason of at least 3 characters.") via `aria-describedby`.
- Pause and Resume buttons are visually and textually distinct ("Pause AI drafting" / "Resume drafting") and never share a
  position in the same card, so a double tap cannot flip the state; both are disabled while a request is in flight.
- Axe target: zero violations at both breakpoints for the page (all five states), both dialogs, and the banner on Home.
