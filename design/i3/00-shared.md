# I-3 shared screen rules

Story UX-I3. Applies to every spec in `design/i3/`. Functional styling only: no colours, type scale, spacing
scale or brand (gap G-FE-18 is open). Where a spec says "emphasis", the builder uses the default
shadcn/ui variant; the visual pass comes later and must not need a spec change.

**Status:** Proposed for owner taste-check. Nothing here changes a decision or the contract.

## 1. Existing code to reuse

`apps/web/src/ui/` does not exist yet. The only web code is the API client in `apps/web/src/app/api/`
(`ApiError` with `code`, `category`, `retryable`, `retry_after_seconds`, `correlation_id`, `details`).
So the primitives below are **new**, built on shadcn/ui defaults (decided stack, D-013), owned by the
story named in brackets. A story must not invent a second version of one.

| Primitive (proposed name)                                       | Used for                                        | Built by                                 |
| --------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------- |
| `ResourceState`                                                 | The five states around any fetched region       | C-02a                                    |
| `AppShell` (top bar, side nav, bottom tab bar)                  | Layout of every signed-in screen                | P-02                                     |
| `PageHeader` (h1, optional back link, optional action)          | Every screen                                    | P-02                                     |
| `Banner` (`status` or `alert`)                                  | Pause banner, form-level errors, offline notice | C-02a                                    |
| `TextField`, `TextArea`, `ListField`, `DateField`, `RadioGroup` | Forms                                           | first story that needs one; reused after |
| `CharacterCounter`                                              | Caption, reason fields                          | C-11s                                    |
| `Dialog` (desktop) / `Sheet` (375 px)                           | Reviewer picker, pause, resume, confirm remove  | first story that needs one               |
| `Chip`                                                          | Status and "AI drafted" labels                  | C-11s                                    |
| `ProgressBar`                                                   | Generation and ingestion progress               | C-11g                                    |
| `ListRow`                                                       | My posts, approvals, sources                    | C-11s                                    |

## 2. Breakpoints and shell

Two layouts only. "Desktop" is 1024 px and wider; "375" is 320 to 767 px, designed at 375×812. 768 to 1023 px
uses the 375 layout with a wider content column (no third layout in I-3).

```
DESKTOP (>=1024)                          375 x 812
+--------------------------------------+  +---------------------+
| BrandPilot   Workspace: ZenStudios   |  | ZenStudios     [...]|  top bar, 56 px
|                          Kiran (menu)|  +---------------------+
+-------+------------------------------+  | [banner if any]     |
| Home  |  h1                          |  | h1                  |
| Brand |  content, max width 960      |  | content, one column |
| Camp. |                              |  |                     |
| Posts |                              |  |                     |
| Appr. |                              |  +---------------------+
| Pause |                              |  |Home Posts Appr. More|  bottom tabs, 56 px
+-------+------------------------------+  +---------------------+
```

- Nav items (all roles see all items they can open; an item the role cannot use is absent, not disabled):
  **Home**, **Brand**, **Campaigns**, **My posts**, **Approvals**, **Pause** (M2, permitted roles only).
- 375 bottom tabs: Home, My posts, Approvals, More. **More** holds Brand, Campaigns, Pause, Sign out.
  The Approvals tab shows a count of items waiting for the user (text number, not colour alone).
- Content is one column at 375. No horizontal scroll at 320 px width (WCAG reflow). Text may wrap anywhere.
- Touch targets are at least 44×44 px at 375. Primary action on a form or decision screen is a full-width
  button, pinned to the bottom of the viewport above the tab bar, so it is reachable at 812 px height
  however long the content.
- Mode label: the chip **Draft only** appears in the Home header line and in the post editor header (see the label
  note in section 6). I-3 posts nothing to any platform.

## 3. The five states

Every region that loads data, and every form that saves, has these five states. `ResourceState` (C-02a)
renders them; screens supply only the Success content, the Empty copy and the retry function.

| State       | Rule                                                                                                                                                                                                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading** | Shown if the request takes longer than 300 ms (proposed), so fast loads do not flash. Text "Loading {thing}..." in a `role="status"` region, plus a skeleton of the Success layout (same height, so nothing jumps). `aria-busy="true"` on the region. After 10 s add "This is taking longer than usual." Never a bare spinner. |
| **Success** | The content. Focus is not moved on load, except on route change (below).                                                                                                                                                                                                                                                       |
| **Empty**   | The request succeeded and there is nothing. Says what is missing, in one sentence, and offers the one action that fixes it. Never blank. Empty is not an error and has no error styling.                                                                                                                                       |
| **Error**   | The request got an HTTP response that is an error, or a response the client could not read. Shows the server's user-safe `message`, a "Try again" button only if `retryable` is true, and a small "Reference: {first 8 characters of correlation_id}" line. Never shows `code` names, status numbers or stack text.            |
| **Offline** | **Only** the typed offline error of owner ruling I3-D9 (S-I3n, raised by P-NET): a genuine transport failure. An HTTP 4xx or 5xx, a validation failure and an intentional cancel are **never** Offline.                                                                                                                        |

Offline copy (identical on every screen, so people learn it):

> **You're offline.** BrandPilot can't reach the internet from this device. Nothing was sent or saved.
> Check your connection, then try again. **[Try again]**

