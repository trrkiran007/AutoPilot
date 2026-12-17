# Screen group 5: My posts, draft editor, Send for approval (M1)

**Builds:** C-11s. **Acceptance:** caption limit enforced; sending names a distinct reviewer (I3-D18); five states;
FR-023, FR-040. Needs BE-015a (items, immutable versions), BE-023a (`listMembers`), BE-016-I3 (submit).
Data: `listContentItems`, `createContentItem` (with first `draft`), `getContentItem`, `createContentVersion`,
`getContentVersion`, `listMembers`, `createApprovalRequest`, `getApprovalRequest`.

Routes: `/posts` (My posts), `/posts/new`, `/posts/:itemId` (editor).

## 5a. My posts (`/posts`)

"My posts" lists the content items the signed-in user created (and, for M2, drafts the AI made for a campaign the user
opened; those show **AI drafted**). Rows are newest first.

```
DESKTOP                                         375 x 812
+---------------------------------------+     +---------------------+
| My posts                [New post]    |     | My posts            |
| All  Drafts  Waiting  Approved        |     | [    New post     ]  |
|---------------------------------------|     | All Drafts Wait. Appr|
| Monsoon balconies are ...             |     |---------------------|
| Instagram · Draft · v3 · 2:05 pm      |     | Monsoon balconies ..|
|---------------------------------------|     | Instagram           |
| Festival greeting ...                 |     | Draft · v3 · 2:05pm |
| Instagram, Facebook · Waiting for     |     |---------------------|
| approval from Asha · 17 Dec           |     | Festival greeting...|
|---------------------------------------|     | IG, FB              |
| ...                                   |     | Waiting for Asha    |
+---------------------------------------+     +---------------------+
```

Row: first 80 characters of the caption (ellipsis), platforms in words, status chip text, version, time. Status words
(`ContentStatus`): `draft` = **Draft**; `in_review` = **Waiting for approval** (+ "from {name}"); `approved` = **Approved**;
`archived` = hidden. `scheduled`, `paused`, `published` cannot occur in I-3 and are not designed. Filter tabs "All",
"Drafts", "Waiting for approval", "Approved" are a single-select tab list (counts in the accessible name). An approved row
adds "Approved. Not posted: BrandPilot doesn't post yet."

| State       | What the user sees                                                                                                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | "Loading your posts..." and three skeleton rows.                                                                                                                                                  |
| **Success** | Rows as above.                                                                                                                                                                                    |
| **Empty**   | All: "You haven't written any posts yet. A post is a caption for Instagram or Facebook that a teammate approves." Button "Write a post". A filter with no rows: "No posts here." with "Show all". |
| **Error**   | Error panel with "Try again".                                                                                                                                                                     |
| **Offline** | Offline panel.                                                                                                                                                                                    |

## 5b. Draft editor (`/posts/new`, `/posts/:itemId`)

```
DESKTOP                                            375 x 812
+--------------------------------------------+   +---------------------+
| < My posts                                 |   | < My posts          |
| Draft post       [Draft only] [Written by  |   | Draft post          |
|                   you]                     |   | Version 3 · saved   |
| Version 3 · saved 17 Dec, 2:05 pm by you   |   | 2:05 pm   [Written  |
|                                            |   | by you]             |
| Post to   [x] Instagram  [x] Facebook Page |   | Post to             |
|                                            |   | [x] Instagram       |
| Caption                                    |   | [x] Facebook Page   |
| +----------------------------------------+ |   | Caption             |
| |                                        | |   | +-----------------+ |
| | (text area, 12 rows, grows)            | |   | |                 | |
| +----------------------------------------+ |   | +-----------------+ |
|                         412 / 2,200        |   |       412 / 2,200   |
|                                            |   | Not posted anywhere:|
| BrandPilot does not post this anywhere.    |   | ...                 |
| Sending it for approval asks a teammate    |   +---------------------+
| to review this exact version.              |   | [Save draft]        |
|                                            |   | [Send for approval] |  pinned
| [Save draft]  [Send for approval]          |   +---------------------+
+--------------------------------------------+   |Home Posts Appr. More|
```

### Fields and rules

