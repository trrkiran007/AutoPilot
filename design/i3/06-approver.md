# Screen group 6: Approver, pending list and exact-version view (M1)

**Builds:** C-19. **Acceptance:** one-tap Approve at 375×812; Approve sends the displayed version id; axe clean (Q-I3-4);
S05.1 (submit, approve), S05.2 (version bound), S05.6 as the fixed rule (I3-D18); FR-040, FR-041, FR-042. Needs BE-016-I3.
Data: `listApprovalRequests`, `getApprovalRequest`, `getContentVersion`, `approveRequest` (body `version_seen`), `listMembers`
(to turn ids into names).
**Subject to I3-D17.** Reject and "Ask for change" exist in the UI only if I3-D17 is ruled (b). Under (a) the screen has Approve
only and no reject or change button (hidden, not disabled). Sections marked (D17b) apply only then.
Design target: the SME owner on a phone, 375×812, deciding in one tap.

Routes: `/approvals` (list), `/approvals/:approvalId` (exact version).

## 6a. Pending list (`/approvals`)

Two tabs (single-select): **Waiting for me** (default) and **Sent by me**. `listApprovalRequests` is role-filtered; the
tab filters on `reviewers` / `requested_by`. A request the signed-in user sent is never in "Waiting for me".

```
DESKTOP                                          375 x 812
+---------------------------------------+     +---------------------+
| Approvals                             |     | Approvals           |
| [Waiting for me (2)] [Sent by me (1)] |     | [Waiting (2)][Sent] |
|---------------------------------------|     |---------------------|
| Monsoon balconies are the...          |     | Monsoon balconies   |
| Instagram, Facebook                   |     | are the...          |
| Sent by Arjun · 2 hours ago           |     | Instagram, Facebook |
| [Written by Arjun]    [Review >]      |     | Sent by Arjun       |
|---------------------------------------|     | 2 hours ago         |
| Festival greeting ...                 |     | [AI drafted]    [>] |
| Instagram                             |     |---------------------|
| Sent by Arjun · yesterday             |     | ...                 |
| [AI drafted]          [Review >]      |     +---------------------+
+---------------------------------------+     |Home Posts Appr. More|
```

