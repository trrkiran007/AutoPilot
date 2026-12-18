# Screen group 1: Sign-in

**Builds:** P-03a (screen), P-04 (CSRF, 401 redirect, logout), BE-002a (API). **Acceptance:** Q-I3-2 (UI part), FR-001, FR-002.
**Subject to I3-D2.** I3-D2 is pending. This spec is the recommended option (a): email one-time code, as the contract
defines (`startOtp`, `verifyOtp`). If the owner rules (b) or (c), this file is replaced; nothing else in `design/i3/`
depends on how sign-in works, only on the result (a session and `getMe`). P-03a is not Ready (DR1) until I3-D2 is decided.

Route (proposed): `/sign-in`. Public (no session). Shares no shell: a centred single column on both breakpoints.

## Layout

```
DESKTOP                                    375 x 812
+--------------------------------------+   +---------------------+
|  BrandPilot                          |   | BrandPilot          |
|                                      |   |                     |
|        +----------------------+      |   | Sign in             |
|        | Sign in              |      |   | We'll email you a   |
|        | We'll email you a    |      |   | 6-digit code...     |
|        | 6-digit code...      |      |   | Email               |
|        | Email                |      |   | [________________]  |
|        | [________________]   |      |   |                     |
|        | [Send code]          |      |   | [   Send code    ]  |
|        +----------------------+      |   +---------------------+
+--------------------------------------+
```

Card is 400 px wide on desktop, full width with 16 px side margins at 375. Two steps on the same route; the step is
React state, not a second URL, so Back does not leave the page.

## Components

`TextField` (email), `TextField` (code), `Button` (primary), `Button` (link style, "Use a different email" and "Send a new
code"), `Banner` (alert). No shell, no nav. Dev builds only: a `Banner` (status) "Development build: the code is
written to the dev mail capture, not sent." Never rendered in production builds (flag for P-03a: build-time switch, not
a runtime guess).

## Step 1: email

| Item         | Spec                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| h1           | Sign in                                                                                                                                                             |
| Help         | "We'll email you a 6-digit code. There is no password."                                                                                                             |
| Field        | Label "Email". `type="email"`, `autocomplete="email"`, `inputmode="email"`, `autocapitalize="none"`, `spellcheck="false"`. Max 254 characters (contract). Required. |
| Button       | "Send code"                                                                                                                                                         |
| Client check | Not empty and looks like an address. Message: "Enter your email address, like name@company.com." The server's `validation_failed` is shown the same way.            |

On 202, go to step 2. The server answers 202 whether or not the address has an account (no account enumeration), so the
screen must not say whether an account exists.

## Step 2: code

| Item   | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| h1     | Enter your code                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Line   | "If {email} can sign in, we've sent a 6-digit code to it. The code works for 10 minutes." (10 minutes is `verifyOtp`'s documented expiry, marked Proposed there.)                                                                                                                                                                                                                                                                                                                  |
| Field  | Label "6-digit code". `inputmode="numeric"`, `autocomplete="one-time-code"`, `maxlength="6"`, `pattern="[0-9]{6}"`, no spinner arrows. Paste of "123 456" or "123-456" is cleaned to digits. Submitted by the explicit "Sign in" button; the field does not submit itself on the 6th digit (WCAG 2.2 SC 3.2.2 On Input: a change of context needs a prior warning or an explicit control). Focus may move to the button when the 6th digit is entered, as an optional convenience. |
| Button | "Sign in"                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Links  | "Use a different email" returns to step 1 with the email filled. "Send a new code" is disabled for 30 seconds after each send (proposed; the contract only rate-limits), showing "Send a new code in 24 s" updated every 5 s to a screen reader, every second visually.                                                                                                                                                                                                            |

Focus: arriving on step 2 moves focus to the code field. Returning to step 1 moves it to the email field.

## Five states

| State                                   | Step 1                                                                                                               | Step 2                                                                                                                |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Empty** (the initial, untouched form) | Empty email field, button enabled.                                                                                   | Empty code field, button enabled.                                                                                     |
| **Loading**                             | Button "Sending code..." disabled, `aria-busy`.                                                                      | Button "Signing in..." disabled, `aria-busy`. After success the screen shows "Signing you in..." while `getMe` loads. |
| **Success**                             | Step 2 appears.                                                                                                      | Redirect to the saved return target, else Home. The CSRF token from `verifyOtp` is held in memory only (P-04).        |
| **Error**                               | See table below.                                                                                                     | See table below.                                                                                                      |
| **Offline**                             | Offline banner above the button (form variant, section 3 of `00-shared.md`); the email stays; "Try again" resubmits. | Same; the code stays.                                                                                                 |

| Cause                                                                        | Copy (inline `Banner`, `role="alert"`)                                                                                                                                       |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wrong, expired or locked code (all one message, so it does not reveal which) | "That code didn't work. Check it, or send a new code."                                                                                                                       |
| After a lockout the server may refuse further tries                          | "Too many tries. Wait a few minutes, or send a new code." (the `rate_limited` copy from section 3)                                                                           |
| `rate_limited` on step 1                                                     | "Too many codes requested. Wait {retry_after_seconds} seconds, then try again."                                                                                              |
| `validation_failed` on email                                                 | "Enter your email address, like name@company.com."                                                                                                                           |
| Signed in but no workspace in `memberships`                                  | Screen "No workspace yet": "You're signed in as {email}, but you're not a member of any workspace. Ask the person who invited you to check your address." Button "Sign out". |
| 5xx / unreadable                                                             | "Something went wrong on our side. Try again in a moment."                                                                                                                   |

## Return after a lost session

Any 401 elsewhere redirects here with the banner (status) "Your session ended. Sign in again to continue." and, after
sign-in, returns to the page the user was on (P-04). Sign out (user menu, More tab) clears every cached query before
showing this screen, with the line "You're signed out."

## Accessibility notes

- Both fields have visible labels and `aria-describedby` to their help line; the error banner is `role="alert"` and
  receives focus on failure so a screen reader reads it.
- The OTP field is a single input (not six boxes) so password managers, paste, `one-time-code` autofill and screen
  readers work.
- The resend countdown is not read every second: a `role="status"` region updates every 5 s and on reaching zero
  ("You can send a new code now.").
- No auto-advance that moves focus unexpectedly except the deliberate step change above.
- Axe target: zero violations at both breakpoints in steps 1, 2, and the error state.

## Open items

- I3-D2 (above).
- Whether a session can span two workspaces in I-3 (see `02-workspace-landing.md`).