| Item                  | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Post to**           | Checkbox group "Post to": **Instagram**, **Facebook Page**. At least one. Default Instagram. Each ticked platform becomes one variant carrying the same caption (the contract allows 1 or 2 variants, `Platform`: `instagram`, `facebook_page`). Per-platform text, hashtags, a link and images are not in I-3 (see Q7 in `README.md`).                                                                                                                                                    |
| **Caption**           | `TextArea`, label "Caption", 12 rows desktop, 8 rows at 375, grows. Required (at least 1 character). Limit **2,200 characters** (`ContentVersionCreate.caption.maxLength`).                                                                                                                                                                                                                                                                                                                |
| **Counter**           | `CharacterCounter` under the field, right-aligned: "{n} / 2,200". Counts **Unicode characters (code points)**, not UTF-16 units, so an emoji counts as 1 like the contract's limit; QA to confirm against the server with an emoji caption. From 2,000 it reads "{n} / 2,200 ({left} left)". Over the limit the text turns to "Over by {k} characters. Remove {k} to save." with an icon (not colour alone). The field does **not** use `maxlength`, so pasted text is never silently cut. |
| **Limit enforced**    | While over 2,200: "Save draft" and "Send for approval" are disabled, and the field is `aria-invalid` with the over-limit text as its description. The server's `422` for the same condition shows the same text.                                                                                                                                                                                                                                                                           |
| **Save draft**        | Creates a **new immutable version** (`createContentVersion`; the first save also creates the item). Disabled until something changed. Success status banner: "Saved as version {n}." Each save makes a version, so the screen says "Each save creates a new version." There is no autosave in I-3 (it would create a version every 1.5 s; autosave belongs to C-11a, out of I-3).                                                                                                          |
| **Send for approval** | Enabled only when the caption is saved and valid and the shown version equals the latest saved version. If there are unsaved changes the button is disabled with the line "Save your changes first. Approval is for the exact version you saved." Opens the reviewer picker (5c).                                                                                                                                                                                                          |
| **Provenance labels** | A chip next to the title: **Written by you** (`created_by_kind: user`) or **AI drafted** (`agent`, M2) or "AI drafted, edited by you" once a human saves a new version of an AI draft. Line under the title: "Version {n} · saved {time} by {name}".                                                                                                                                                                                                                                       |
| **Mode line**         | Chip **Draft only** and "BrandPilot does not post this anywhere."                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **In review**         | If the item is `in_review` the editor shows a `Banner` (status): "Version {n} is waiting for approval from {name}. If you save a change, it makes a new version. {name} was sent version {n}, so you will need to send the new version for approval." Saving stays allowed. (Whether a save cancels the request is a backend rule not yet written: see Q6 in `README.md`; the banner copy is true either way.)                                                                             |
| **Approved**          | Read-only for the approved version: banner "Version {n} was approved by {name} on {date}. It is not posted: BrandPilot doesn't post yet." A "Write a new version" button makes the editor editable again, with the line "Saving a new version starts approval again."                                                                                                                                                                                                                      |
| **Viewer**            | Read-only; no buttons.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

### 5c. Send for approval: the reviewer picker

Opens as a `Dialog` (desktop, 480 px) or a `Sheet` rising from the bottom (375, up to 80% height). Title "Send for approval".
Opening it loads `listMembers`.

```
+------------------------------------------+
| Send for approval                   [x]  |
| Who should review version 3?             |
| The reviewer sees exactly this version.  |
|  ( ) Asha Rao · Approver                 |
|  ( ) Dev Patel · Owner                   |
| You can't pick yourself or the person    |
| who wrote this version.                  |
| [Cancel]            [Send to reviewer]   |
+------------------------------------------+
```

**Who appears in the list (rule of owner ruling I3-D18, plus the contract):** members of this workspace who hold the
approver or owner role (`approver`, `tenant_owner`, `workspace_admin`; see Q3 in `README.md` for which of these count as
"owner"), **minus the signed-in user (the submitter), minus the author of this version** (`created_by_ref` of the saved
version, when it is a person). The picker never offers the submitter: not as a disabled row, not hidden-then-shown; the
rows are absent. The note "You can't pick yourself or the person who wrote this version." explains why. The server is the
authority: if it still refuses, the `403` copy below is shown.

