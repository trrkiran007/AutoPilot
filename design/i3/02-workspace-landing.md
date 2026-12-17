# Screen group 2: Workspace landing (Home)

**Builds:** P-02 (shell, guard, 404/500 pages), P-07 (workspace from `getMe`, workspace-scoped queries), C-02a (states).
**Acceptance:** Q-I3-4 (query keys carry the workspace; logout clears caches), FR-009. Read-only screen: it shows where
the user is and the one thing to do next.

Route: `/` (after sign-in). Data: `getMe` (user, memberships), then in parallel `listBrands` / `getCurrentBrandProfile`,
`listCampaigns`, `listContentItems`, `listApprovalRequests`, `listMembers` (M1), `listPauses` (M2). Each block loads on
its own `ResourceState`, so one slow call does not blank the page.

## Layout

```
DESKTOP (inside AppShell)                      375 x 812
+--------------------------------------+     +---------------------+
| Home                                 |     | ZenStudios     [...]|
| ZenStudios · You are an Editor       |     +---------------------+
| [Draft only] BrandPilot does not post|     | Home                |
| to Instagram or Facebook yet.        |     | ZenStudios          |
|                                      |     | You are an Editor   |
| [pause banner, M2]                   |     | [Draft only]        |
|                                      |     | [pause banner]      |
| NEXT STEP                            |     | Next step           |
| +----------------------------------+ |     | +-----------------+ |
| | Create your brand profile        | |     | | Create your     | |
| | Tell BrandPilot about ...        | |     | | brand profile   | |
| | [Create brand profile]           | |     | | [Create ...]    | |
| +----------------------------------+ |     | +-----------------+ |
|                                      |     | Your workspace      |
| YOUR WORKSPACE                       |     | Brand profile  v2   |
| Brand profile     Version 2   [Open] |     | Campaigns       1   |
| Campaigns         1           [Open] |     | My posts        3   |
| My posts          3 (1 waiting)[Open]|     | Waiting for me  2   |
| Waiting for my approval  2    [Open] |     | Members         2   |
| Members           2                  |     +---------------------+
+--------------------------------------+     |Home Posts Appr. More|
                                             +---------------------+
```

## Components

`PageHeader`, `Chip` ("Draft only", role label), `Banner` (pause, M2; see `08-pause.md`), a "Next step" card (heading,
one sentence, one `Button`), a definition list for "Your workspace" (each row a link), `ResourceState` per block.

## Content rules

- **Header lines.** "{Workspace name}" and "You are {an Editor | an Approver | an Owner | an Admin | a Viewer}" from the
  membership `role` (`editor`, `approver`, `tenant_owner` = Owner, `workspace_admin` = Admin, `viewer`).
- **Mode line.** Chip **Draft only** and the sentence "Nothing is posted or sent unless you press the button.
  BrandPilot does not post to Instagram or Facebook yet." (functional: says what it is and what is not built.)
- **One next step**, chosen by the first rule that is true; the card is replaced by "You're up to date." when none is:

| Order | Condition                                                   | Card                                                                                          | Button                      |
| ----- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------- |
| 1     | Role can approve and has approval requests waiting for them | "{n} post(s) waiting for your approval" / "Read each one and approve it, or leave it."        | "Review posts" to Approvals |
| 2     | No brand profile                                            | "Create your brand profile" / "BrandPilot uses it to know your business, audience and tone."  | "Create brand profile"      |
| 3     | No campaign                                                 | "Add a campaign brief" / "A brief says what a campaign is for, who it is for, and its dates." | "Add campaign brief"        |
| 4     | No posts                                                    | "Write your first post" / "Write a caption and send it to a teammate for approval."           | "Write a post"              |
| 5     | Has a draft not sent                                        | "{n} draft(s) not sent yet"                                                                   | "Open My posts"             |
| 6     | Otherwise                                                   | "You're up to date." / "No posts are waiting."                                                | none                        |

Rule 1 sits first so an approver on a phone sees the decision, not set-up work (journey (b), step 5).

- **Workspace block counts** are plain numbers with a link; "waiting" counts are text, not colour.
- **One-member workspace** (M1, I3-D18): when `listMembers` returns only the signed-in user, a `Banner` (status) shows
  "You're the only person in this workspace. A post needs a second person to approve it, and you can't approve your own
  post. Members are added by a workspace admin." Button: none in I-3 (there is no add-member screen; see open question
  Q5 in `README.md`).
- **Workspace choice.** I-3 is "one workspace" (I3-D1 journey). If `memberships` has more than one workspace, show a
  plain list "Choose a workspace" (radio list, "Continue") before Home and remember the choice; every query key carries
  the workspace (P-07). This is an edge case, not a designed switcher.

## Five states

| State       | What the user sees                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | Header skeleton; "Loading your workspace..." until `getMe` returns; each block below shows its own "Loading..." skeleton.                                                                                                                                                                                                                                                                                                                      |
| **Success** | As in the layout.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Empty**   | A new workspace: no brand, no campaign, no posts, no pending approvals. The "Your workspace" list shows "Not set up" against Brand profile and "0" elsewhere, and the Next step card is rule 2. This is the normal first-visit state, not an error.                                                                                                                                                                                            |
| **Error**   | If `getMe` fails: the whole page is the Error panel (nothing else can be shown). If only one block fails: that block shows the Error panel with "Try again" and the rest stays. 401 goes to sign-in (see `01-sign-in.md`). `not_found` for a workspace the user cannot access: "We can't find that workspace. It may have been removed, or you may not have access to it." Button "Choose another workspace" if there is one, else "Sign out". |
| **Offline** | Typed offline error on `getMe`: whole-page Offline panel. On a block: that block shows the Offline copy; other blocks keep what they have.                                                                                                                                                                                                                                                                                                     |

## Accessibility notes

- h1 "Home"; the workspace name is a paragraph, not a second heading level jump. Next step card heading is h2; "Your
  workspace" is h2.
- The workspace list is a `dl` or a list of links with the count inside the link's accessible name ("Campaigns, 1").
- The pause banner is `role="status"` and sits before the Next step card in reading order.
- Counts on the Approvals tab are in the tab's accessible name ("Approvals, 2 waiting").
- Axe target: zero violations, desktop and 375 px, in Loading, Success, Empty, Error, Offline.
