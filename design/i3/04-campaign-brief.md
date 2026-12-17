# Screen group 4: Campaigns list and campaign brief form (M1)

**Builds:** C-07a (the brief form), C-02a (states), P-07 (workspace). **Acceptance:** brief fields captured and saved; five
states; FR-020 (a campaign has a goal, audience, offers and dates). The brief is stored; AI plan generation is M2
(`07-generate-drafts.md` adds a button to this same screen).
Data: `listCampaigns`, `createCampaign`, `getCampaign`, `updateCampaign`.

Routes: `/campaigns` (list), `/campaigns/new`, `/campaigns/:id` (edit brief).

## Fields

Contract (`CampaignCreate`): `name` (required, 1 to 120), `goal` (500), `audience` (500), `offers_text` (1,000), `starts_on`,
`ends_on` (dates). The backlog names four fields (goal, audience, offers, dates); the contract also requires a name, so
the form has a name field. See open question Q4 in `README.md`.

| Field         | Label         | Help text                                                                                                | Control                         | Rule                                                                                        |
| ------------- | ------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------- |
| `name`        | Campaign name | "A short name for your own reference, for example Diwali offers."                                        | `TextField`                     | Required. 120 characters; counter shown from 100.                                           |
| `goal`        | Goal          | "What this campaign should achieve."                                                                     | `TextArea`, 3 rows              | Optional, 500; counter shown from 400.                                                      |
| `audience`    | Audience      | "Who this campaign is for."                                                                              | `TextArea`, 3 rows              | Optional, 500.                                                                              |
| `offers_text` | Offers        | "Any offer, written exactly as you want it stated: what it is, the price or discount, and when it ends." | `TextArea`, 4 rows              | Optional, 1,000.                                                                            |
| `starts_on`   | Start date    | none                                                                                                     | `DateField` (native date input) | Optional.                                                                                   |
| `ends_on`     | End date      | none                                                                                                     | `DateField`                     | Optional. Must not be before the start date: "The end date can't be before the start date." |

The form does **not** claim offers are checked: the contract notes that offers must be on an approved claims list or are
blocked, but the claims check is not in I-3. So no copy says "we'll check your offer".
Dates have no time or timezone input; they are calendar dates in the workspace's timezone.
Status (`draft`, `active`, ...) is not shown in I-3; a new campaign is a draft.

## Layout

```
DESKTOP  /campaigns/:id                            375 x 812
+---------------------------------------+       +---------------------+
| < Campaigns                           |       | < Campaigns         |
| Diwali offers                         |       | Diwali offers       |
|                                       |       | Saved 17 Dec 2:05pm |
| Campaign name [____________________]  |       | Campaign name       |
| Goal          [____________________]  |       | [_______________]   |
| Audience      [____________________]  |       | Goal ...            |
| Offers        [____________________]  |       | Audience ...        |
| Start date [dd/mm/yyyy] End date [..] |       | Offers ...          |
|                                       |       | Start date [____]   |
| [Save brief]  [Cancel]                |       | End date   [____]   |
|                                       |       |                     |
| (M2) Generate drafts section          |       | (M2) Generate drafts|
+---------------------------------------+       +---------------------+
                                                | [   Save brief   ]  | pinned
                                                +---------------------+
```

Desktop: form max 640 px, the two dates side by side. 375: one column, dates stacked, Save pinned above the tab bar.

## Campaigns list (`/campaigns`)

`ListRow` per campaign: name, dates "17 Dec to 31 Dec 2026" (or "No dates"), a text status chip ("Draft"), arrow link.
Header action "New campaign". Sorted by newest. At 375 the action is a full-width button above the list.

| State       | List                                                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | "Loading campaigns..." plus three skeleton rows.                                                                                 |
| **Success** | Rows.                                                                                                                            |
| **Empty**   | "No campaigns yet. A campaign brief says what a set of posts is for, who it is for, and its dates." Button "Add campaign brief". |
| **Error**   | Error panel with "Try again".                                                                                                    |
| **Offline** | Offline panel.                                                                                                                   |

## Form behaviour

- Explicit "Save brief" (create or update). First save of a new campaign navigates to `/campaigns/:id` and shows the
  status banner "Brief saved." Later saves show "Saved at {time}." and the updated-time line under the h1.
- A `viewer` sees the brief read-only with no Save button.
- Stale save (`409 version_changed` on the item's `If-Match` version): "This brief was changed by someone else after you opened it. Nothing was
  saved. Your text is still here." Buttons "Load their version", "Keep editing" (same pattern as the brand profile).
- Unsaved-changes prompt as in `00-shared.md`.
- "Cancel" returns to the list (with the unsaved prompt if needed).
- No delete or archive in I-3 (no story builds it).

## Five states (the form)

| State       | What the user sees                                                                                                                                                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | Existing campaign: skeleton of the fields, "Loading campaign..." (status). New campaign: no loading, the form is ready.                                                                                                                                                                                       |
| **Success** | Form filled; Save disabled until a change; after save, the saved banner.                                                                                                                                                                                                                                      |
| **Empty**   | `/campaigns/new`: all fields blank, line "Only the name is required. You can add the rest later."                                                                                                                                                                                                             |
| **Error**   | Fetch fails: Error panel in place of the form. Save fails: form banner, form stays. `validation_failed`: under each field. `not_found` (campaign gone or another workspace's id): "We can't find that campaign. It may have been removed, or you may not have access to it." with a link "Back to campaigns". |
| **Offline** | Fetch: Offline panel. Save: form banner with the Offline copy; typed values kept; "Try again".                                                                                                                                                                                                                |

## Accessibility notes

- Date fields use native `type="date"` for keyboard and screen-reader support on every platform; the visible label includes
  the format expectation in help text ("Use the date picker, or type day, month, year."). Display of the saved date in text
  elsewhere is "17 Dec 2026".
- The end-before-start error is attached to the end date field (`aria-describedby`, `aria-invalid`) and raised on blur
  and on save, not per keystroke.
- Counters announce only at 90% and at the limit.
- Pinned Save at 375 and `00-shared.md` section 5 apply. Axe target: zero violations at both breakpoints, all five states.