Row content: first 80 characters of the caption, platforms in words, "Sent by {name} · {relative time}" (full date and
time in the row's `title`/accessible detail), provenance chip (**AI drafted**, or **Written by {name}**). Oldest first, so
the longest-waiting item is on top. The whole row is one link to the detail page (44 px minimum height).
Decided requests (approved, and in D17b rejected) move out of "Waiting for me" and appear under a third tab **Decided**
(proposed, small; **optional, beyond the story**, C-19 requires only the pending list and exact version): row shows "Approved by {name} · {date}".

| State                     | What the user sees                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Loading**               | "Loading approvals..." and three skeleton rows.                                                                      |
| **Success**               | Rows.                                                                                                                |
| **Empty, Waiting for me** | "Nothing is waiting for you. When someone sends you a post to approve, it appears here."                             |
| **Empty, Sent by me**     | "You haven't sent any posts for approval. Write a post, save it, and choose Send for approval." Link "Write a post". |
| **Error**                 | Error panel with "Try again".                                                                                        |
| **Offline**               | Offline panel.                                                                                                       |

## 6b. The exact version (`/approvals/:approvalId`)

The page shows **the version that was sent**, in full, and the Approve button approves that version and no other.

```
375 x 812                                        DESKTOP
+---------------------+                        +--------------------------------------+
| < Approvals         |                        | < Approvals                          |
| Approve this post   |                        | Approve this post                    |
| From Arjun · sent   |                        | From Arjun · sent 17 Dec, 3:10 pm    |
| 17 Dec, 3:10 pm     |                        | [AI drafted]  Instagram, Facebook    |
| [AI drafted]        |                        |                                      |
| Instagram, Facebook |                        | Version 3                            |
|                     |                        | +----------------------------------+ |
| Version 3           |                        | | Full caption, never cut off ...  | |
| +-----------------+ |                        | |                                  | |
| | Full caption    | |                        | +----------------------------------+ |
| | never cut off.. | |                        | 412 characters                       |
| | ...             | |                        |                                      |
| +-----------------+ |                        | Details v  (version check code,      |
| 412 characters      |                        |  sent to, saved by)                  |
| Details v           |                        |                                      |
+---------------------+                        | [Approve this version]               |
| Approving does not  |                        | Approving doesn't post anything yet. |
| post anything yet.  |                        +--------------------------------------+
| [Approve this       |  pinned bar
|  version]           |
+---------------------+
```

At 375×812 the pinned bar (about 96 px: a one-line note and a 48 px button) sits above the viewport bottom; the tab bar is
hidden on this screen so nothing competes. The caption scrolls above the bar. The Approve button is visible without
scrolling on first paint, whatever the caption length.

### Content

| Item                                    | Spec                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Header                                  | h1 "Approve this post". Line "From {name} · sent {date and time}". Chip **AI drafted** or **Written by {name}**. Platforms in words.                                                                                                                                                                                                                         |
| Version                                 | "Version {n}". The **full** caption exactly as saved (plain text, line breaks preserved, nothing truncated, no editing). "{n} characters".                                                                                                                                                                                                                   |
| Details (disclosure, closed by default) | "Sent to: {reviewer names}", "Saved by {author} on {date}", "Version check code: {first 8 characters of content_hash}" (for support and audit; the full hash is not shown).                                                                                                                                                                                  |
| Approve                                 | Button **"Approve this version"**. Full width at 375, 48 px tall. One tap approves: there is **no confirmation dialog** (owner taste-check item T1). The request sends `version_seen` = the displayed `content_version_id` (and optionally `version_seen_hash`). The page never re-fetches "the latest version" to approve: it approves the one it displays. |
| Note under the button                   | "Approving doesn't post anything yet." (true in I-3: nothing publishes.)                                                                                                                                                                                                                                                                                     |
| While sending                           | Button "Approving..." disabled, `aria-busy`; double taps send one request (one `Idempotency-Key` per action, reused on retry).                                                                                                                                                                                                                               |
| After success                           | The pinned bar is replaced by a status panel: "Approved. You approved version {n} of this post. It is not posted: BrandPilot doesn't post yet." Buttons: "Next post" (to the next waiting item if any; else "Back to Approvals"). Focus moves to the panel heading. A decision is final (contract), so the screen offers no undo.                            |
| (D17b) Other actions                    | Under Approve, two secondary buttons: "Ask for change" and "Reject". Both open a `Sheet`/`Dialog` with a required note (label "What should change?" / "Why are you rejecting it?", up to 1,000 characters, `note` in `ApprovalDecision`), buttons "Send" and "Cancel". Not shown under I3-D17 (a).                                                           |

### Own-request guard (proactive, not a substitute for the server)

If the signed-in user is the submitter (`requested_by`) or the author of the displayed version, the page **does not show an
Approve button**. It shows, where the button would be, a `Banner` (status):

> **You can't approve this post.** You sent it for approval or wrote this version. Someone else has to approve it.

(The "Sent by me" tab opens the same page with the banner and a line "Waiting for {reviewer names}".) The server still
enforces the rule (below), because the client check can be wrong or bypassed.

### The 403 self-approval refusal, in plain words

When `approveRequest` returns `403 forbidden` (I3-D18: the approver is the submitter, or the author of the version; also
the answer if the user lacks the approver or owner role), show a `Banner` (`role="alert"`) in place of the pinned bar's
note, and keep the page, the caption and the request exactly as they were:

> **You can't approve this post.** Approvals must come from someone who didn't write or send the post, and who has the
> Approver or Owner role. Nothing was approved, and the post is still waiting for another person.

Rules:

- It never says "403", "forbidden", "self-approval" or "policy".
- The Approve button is removed after this response (it would only fail again) and the line "Waiting for another approver."
  remains.
- The request stays pending; no decision is written (S05.6).
- If C-I3p adds a reason to the error details (Q1 in `README.md`), the first sentence may name it: "You sent this post for
  approval." or "You wrote this version." The generic text above is the fallback and is always acceptable.

### Other refusals

| Cause                                                                                  | Copy                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `409 version_changed` (the post was edited after it was sent; `version_seen` is stale) | "This post was edited after it was sent to you. Nothing was approved. Reload to see the latest." Button "Reload". After reload, if there is no pending request for the new version, the page shows "The latest version has not been sent for approval yet." |
| `409 conflict` (already decided)                                                       | "This request has already been decided. Nothing more to do." Link "Back to Approvals".                                                                                                                                                                      |
| `404 not_found`                                                                        | "We can't find that approval. It may have been removed, or you may not have access to it."                                                                                                                                                                  |
| `422`                                                                                  | "Something about this request was not valid. Reload and try again."                                                                                                                                                                                         |

## Five states (detail page)

| State       | What the user sees                                                                                                                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading** | h1 and "Loading the post..." skeleton of the caption block; the pinned bar shows a disabled "Approve this version" so layout does not jump. Approve stays disabled until the exact version has loaded (never approve a version the user has not been shown). |
| **Success** | As above, Approve enabled.                                                                                                                                                                                                                                   |
| **Empty**   | The request exists but its version cannot be shown (version missing): "This post can't be shown, so it can't be approved." Link "Back to Approvals". (A rare state; there is no Approve button in it.)                                                       |
| **Error**   | Fetch fails: Error panel with "Try again"; Approve is not shown. Approve fails: `role="alert"` banner above the pinned bar with the cause copy; the button stays for retry only when the cause is transient (5xx).                                           |
| **Offline** | Fetch: Offline panel. Approve: banner "You're offline. Nothing was approved. Check your connection, then tap Approve again." and the button stays. The user is never told "approved" until the response says so.                                             |

## Accessibility notes

- The caption is in a region labelled "Post text, version {n}", plain text, selectable, with a reading order before the
  Approve button. At 375 the pinned bar is a `region` labelled "Decision" and comes last in DOM order, so keyboard and
  screen-reader users read the whole post before the control.
- The result of Approve, and each refusal, is announced: success panel `role="status"` with focus moved to its heading;
  refusal banner `role="alert"`.
- The Approve button's accessible name is "Approve this version" plus, via `aria-describedby`, "Version {n}, from {name}".
- 48 px target, full-width at 375, 8 px minimum gap to any other control (a mis-tap on a neighbour must not be easy).
- Contrast: button text and its boundary 4.5:1 and 3:1; the refusal banner is text plus an icon, not colour alone.
- Axe target: zero violations at 375×812 and desktop for Loading, Success, the own-request guard, the 403 refusal, Error and
  Offline.
