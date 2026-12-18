# Screen group 9 (M3): Add a website, ingestion status, and review AI-extracted profile fields

**Builds:** P-15a (add a URL, ingestion status), P-12a (review extracted fields with source and needs-confirmation markers).
**Acceptance:** S02.6 (private and metadata addresses refused, error in plain words), S02.1 (every field has provenance,
shown), S02.4 (a field with no source is marked needs-confirmation), S02.2 (an edit creates a version); FR-010, FR-011,
FR-012, FR-014, FR-016.
**Depends on:** BE-013a (`createKnowledgeSource`, `listKnowledgeSources`, `getKnowledgeSource`, `reingestKnowledgeSource`,
`deleteKnowledgeSource`); the extraction trigger and any extra optional profile fields are **subject to I3-D12b / C-I3b**
(pending). The first-run milestone placement (G-FE-21) is also I3-D12b. Everything about how extraction **starts** below is
marked and may change; the review screen does not.

URL only in I-3: file upload (BE-014) is out of I-3, so there is no file control. Social-profile scraping is not allowed
(journey (a) step 3) and nothing here offers it.

Routes: `/brand/website` (add and status), `/brand` (the profile screen of `03-brand-profile.md`, extended with markers).

## 9a. Add a website (`/brand/website`)

```
DESKTOP                                         375 x 812
+---------------------------------------+     +---------------------+
| Your website                          |     | < Brand profile     |
| BrandPilot reads the public pages of  |     | Your website        |
| your website and suggests brand       |     | BrandPilot reads... |
| profile fields. You review and confirm|     | Website address     |
| every suggestion.                     |     | [https://_________] |
|                                       |     | [  Add website   ]  |
| Website address                       |     |                     |
| [https://_______________] [Add website]|    | Your websites       |
|                                       |     | example.com         |
| YOUR WEBSITES                         |     | Read 17 Dec, 2:05pm |
| example.com                           |     | 12 sections saved   |
|  Read · 12 sections · 17 Dec 2:05 pm  |     | [Read again][Remove]|
|  [Read again] [Remove]                |     +---------------------+
|  [Suggest profile fields]  (I3-D12b)  |
+---------------------------------------+
```

| Item      | Spec                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Field     | Label "Website address". `type="url"`, `inputmode="url"`, `autocomplete="url"`, max 2,048 characters. Help: "Use the address of a public page, for example https://yourbusiness.in. BrandPilot only reads public websites." Accepts a bare "yourbusiness.in" and adds "https://" before sending; production accepts https only (contract), so an "http://" address is rejected with "Use an address that starts with https://." |
| Button    | "Add website". Sends `kind: url`.                                                                                                                                                                                                                                                                                                                                                                                               |
| Limit     | One site per row; more than one allowed. No count limit is invented here.                                                                                                                                                                                                                                                                                                                                                       |
| After add | The row appears at once as "Waiting to start".                                                                                                                                                                                                                                                                                                                                                                                  |

### Status words (the `KnowledgeSource.status` values)

| Status         | Words in the row                                                                                                                                                                                          | Actions                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `pending`      | "Waiting to start"                                                                                                                                                                                        | none                                                           |
| `fetching`     | "Reading your website..." with an indeterminate bar                                                                                                                                                       | none                                                           |
| `indexed`      | "Read {date and time}. {chunk_count} sections saved."                                                                                                                                                     | "Read again", "Remove", and (I3-D12b) "Suggest profile fields" |
| `failed`       | "We couldn't read this website." plus the server's user-safe `failure_reason` if present, else "The site may be down, or it may not allow reading."                                                       | "Try again" (re-read), "Remove"                                |
| `blocked_ssrf` | "This address can't be used. BrandPilot only reads public websites, not private or internal addresses. Check the address, or fill in your brand profile by hand." (S02.6.) The word "SSRF" never appears. | "Remove" ; link "Fill in my profile by hand"                   |
| `deleting`     | "Removing..."                                                                                                                                                                                             | none                                                           |

If the site's `robots.txt` blocks reading (BE-013a), the row says "This website asks automated tools not to read it, so
BrandPilot didn't. You can fill in your brand profile by hand." (shown when the failure reason says so; wording of that
reason is BE-013a's, Q11 in `README.md`).
Redirected addresses that end on a refused address show the same text as `blocked_ssrf`.

Status updates by polling `listKnowledgeSources` (or `getKnowledgeSource`) every 3 s while any row is `pending` or `fetching`;
polling stops when every row is in a final status. A row stuck in `fetching` for 2 minutes adds
"This is taking longer than usual. You can leave this page; the status will be here when you come back."

"Read again" and "Remove" are **optional, beyond the story** (P-15a requires add and status only); build them only if the delivery lead agrees. "Remove" opens a confirmation `Dialog`: "Remove {host}? BrandPilot will delete what it read from this website. Brand
profile versions already saved are not changed." Buttons "Remove website" and "Cancel" (default). It deletes data, so it is
confirmed.

### Five states (9a)

| State       | What the user sees                                                                                                                                                                                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | "Loading your websites..." and two skeleton rows.                                                                                                                                                                                                                                                                             |
| **Success** | Rows with status words.                                                                                                                                                                                                                                                                                                       |
| **Empty**   | "No websites added yet. Add your website and BrandPilot will suggest brand profile fields from it. You can also fill them in yourself." The form is the main element.                                                                                                                                                         |
| **Error**   | List fails: Error panel with "Try again". Add fails: banner above the field, address kept; `validation_failed`: "Enter a full web address, like https://yourbusiness.in."; if the API refuses a duplicate address (per BE-013a): "This website is already added." ; `forbidden`: "You don't have permission to add websites." |
| **Offline** | List: Offline panel. Add: banner with the Offline copy; the address kept; "Try again". Polling that goes offline shows a row-level "You're offline. Status may be out of date." and resumes on reconnect.                                                                                                                     |