Error copy for the common categories (a screen may override with a more specific line, never with a vaguer one):

| Cause                                                           | Copy                                                                                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `unauthenticated`, `token_expired` (401)                        | Redirect to sign-in with the banner "Your session ended. Sign in again to continue." The screen the user was on is the return target. |
| `csrf_failed`                                                   | "Your session changed. Reload the page and try again." Button "Reload".                                                               |
| `forbidden` (403), no screen-specific copy                      | "You don't have permission to do this."                                                                                               |
| `not_found` (404; also what another workspace's id returns)     | "We can't find that. It may have been removed, or you may not have access to it." One sentence for both, so it does not reveal which. |
| `rate_limited`                                                  | "Too many tries. Wait {retry_after_seconds} seconds, then try again." If no seconds are given: "Wait a minute, then try again."       |
| `internal_error`, `unavailable`, other 5xx, unreadable response | "Something went wrong on our side. Try again in a moment."                                                                            |
| `validation_failed`                                             | Field-level (below). The form-level line is "Fix the {n} highlighted fields."                                                         |

### Form variant (screens that edit and save)

A form is never replaced by an error or offline panel after a failed save, so typed text is never lost.

- Initial fetch (existing record) uses the five states above around the whole form.
- A failed **save** shows a `Banner` (`role="alert"`) at the top of the form, and focus moves to it. Copy is the
  Offline or Error copy above. The Save button stays enabled for retry. Field values stay as typed.
- Saving: the button label changes to "Saving..." and is disabled; `aria-busy` on the form; inputs stay readable.
- Field errors: text under the field, linked with `aria-describedby`, prefixed "Error:" for screen readers, with an
  icon; not colour alone. The form-level banner lists them as links that move focus to each field.
- Unsaved changes: leaving the screen (route change or tab close) asks "You have changes that are not saved. Leave
  without saving?" with "Stay" (default) and "Leave".
- Mutating calls send an `Idempotency-Key` created once per user action and reused on retry.

## 4. Copy rules

- Functional. Say what a thing is and what pressing the button does. No slogans, no exclamation marks, no
  "Oops", no "AI magic".
- Verb on every button says the result: "Save profile", "Send for approval", "Approve this version".
- Plain words for refusals: what happened, what did not happen, what the person can do next.
- Never "Autopilot". Never show codes (`403`, `version_changed`) or the word "SSRF".
- Dates and times: tenant timezone, "17 Dec 2026, 2:05 pm". Dates without time: "17 Dec 2026".
- Numbers: "2,200" with the separator.
- "AI" is named wherever AI wrote or suggested something: the chip **AI drafted** or the line "Suggested by AI".
- Autonomy labels (`docs/01-discovery/ux/autonomy-and-trust-ux.md` section 1, proposed there; `CLAUDE.md` itself does
  not define them): the workspace mode is shown as **Draft only**, promise "Nothing is posted or sent unless you
  press the button." In I-3 nothing can be posted at all, so the I-3 screens add: "BrandPilot does not post to
  Instagram or Facebook yet." The labels "Ask before posting" and "Post on its own within rules" are not shown in I-3
  (no autonomy settings screen). See open question Q2 in `README.md` about a conflict between two source documents.

## 5. Accessibility baseline (target: axe clean at desktop and 375 px; WCAG 2.2 AA)

- Landmarks: `header`, `nav` (label "Main"), `main`, one `h1` per screen. A "Skip to content" link is the first
  focusable element.
- Route change moves focus to the `h1` (`tabindex="-1"`) and sets the document title to "{Screen} - BrandPilot".
- Every control has a visible label (not placeholder-only). Help text is linked with `aria-describedby`.
- Keyboard: every action reachable by Tab/Shift+Tab, Enter and Space; dialogs trap focus, close on Escape, and return
  focus to the control that opened them; sheets at 375 behave the same as dialogs.
- Focus is always visible (default shadcn ring is acceptable; do not remove outlines).
- Contrast intent: text 4.5:1, large text and control boundaries 3:1, against their background. Status is never
  colour alone: each status has a text label, and each error has an icon and the word "Error".
- Live regions: Loading and progress use `role="status"` (polite). Form errors and refusals the user must notice use
  `role="alert"`. Counters announce only at thresholds, not per keystroke.
- Zoom and reflow: usable at 200% zoom and at 320 px width with no two-dimensional scroll.
- Motion: no animation required to understand state; progress bars may animate but honour `prefers-reduced-motion`.
- Language: `lang="en"`. Free-text fields set `lang` only if the user picks another language later (out of I-3).
- Hit area, spacing and pinned buttons as in section 2.

## 6. Test hooks (proposal for QA, bp-qa to confirm)

`ResourceState` puts `data-state="loading|success|empty|error|offline"` on its container, so Q-I3-4 can assert the
five states and that Offline appears only for the typed offline error. Buttons use their visible label as the
accessible name so Playwright can find them by role and name.

**Label note.** `docs/03-build-pack/wireframes/README.md` names the modes "Draft only", "Approve each post" and "Auto
within rules" (review X-07); `autonomy-and-trust-ux.md` names them "Draft only", "Ask before posting" and "Post on its
own within rules". Only "Draft only" is used in I-3, so the conflict does not block UX-I3. It needs a ruling before
the autonomy settings screen (outside I-3).
