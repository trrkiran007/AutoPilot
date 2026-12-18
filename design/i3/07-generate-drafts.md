# Screen group 7 (M2): Generate drafts

**Builds:** C-11g. **Acceptance:** drafts appear in the editor after the job; `paused` and `quota_exceeded` shown in plain
words; five states; FR-020, FR-023; Q-I3-6 (each draft is a new version with `generated_by: agent`).
**Depends on C-I3a** (the generation operation, its `Job.kind`, and the typed `generation_failed`, `paused` and
`quota_exceeded` refusals). Operation names, request fields and error `details` are **per C-I3a**; this spec uses the
contract's existing `getJob` shape (`state`, `progress {done,total}`, `result`, `error`). If C-I3a differs, bp-ux updates
the copy, not the layout.

Not in the contract today: `generation_failed` is a documented FR-025 behaviour (after bounded retries an item is
`generation_failed`; a partial draft is never saved). C-I3a is expected to give it a typed error.

Lives on the campaign brief page (`04-campaign-brief.md`), as a section below the brief. It is never on a screen of its own.

## Layout

```
DESKTOP  (below the brief form)                 375 x 812
+---------------------------------------+     +---------------------+
| Generate drafts                       |     | Generate drafts     |
| BrandPilot writes drafts from this    |     | BrandPilot writes   |
| brief and your brand profile. You     |     | drafts from this    |
| review and edit every one. [AI drafted]|    | brief and your brand|
|                                       |     | profile. You review |
| Number of drafts  [3]   (per I3-D10)  |     | and edit every one. |
| [Generate drafts]                     |     | [ Generate drafts ] |
|                                       |     +---------------------+
| (while running)                       |
| Writing draft 2 of 3                  |
| [=========>        ]  2 / 3           |
| You can leave this page.              |
+---------------------------------------+
```

The "Number of drafts" control is shown only if I3-D10 and C-I3a let the user choose; otherwise the line "BrandPilot will
write {n} drafts." is plain text. (I3-D10 pending: a small plan, for example 3 items.)

## Preconditions (the button is disabled with a reason, not hidden)

| Missing                         | Line under the button                                            |
| ------------------------------- | ---------------------------------------------------------------- |
| Brief has unsaved changes       | "Save the brief first. Drafts are written from the saved brief." |
| No brand profile                | "Create your brand profile first. Drafts use it." with link.     |
| Role cannot generate (`viewer`) | "Your role can't generate drafts."                               |

## Flow and states

1. Press **Generate drafts**: send the request with an `Idempotency-Key`; on `202` get a job; show progress.
2. Poll `getJob` every 2 seconds for the first 30 seconds, then every 5; stop at a terminal state (`succeeded`, `failed`,
   `cancelled`); pause polling while the tab is hidden; resume on focus.
3. Success: list the new drafts, each opening in the editor (`05-draft-editor.md`) with the chip **AI drafted**.

| State                               | What the user sees                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Empty (before the first run)**    | The panel above with the button enabled. Line: "No drafts yet for this campaign."                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Loading (job queued or running)** | Region `role="status"`, button disabled and relabelled "Generating...". `queued`: "Waiting to start...". `running` with progress: "Writing draft {done+1} of {total}" and a `ProgressBar` (`aria-valuenow`, `aria-valuemax`, a text "{done} of {total} done"). `running` without progress: "Writing drafts..." (indeterminate bar). After 60 s: "Still working. You can leave this page. Finished drafts will be in My posts." (assumes drafts are saved as posts when each finishes; Q9 in `README.md`). |
| **Success (`succeeded`)**           | "{n} drafts are ready. Each one was written by AI and needs your review." A list of rows (first 80 characters, platforms, **AI drafted**, "Open"). Button "Generate more" is not offered in I-3 (one run per press; pressing "Generate drafts" again is allowed and says "This writes {n} new drafts.". Two runs are two sets). Focus moves to the success heading.                                                                                                                                       |
| **Error: `generation_failed`**      | `Banner` (`role="alert"`): "Drafting didn't finish. BrandPilot tried more than once and couldn't produce a draft that meets its checks. No partial draft was saved. You can try again, or write a post yourself." Buttons "Try again", "Write a post". If some drafts finished before the failure (`partially_succeeded`): "{k} of {n} drafts are ready. The rest didn't finish, and nothing half-written was saved." with the finished drafts listed and "Try again for the rest".                       |
| **Error: `paused` (`409`)**         | `Banner` (`role="alert"`): "AI drafting is paused for {this workspace                                                                                                                                                                                                                                                                                                                                                                                                                                     | this campaign}. Reason: "{reason}". Paused by {name}, {date}. You can still write, edit, send and approve posts yourself." Buttons: "Write a post"; and, to a role that may resume, "Resume drafting" (opens the resume dialog of `08-pause.md`). Button "Generate drafts" is disabled and keeps the explanation. No request leaves the browser to a model; the refusal is the server's. |
| **Error: `quota_exceeded`**         | `Banner` (`role="alert"`): "No drafts were written: this workspace has used its AI drafting allowance. You can still write, edit, send and approve posts yourself." If the error details carry a reset date: "The allowance renews on {date}." If not, the sentence is omitted. No claim about money or plans. (Other quota-like codes in the contract, `plan_limit_reached` and `budget_exhausted`, use the same copy until C-I3a decides they are distinct.)                                            |
| **Error: other**                    | Error panel from `00-shared.md` ("Something went wrong on our side. Try again in a moment." / `rate_limited` wait line). A failed poll of `getJob` that is a plain HTTP error shows the same banner with "Try again"; the job is not assumed to have failed.                                                                                                                                                                                                                                              |
| **Offline**                         | Starting: Offline copy in a banner, button re-enabled; nothing was started. During polling: "You're offline. Drafting may still be running. We'll check again when you're back." with "Check now"; polling resumes automatically on the browser's `online` event or on "Check now".                                                                                                                                                                                                                       |

The `paused` banner takes its reason, who paused and when from `listPauses` (see `08-pause.md`), or from the refusal's error
`details` if C-I3a provides them: **pending C-I3a**. If neither is available, the banner shows only "AI drafting is paused for {scope}."

## Autonomy labels on this screen

Everything the AI produces is labelled: the panel line "AI writes drafts. A person reviews and approves them." The chip
**AI drafted** is on every generated draft (list and editor). Mode chip **Draft only** stays on the page. The screen never
says that BrandPilot "posts" or "publishes".

## Accessibility notes

- The progress region is a polite live region updated at each change in `done`, not per poll; terminal states use
  `role="alert"` for failure refusals and `role="status"` for success.
- The `ProgressBar` has an accessible name "Drafting progress" and a text equivalent; it is not the only indicator.
- When the job ends, focus moves to the result heading (success or the banner), so a keyboard or screen-reader user is not
  left on a disabled button.
- The disabled "Generate drafts" explains itself via `aria-describedby`.
- Axe target: zero violations at both breakpoints in every state above, including the three refusals.