## 9b. Suggested fields (extraction) and the review screen

**Trigger: subject to I3-D12b.** Assumed shape for layout only: from an `indexed` website the user presses "Suggest profile
fields", a job runs (progress as in `07-generate-drafts.md`: "Reading your website and writing suggestions...", same five
states and failure copy pattern: "Suggestions didn't finish. Nothing was saved to your profile. Try again, or fill in the
profile by hand."), and when it succeeds the user lands on `/brand` in **review mode** (the suggestions are a new profile
version created by the system, `created_by_kind: system`, which the user confirms and edits; Q12 in `README.md`).

### Review mode on `/brand`

The same seven-field form as `03-brand-profile.md`, with a **source line** under each field and a **summary** at the top.

```
DESKTOP                                         375 x 812
+---------------------------------------+     +---------------------+
| Brand profile · review suggestions    |     | Brand profile       |
| (i) BrandPilot suggested these from   |     | Review suggestions  |
| example.com. 3 fields need your       |     | 3 fields need your  |
| confirmation.                         |     | confirmation.       |
|                                       |     |                     |
| Business name                         |     | Business name       |
| [Zen Studios_____________________]   |     | [Zen Studios____]   |
| From your website (example.com)       |     | From your website   |
| [Show where this came from v]         |     | (example.com)       |
|                                       |     |                     |
| Tone of voice                         |     | Tone of voice       |
| [Warm and plain___________________]   |     | [Warm and plain_]   |
| ! Needs confirmation  Suggested by AI |     | ! Needs confirmation|
| [Mark as correct]                     |     | Suggested by AI     |
|                                       |     | [Mark as correct]   |
| ...                                   |     |  ...                |
| [Save profile]                        |     | [ Save profile ]    |
+---------------------------------------+     +---------------------+
```

### Source and marker rules (from `FieldProvenance`)

| Provenance                                                        | Line under the field                                                                                                                                                                           | Marker                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `user_typed`, `edited_by_human: true`                             | "Typed by you."                                                                                                                                                                                | none                                                 |
| `extracted_from_url` with a `source_ref` host, not yet edited     | "From your website ({host})." and a "Show where this came from" disclosure: "BrandPilot took this from {host}." (the contract carries the host or knowledge source id, not the page text; Q12) | none; the field is shown as a suggestion (see below) |
| `ai_suggested`, or any extracted field with **no source** (S02.4) | "Suggested by AI. No source found."                                                                                                                                                            | **Needs confirmation**                               |
| `default`                                                         | "Starting value."                                                                                                                                                                              | none                                                 |
| any, after the user edits                                         | "Edited by you."                                                                                                                                                                               | none                                                 |

- **Needs confirmation** is an icon plus the words "Needs confirmation", a left border, and `aria-describedby` text; never colour
  alone. A field with no source is **not presented as a fact**: its line says "Suggested by AI. No source found. Check it before
  you rely on it." (FR-011.)
- The control under a marked field: button **"Mark as correct"** (sets that field's provenance to confirmed by the user,
  `edited_by_human: true`) , and the user can edit the text instead (which also confirms it). Marking is by field; there is
  **no "confirm all"** button in I-3 (a one-tap confirm-everything defeats the review; owner taste-check item T3).
- The summary at the top counts fields that need confirmation and updates as they are confirmed: "3 fields need your
  confirmation." -> "All fields are confirmed." (live region, polite).
- **Confidence.** `confidence` (0 to 1) is **not shown as a number or a bar**. Numbers invite false trust. Fields below a
  threshold that C-I3b/AI-004a sets are shown as Needs confirmation; the threshold is theirs.
- **Save** is the same explicit "Save profile" and creates a new version (S02.2). Saving with unconfirmed fields is allowed and
  keeps their markers; the banner after saving says "Saved as version {n}. {k} fields still need your confirmation." No field
  is silently promoted to a fact by saving.
- Optional extra fields added by I3-D12b appear in the same pattern; this spec does not name them.
- Instruction-like text found in a page (S02.5) never reaches this screen as an instruction; if the platform flags a source,
  the row in 9a shows "Some text on this page looked like an instruction to BrandPilot and was ignored." (only if a flag is
  exposed by the API; Q11).

### Five states (review mode)

| State       | What the user sees                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading** | "Loading suggestions..." skeleton of the fields with their source lines; Save disabled.                                                                                                                                  |
| **Success** | The form with source lines and markers.                                                                                                                                                                                  |
| **Empty**   | Extraction finished but suggested nothing: "BrandPilot didn't find anything it could use on this website. Fill in your brand profile by hand, or add another website." Buttons "Fill in by hand", "Add another website". |
| **Error**   | Fetching the version fails: Error panel. Extraction failed: copy above. Save fails: form banner (as `03-brand-profile.md`); stale save: the same `409 version_changed` copy as `03-brand-profile.md`.                    |
| **Offline** | Fetch: Offline panel. Save: banner with the Offline copy; edits and confirmations kept.                                                                                                                                  |

## Accessibility notes

- Each source line and marker is in the field's `aria-describedby`, so a screen reader hears "Tone of voice, edit text, Needs
  confirmation, Suggested by AI. No source found." when the field gains focus.
- "Mark as correct" has the accessible name "Mark {field label} as correct"; after activation focus stays on the field and a
  polite message says "{field label} confirmed. {n} fields still need confirmation."
- "Show where this came from" is a disclosure button with `aria-expanded`.
- Ingestion status text is not colour; each row's status word is the first text in the row.
- Remove confirmation is a modal `Dialog`; Cancel is the default focus.
- Axe target: zero violations at both breakpoints for 9a and review mode in all five states, including every marker.
