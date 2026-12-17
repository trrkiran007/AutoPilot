# Screen group 3: Brand profile, create and edit (M1)

**Builds:** P-11a (screen), BE-011a (API), C-I3p (the contract that fixes each field's type and limits).
**Acceptance:** S02.2 (an edit creates a version), five states, FR-010, FR-012.
**Fields:** exactly the seven of owner ruling I3-D12a, no more: `name`, `story`, `audience`, `products`, `tone`,
`languages`, `prohibited_topics`. This screen adds no eighth field, no logo, no colours, no website field (the website
URL is a separate screen in M3, `09-website-and-extraction.md`).
**Limits:** every type, length limit and required/optional rule below is **per C-I3p** and is read from the contract
once it merges. Nothing on this page invents a number. Until then the screen shows no counter and no "required" mark for
a field; when C-I3p lands, the builder adds a counter wherever C-I3p sets a limit and marks required fields per
its ruling (see "When C-I3p lands").

Route: `/brand` (create when the workspace has no brand; edit otherwise). One brand per workspace in I-3 (P-11a: "single
brand, no list"). Data: `listBrands`, `createBrand`, `getCurrentBrandProfile`, `createBrandProfileVersion` (with
`If-Match` / ETag).

## Layout

```
DESKTOP                                         375 x 812
+----------------------------------+--------+   +---------------------+
| Brand profile                    | Version|   | Brand profile       |
| Tell BrandPilot about your       | 3      |   | Version 3 · saved   |
| business. Posts and drafts use   | Saved  |   | 17 Dec, 2:05 pm     |
| this.                            | 17 Dec |   |                     |
|                                  | 2:05pm |   | Business name       |
| Business name                    | by you |   | [_______________]   |
| [____________________________]   |        |   | Your story          |
| Your story                       |        |   | [_______________]   |
| [____________________________]   |        |   |  ...                |
|  ... (seven fields)              |        |   | Prohibited topics   |
|                                  |        |   | [Add] chips list    |
| Prohibited topics                |        |   |                     |
| [Add a topic] [Add]              |        |   +---------------------+
|  - politics        [Remove]      |        |   | [  Save profile  ]  | pinned
|                                  |        |   +---------------------+
| [Save profile]  [Discard changes]|        |   |Home Posts Appr. More|
+----------------------------------+--------+   +---------------------+
```

Desktop: form column max 640 px, plain side note (version, saved time, who saved) on the right at 220 px. 375: one
column; the side note becomes the line under the h1; Save is pinned above the tab bar.

## Fields

| Field (contract name) | Label                 | Help text                                                  | Control                                                                                                 | Type, limit, required |
| --------------------- | --------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------- |
| `name`                | Business name         | "The name customers know you by."                          | `TextField`                                                                                             | per C-I3p             |
| `story`               | Your story            | "What your business does and why, in a few sentences."     | `TextArea`, 4 rows, grows                                                                               | per C-I3p             |
| `audience`            | Who you sell to       | "The people you want to reach, in your own words."         | `TextArea`, 3 rows                                                                                      | per C-I3p             |
| `products`            | Products and services | "What you sell. Add one per row."                          | `ListField` (rows of text, "Add", "Remove") unless C-I3p types it as one block of text, then `TextArea` | per C-I3p             |
| `tone`                | Tone of voice         | "How your posts should sound, for example warm and plain." | `TextField` or `TextArea` per C-I3p                                                                     | per C-I3p             |
| `languages`           | Languages             | "The languages you post in."                               | `ListField` of choices or a multi-checkbox group, options per C-I3p                                     | per C-I3p             |
| `prohibited_topics`   | Topics to avoid       | "Subjects BrandPilot must never write about."              | `ListField` (one per row)                                                                               | per C-I3p             |

`ListField` is a plain list: an input with an "Add" button (Enter also adds) and a list below, each row with its text and a
"Remove {text}" button. No drag-reorder, no free-floating tag pills with an x only, so keyboard and screen-reader use
is trivial. Adding an empty row is refused with "Enter some text first."

Labels are the visible text above; the field names in the contract never appear on screen. No placeholder text carries
meaning.

**Provenance in M1.** Every field is typed by the user, so no source markers appear in M1 (FR-011's markers belong to
`09-website-and-extraction.md`). The save sends `field_provenance` as `user_typed` with `edited_by_human: true` for each
field the user typed, as the API (BE-011a: "provenance stored as sent") expects; the builder confirms the exact keys against
C-I3p. This is invisible to the user.

## Behaviour

- **Create vs edit.** If `listBrands` is empty the page title is "Create your brand profile" and the first save calls
  `createBrand` (name) then creates version 1. Otherwise the title is "Brand profile" and a save creates the next version
  (S02.2). The button reads "Create profile" first time, then "Save profile".
- **Save is explicit.** No autosave in I-3. "Save profile" is disabled until something changed. A successful save shows a
  `Banner` (status) "Saved as version {n}." and updates the version line. Versions are immutable; the screen says so: "Each
  save creates a new version."
- **Discard changes** resets to the last saved version, after "Discard your changes? This can't be undone." (Cancel default.)
- **Version history is not in I-3.** The side note shows the current version only; no history list, no restore (those
  operations exist in the contract but no I-3 story builds them). Flag in README Q8.
- **Stale save** (`If-Match` mismatch, `409 version_changed`): `Banner` (alert) "This profile was changed by someone else after you
  opened it. Nothing was saved. Your text is still here." Buttons: "Load their version" (replaces the form, after "This
  replaces what you typed. Continue?") and "Keep editing". Copy never names the other person unless the version record
  provides it.
- **Field errors** (`validation_failed`, `422`): shown under the field with the server's user-safe message; form banner
  "Fix the {n} highlighted fields." and focus on the first. A field the contract does not know is never sent, so "unrecognised
  field" is not a user-visible error.
- **Duplicate submit:** the Save button is disabled while saving; one `Idempotency-Key` per click, reused on retry.
- **Role.** Editors and above can save. A `viewer` sees the fields read-only with the line "You can view this profile but not
  change it." and no Save button.

## Five states

| State       | What the user sees                                                                                                                                                                                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | Title, then skeleton of seven fields; "Loading your brand profile..." (status). Save disabled.                                                                                                                                                                                                                             |
| **Success** | The form filled from `getCurrentBrandProfile`; Save disabled until a change.                                                                                                                                                                                                                                               |
| **Empty**   | No brand yet: the form is empty under "Create your brand profile" with the line "You haven't created one yet. Start with your business name; you can come back and finish the rest." Save is enabled once any field has text (per C-I3p's required rules, validation decides). This is the first-visit path, not an error. |
| **Error**   | Initial fetch fails: Error panel (section 3 of `00-shared.md`) in place of the form, "Try again". Save fails: form-variant banner, form stays. `403` on save: "You don't have permission to change the brand profile."                                                                                                     |
| **Offline** | Initial fetch: Offline panel in place of the form. Save: form banner with the Offline copy; typed text is kept; "Try again" resubmits with the same key.                                                                                                                                                                   |

## When C-I3p lands

The builder, with no UX change needed, adds: a `CharacterCounter` ("{n} / {limit}") under any field with a limit; the word
"(required)" after the label of required fields (not an asterisk alone); client-side checks that mirror the limit with the
message "{Label} must be {limit} characters or fewer. It is {n} now."; and option lists for `languages`. If C-I3p sets any
field to a structured type this spec does not expect (for example an object per product), stop and return to bp-ux.

## Accessibility notes

- One h1. Fields are in the DOM order shown; one `form` with an accessible name "Brand profile".
- Required, help and error text via `aria-describedby`; invalid fields have `aria-invalid="true"`.
- `ListField`: the list is a `ul` labelled by the field label; adding an item announces "Added {text}. {n} items." in a polite
  live region; removing announces "Removed {text}." and moves focus to the next row's Remove button, or the input if none.
- Pinned Save at 375 does not cover the last field: the form has bottom padding equal to the bar's height.
- Unsaved-changes prompt is a native-feeling `Dialog` with focus on "Stay".
- Axe target: zero violations at both breakpoints in all five states, and in the stale-save and field-error states.