| Item    | Spec                                                                                                                                                                                                                                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Control | `RadioGroup`, one reviewer (I-3: a named reviewer per I3-D3, which is **pending**). The contract allows up to five; I-3 sends one. Row label: display name, then " · Approver" or " · Owner" (text role). A member with no `display_name` shows "Member (no name)" and their role. |
| Default | Nothing selected; if exactly one eligible person, they are listed but still need to be chosen (a deliberate choice, no auto-pick).                                                                                                                                                 |
| Button  | "Send to reviewer" is disabled until a reviewer is chosen.                                                                                                                                                                                                                         |
| Success | Dialog closes; focus returns to the editor h1; status banner "Sent to {name} for approval." The item becomes Waiting for approval.                                                                                                                                                 |

#### States of the picker

| State                                       | What the user sees                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**                                 | "Loading reviewers..." with two skeleton radio rows. "Send to reviewer" disabled.                                                                                                                                                                                                                                                                                                                                    |
| **Success**                                 | The radio list.                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Empty (a): you are the only member**      | Heading "You can't send this for approval yet." Body: "You're the only person in this workspace, and you can't approve your own post. A post needs a second person to approve it. Your draft is saved. Members are added by a workspace admin; once someone with the Approver or Owner role has joined, come back and send it." Only button: "Close". (I3-D18: a one-member workspace cannot complete an approval.)  |
| **Empty (b): other members, none eligible** | Heading "No one else can approve this yet." Body: "The other people here are not approvers, or they wrote this version. Reviewers need the Approver or Owner role, and can't be the person who wrote the version. Ask a workspace admin to give someone that role. Your draft is saved." Button "Close".                                                                                                             |
| **Error**                                   | Loading members fails: Error panel in the dialog with "Try again". Send fails: alert at the top of the dialog, selection kept. `409 conflict` (a request is already pending for this version): "This version is already waiting for approval." `403 forbidden`: "That person can't approve this post. Choose someone else who didn't write or send it, and who is an approver or owner." `422`: "Choose a reviewer." |
| **Offline**                                 | Offline copy in the dialog; selection kept; "Try again". The editor behind keeps the caption.                                                                                                                                                                                                                                                                                                                        |

Whether (a) or (b) applies is decided by counting eligible members versus all members: (a) when the workspace has one
member (the user); (b) otherwise.

## 5d. Editor and list states

| State       | Editor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading** | Existing item: skeleton of the caption area and "Loading your post..." (status). New post: no loading.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Success** | Editor as above.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Empty**   | New post: empty caption, counter "0 / 2,200", "Write your caption. Save it to keep it."                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Error**   | Fetch fails: Error panel in place of the editor with "Try again". Save fails: form banner above the caption, text kept. `409 version_changed` (the item changed since it was opened: a stale `If-Match`): banner "This post was changed by someone else after you opened it. Nothing was saved. Your text is still here." with "Load their version" (after "This replaces what you typed. Continue?") and "Keep editing". `not_found`: "We can't find that post. It may have been removed, or you may not have access to it." Link "Back to My posts". |
| **Offline** | Fetch: Offline panel. Save or send: form banner with the Offline copy; caption kept; "Try again" resubmits with the same `Idempotency-Key`.                                                                                                                                                                                                                                                                                                                                                                                                            |

## Accessibility notes

- The caption is one labelled `textarea`; the counter is linked as its description but is **not** a live region on every
  keystroke. A separate polite live region announces only: "200 characters left", "Limit reached", "Over by {k} characters".
- Over-limit and disabled-button reasons are in text that the button's `aria-describedby` points to (a disabled button
  explains itself).
- Platform checkboxes are a `fieldset` with `legend` "Post to". Zero ticked: "Choose at least one place to post."
- The picker is a modal `Dialog` with `aria-labelledby`; focus lands on the first radio (or "Close" in the empty states);
  Escape and the Cancel button close it; focus returns to "Send for approval".
- Radio rows are at least 44 px tall at 375. Pinned buttons at 375 stack: "Send for approval" primary, "Save draft" secondary,
  both full width, and the form has matching bottom padding.
- Axe target: zero violations at both breakpoints in My posts, the editor, and both empty states of the picker.
