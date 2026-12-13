# Frontend architecture: BrandPilot AI v1

**Seats:** Frontend Engineer #1 and #2 · **Date:** 2026-12-13 · **Status:** Proposed; decisions in §0 need sign-off before Week 1

**Legend:** **Decided** = blueprint or business already settled it. **Proposed** = our recommendation. **Gap** = unknown; owner and closing method in `fe-work-breakdown.md` §6.

**Sources:** Blueprint §4, §5, §7, §9, §11, §14, §16, §17, §18; `docs/01-discovery/BRIEF.md`; `docs/01-discovery/ux/personas-and-jobs.md`; `docs/01-discovery/integrations/platform-capability-matrix.md`; `docs/01-discovery/qa/test-strategy.md` (Vitest, React Testing Library, Playwright, axe, openapi-typescript); `docs/01-discovery/devops/infrastructure-plan.md` (static hosting behind CloudFront, media in S3 `ap-south-1` with signed URLs). Companion files: `screen-inventory.md`, `component-inventory.md`, `fe-work-breakdown.md`.

Library versions were not checked against registries on this date. Pin them at scaffold (Week 1) and record the pins in an ADR.

---

## 0. Decision summary

| # | Area | Decision | Status | Alternative considered |
|---|---|---|---|---|
| A-01 | Language and UI stack | React and TypeScript (strict), Tailwind CSS, shadcn/ui | **Decided** (§5) | None |
| A-02 | Build tool | Vite SPA. The app is behind login, so no SSR is needed. The marketing site is separate. | **Proposed** | Next.js (adds server runtime we do not need for v1) |
| A-03 | Routing | TanStack Router: typed routes and typed search params for calendar and approval filters | **Proposed** | React Router v7 data routers (acceptable; choose it if the team prefers its familiarity) |
| A-04 | Server state | TanStack Query v5. All server data goes through it. | **Proposed** | SWR (weaker mutation and invalidation model) |
| A-05 | Client-only UI state | Zustand, for UI state only (panel open, selected tab). Never server data. | **Proposed** | React context only (fine, but it re-renders too much for the calendar) |
| A-06 | Forms | React Hook Form with Zod schemas | **Proposed** | Formik (older; weaker typing) |
| A-07 | API client | OpenAPI to `openapi-typescript` types plus `openapi-fetch` client. Query hooks written by hand per feature. | **Proposed**; matches QA strategy | Orval (generates hooks and Zod too; revisit if hand-written hooks exceed about 60) |
| A-08 | Session | HttpOnly, Secure, SameSite cookie session. CSRF token header on unsafe methods. No tokens in JS storage. | **Proposed**; **Gap** G-FE-03 | Bearer tokens in memory (breaks SSE auth and page reloads) |
| A-09 | Job status and live updates | Server-Sent Events for job, health and approval events, with polling fallback. No WebSocket in v1. | **Proposed** (§6) | WebSocket (needed only for live co-editing or inbox presence, neither in v1) |
| A-10 | Tenant and client scope | Workspace slug in the URL. Scope in every query key. Cache reset on switch. | **Proposed** (§5) | Global store with a scope selector (easy to leak data across scopes) |
| A-11 | Capability and flag model | Three separate layers: plan entitlement, platform capability per account, and our rollout flag | **Proposed** (§7) | One boolean per feature (cannot show "Instagram does not allow this") |
| A-12 | i18n | react-i18next with ICU messages. English only in v1. en-IN formatting. | **Proposed** (§8) | Hardcoded English strings (costs rework for Hindi and Telugu later) |
| A-13 | Theming | Semantic design tokens as CSS custom properties. White-label later, through the same tokens. | **Proposed** (§9); scope **Gap** G-FE-08 | Per-tenant stylesheets (hard to validate for contrast) |
| A-14 | Mobile | Responsive web for v1, with phone-first approval screens. Native app is a later decision. | **Proposed** (§10) | Native app in v1 (adds app-store cycles to a 16-week plan with two FEs) |
| A-15 | Testing | Vitest, React Testing Library, MSW, Playwright, axe-core, Storybook | **Proposed**; matches QA strategy | Cypress (fine, but Playwright already in QA plan) |
| A-16 | Hosting | Static build to S3 behind CloudFront, in `ap-south-1` where the DevOps plan puts tenant data | **Proposed** (DevOps seat) | Vercel or Netlify (would put the app outside the India region plan without a review) |

---

## 1. Repository and app structure

One pnpm workspace in the BrandPilot repository. The web app is the only front-end app in v1. The packages are there so a future mobile app can reuse the tokens, API client and domain types.

```text
apps/
  web/                      Vite React app (this document)
packages/
  ui/                       shadcn components, tokens, ResourceState primitives, Storybook
  api-client/               GENERATED from OpenAPI. Never hand-edited. CI fails on drift.
  domain/                   Shared enums and types: job states, capability states, mode names
  test-fixtures/            MSW handlers and persona fixtures (per workspace, see §5.5)
```

`apps/web/src` layout:

```text
src/
  app/                      providers, router, global error boundary, query client
  routes/                   route files (thin; they compose features)
  platform/                 FE#2 owned
    auth/                   session, login guard, logout across tabs
    scope/                  workspace and client context, scoped keys
    realtime/               SSE client, polling fallback, cross-tab sharing
    capabilities/           capability and entitlement hooks, flags
    i18n/                   locale, formatters
    theme/                  token loader (white-label hook point)
    telemetry/              tracing, Web Vitals, error reporting
  features/                 FE#1 owned unless noted
    command-centre/
    calendar/
    campaigns/
    content/                editor, previews, quality panel
    studio/                 briefs, assets, uploads
    publishing/             queue, job timeline, post detail
    approvals/              queue, review, decisions, policies
    autonomy/               matrix, modes, pause
    audit/
    inbox/                  conditional
    external-approval/      /a/:token (public, separate entry chunk)
    onboarding/             wizard shell is FE#2; steps 5 and 6 are FE#1
    brands/                 FE#2
    channels/               FE#2
    analytics/              FE#2
    agency/                 FE#2
    settings/               FE#2 (team, roles, org, privacy)
    billing/                FE#2
  shared/                   ResourceState wiring, formatters, hooks used by 2+ features
  lib/                      api error mapping, date and money helpers
```

**Ownership:** CODEOWNERS maps `platform/*` to FE#2 with FE#1 as reviewer, and `features/*` to the seat named in the screen inventory. `packages/ui` belongs to FE#1, because it holds the state primitives. Changes to `packages/ui` need both FEs' approval. **Proposed.**

---

## 2. Routing

- **URL shape.** `/w/:workspaceSlug/...` for every tenant-scoped route. An agency client is a workspace with a parent link, so one slug space covers both. Public routes: `/login`, `/signup`, `/invite/:token`, `/a/:token`, `/404`.
- **Guards.** The root route loads `/me` once. It resolves the memberships and the scope for the slug. If the slug is not one of the caller's memberships, render the not-found page. Do not say the workspace exists (screen inventory R3).
- **Typed search params** hold filters and view state: calendar view and date, queue filters, approval status. Refreshing or sharing a link keeps the view. Search params are validated by Zod schemas on the route.
- **Code splitting.** Each feature is a lazy route. The external approver page (`/a/:token`) is a separate entry chunk, so a client on a phone loads only what it needs. The creative editor is lazy-loaded.
- **No nested tab routes for ephemeral UI.** Dialogs (schedule slot picker, invite member) are state, not routes. Anything a user might share, bookmark or reload to is a route.

---

## 3. Server state

**Decision A-04: TanStack Query.** Rationale: the app is mostly server state with polling, invalidation, optimistic UI for low-risk actions and cache scoping. Query gives all of these with a small API. Zustand is kept for UI-only state.

### 3.1 Query key convention

Every key starts with a scope object. Keys built without it are a lint error (custom ESLint rule, **Proposed**).

```ts
// platform/scope/keys.ts
type Scope = { tenantId: string; workspaceId: string; clientId?: string };

export const keys = {
  calendar: (s: Scope, range: DateRange) =>
    ['scope', s.tenantId, s.workspaceId, 'calendar', range] as const,
  job: (s: Scope, jobId: string) =>
    ['scope', s.tenantId, s.workspaceId, 'publish-job', jobId] as const,
  // ...one factory per resource; no ad-hoc arrays in components
};
```

### 3.2 Cache policy per resource (starting values, **Proposed**)

| Resource | staleTime | Refetch triggers | Notes |
|---|---|---|---|
| `/me`, memberships | 5 min | focus, scope change | Source of scope |
| `/me/entitlements`, flags | 5 min | focus | Changing plans is rare |
| `/social/capabilities` | 5 min | SSE `connection.health_changed` | Changes when Meta permissions change |
| `/social/connections` and accounts | 30 s | SSE | Health indicator must not go stale |
| `/calendar` | 0 | SSE `job.updated`, mutations | Always fresh for scheduling |
| `/publish-jobs/:id` | 0 | SSE, then polling fallback | §6 |
| `/approvals` | 0 | SSE `approval.changed` | Must reflect other approvers |
| `/content-items/:id` | 0 | Refetch on focus; version check on save | Editor state is separate (§3.4) |
| `/dashboard` summary | 30 s | SSE, focus | Aggregated server-side (**Gap** G-FE-10) |
| `/analytics/*` | 5 min | manual refresh | Metrics update daily-ish |
| `/audit-events` | 0 | navigation | Must show latest |
| Brand profile | 0 | save | Edited by humans |

### 3.3 Mutations

- **Optimistic updates allowed** only for low-risk UI state: pinning a campaign, toggling a filter, marking a notification read.
- **No optimistic updates** for approve, reject, publish, schedule, retry, pause, autonomy changes or policy changes. Those wait for the server and show a pending state. A failed or ambiguous response must not look like success.
- **Idempotency.** Every create or publish action sends an `Idempotency-Key` header. The key is generated once per user intent and kept until the response arrives. A retry after a timeout reuses the key.
- **Errors.** The API error envelope (blueprint §7: consistent error envelopes) is mapped to a typed `ApiError` with `code`, `message` (already user-safe), `fieldErrors`, `correlationId` and `retryAfter`. Components never read raw bodies.

### 3.4 Editor state

Content editing does not live in the query cache. The editor holds a local draft keyed by `(scope, itemId)` and only writes on save. On save it sends the `version` it started from. If the server has a newer version, the save returns a conflict and the UI shows a conflict banner with "reload theirs" and "keep mine and review diff". It never silently overwrites (C-13).

---

## 4. Forms and validation

- **React Hook Form + Zod.** Each form has a co-located Zod schema. Schemas for platform limits (caption length, hashtag count, carousel size) read from `/social/capabilities` where that endpoint returns them. If the API does not return limits, the schema uses a constant and the UI says "limit may differ by account" (**Gap** G-FE-02 for the field list).
- **Client checks are for usability only.** Security and policy rules (prohibited claims, personal data, quiet hours, frequency limits) run on the server. The UI shows the results from the Quality Agent and the policy engine (`QualityCheckPanel`, `PolicyDecisionNote`). The UI does not decide that content is allowed.
- **Server field errors** map onto form fields by `fieldErrors[].path`. Errors without a field appear as a form-level alert.
- **Autosave** for drafts only, debounced at 1.5 s, with a visible "Saved 10:42" status. It never autosaves approvals or publish settings.
- **Dates and times.** Stored and transported in UTC. Shown in the workspace timezone (default Asia/Kolkata). Formatted with `Intl.DateTimeFormat` and a date library (date-fns, **Proposed**). The calendar grid is custom-built on date-fns; evaluate `react-big-calendar` in a one-week spike in Week 4 (C-10). **Gap** (spike outcome).
- **Money.** Rupees with Indian grouping (`Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`). Amounts are integers in paise on the wire. GST-inclusive or exclusive display follows the billing design (**Gap** G-FE-04).

---

## 5. Multi-tenant context switching without data leakage

This is the most important correctness property in the front end. Blueprint §14 requires tenant isolation and §16 requires automated cross-tenant tests. The server is the authority. The front end must also never show or cache one scope's data in another.

### 5.1 Model

- **Tenant** (the paying organisation) has many **workspaces** (a brand or business) and may be an agency with **client** workspaces (`agency_client_relationships`).
- The current scope is `{tenantId, workspaceId, clientId?}`. It is derived from the URL slug and the `/me` memberships. It is not stored separately, so it cannot drift from the URL.
- The switcher changes the URL. Nothing else changes the scope.

### 5.2 Switching sequence

```mermaid
sequenceDiagram
  participant U as User
  participant R as Router
  participant S as Scope provider
  participant Q as Query client
  participant E as SSE client
  U->>R: picks workspace B in switcher
  R->>S: navigate /w/B/...
  S->>Q: cancelQueries(for scope A)
  S->>Q: removeQueries(all keys without scope B)
  S->>E: close stream for A, open for B (?workspace=B)
  S->>S: reset editor drafts keyed to A
  Q-->>U: scope B queries fetch fresh; loading state shown
```

### 5.3 Controls (all **Proposed**)

1. **Scope in every key** (§3.1) plus the lint rule.
2. **Cancel and remove on switch.** In-flight requests for the old scope are aborted. Cached queries for the old scope are removed, not just marked stale.
3. **No persisted cache in v1.** `persistQueryClient` is not used. Tenant data does not go to localStorage or IndexedDB. This also covers shared devices (a phone shared by a family or an agency desk).
4. **Logout** clears the query cache, the editor drafts and session storage, and broadcasts a logout message to other tabs (BroadcastChannel). A second tab cannot keep showing the first user's data.
5. **Out-of-scope is not found.** If the API returns 403 or 404 for a resource, the UI shows the not-found state. It never caches the error body as data and never shows "you do not have access to X" for another client's resource.
6. **Media URLs are scope-bound and short-lived.** Signed URLs from S3 expire (**Proposed** 10 minutes). The asset query stores the URL with its expiry. Expired URLs are re-signed, never reused across scopes.
7. **Agency client views.** A client's approver sees only that client's queue. The client switcher lists only permitted clients, from the server, not from a cached list of all clients.
8. **Canary tests.** Each MSW fixture set has unique strings per workspace. The Playwright suite logs in as a user who belongs to two workspaces, opens an item in A, switches to B, and asserts that A's canary strings are absent from the DOM and from every network response read in B (**Proposed**; first version in Week 6, owned by FE#2, see P-24).

### 5.4 Known risks

- **Background tabs.** A tab open in workspace A keeps its SSE stream. The stream is tied to a workspace id and the server filters by it. A tab that switches scope closes and reopens its stream. (**Proposed**; the server side needs the workspace filter, **Gap** G-FE-01.)
- **Shared-tab state.** `BroadcastChannel` messages must carry the scope id. A receiving tab ignores messages for other scopes.
- **Service worker** (if PWA is added, §10). Its cache must not store authenticated API responses. Shell assets only.

---

## 6. Real-time updates: job status and live events

### 6.1 Recommendation

**Server-Sent Events (SSE) for one-way server to browser events, with polling as the fallback. No WebSocket in v1.**

Why SSE:

- The need is one-way: job state, connection health, approval changes, import progress. Browsers do not need to send messages over the same channel. Commands go through the normal REST API with idempotency keys.
- SSE uses plain HTTP and works through CloudFront and ALB without special upgrade handling. It reconnects automatically and supports `Last-Event-ID` replay.
- Auth reuses the cookie session. `EventSource` cannot set an Authorization header, which rules out bearer tokens for this channel anyway (A-08).
- WebSocket would add a second connection lifecycle, sticky routing and a custom reconnect protocol, for no v1 benefit.

Polling is the fallback, not the primary mechanism. The job timeline polls `GET /publish-jobs/:id` every 2 s and backs off to 30 s if nothing changes. It is also used when the stream has failed (see 6.4).

**Gap** G-FE-01: the event endpoint is not in blueprint §7. Architect to add `GET /api/v1/events?workspace=<slug>` to the OpenAPI spec in Week 1 or 2. **Gap** G-FE-11: publish job states must be fixed in the spec so the timeline component can be typed.

### 6.2 Event contract (**Proposed**)

```json
{
  "id": "evt_01HZ...",
  "type": "job.updated",
  "workspaceId": "ws_...",
  "resource": { "kind": "publish_job", "id": "job_..." },
  "version": 14,
  "occurredAt": "2026-12-13T10:42:03+05:30",
  "data": { "state": "publishing", "attempt": 2 }
}
```

Event types (initial): `job.updated`, `connection.health_changed`, `approval.changed`, `content.version_changed`, `import.progress`, `pause.changed`.

Client behaviour:

- Ignore events whose `version` is not newer than the cached version for that resource.
- If `data` is a complete resource, write it with `setQueryData`. If not, invalidate the scoped key. Never refetch the whole app.
- Heartbeat comment every 15 s so proxies do not close idle connections. **Proposed**; CloudFront origin timeout behaviour for streaming responses is a **Gap** for DevOps to verify.

### 6.3 Cross-tab sharing

Each open tab does not hold its own stream. One tab takes the Web Lock `brandpilot-events-<workspaceId>` and owns the stream. It forwards events to the other tabs over BroadcastChannel. If the leader tab closes, another tab takes the lock. (**Proposed**. Browsers limit HTTP/1.1 connections per origin to six, so one stream per workspace per browser is also a practical need.)

### 6.4 Failure handling

| Condition | Behaviour |
|---|---|
| Stream connects | Status `live`. Badge shows "Live". |
| Stream drops | Status `reconnecting`. Retry with backoff (1 s, 2 s, 4 s, cap 30 s). Resume with `Last-Event-ID`. |
| Replay gap too large (server cannot replay) | Invalidate all scoped live queries once. |
| Stream fails 3 times in 60 s | Status `polling`. Poll visible resources only, with the 2 s to 30 s backoff. Show "Updates may be delayed". |
| Device offline | Status `offline`. Show `OfflineState` banner. Resume on `online`. |

Mutations never depend on the stream. A publish request returns the job id, and the UI reads its state by polling or the stream. Nothing waits on an event to finish a user action.

### 6.5 Where real-time is used

Screen inventory §5 lists the screens and their RT needs. In summary: Command Centre, calendar, publish queue and job detail, approvals, connection health, onboarding import, and (conditionally) inbox messages.

---

## 7. Capabilities, entitlements and rollout flags

Three separate layers answer three different questions. Mixing them is how a UI promises something the platform does not allow.

| Layer | Question | Source | Example |
|---|---|---|---|
| **Role permission** | Can this person do this? | `/me` (role, scope) | Only Approvers see Approve |
| **Plan entitlement** | Does the customer's plan include this? | `/me/entitlements` | Starter has no approval workflow; Professional does |
| **Platform capability** | Will the platform allow this for this account? | `/social/capabilities` per account | Instagram Business can publish carousels; comment reply pending Advanced Access |
| **Rollout flag** | Have we released this? | `/me/flags` (server-evaluated per tenant) | Inbox screens off until a Meta permission is approved |

Evaluation order in the UI: role, then entitlement, then capability, then flag. A hidden flag hides the screen. A missing entitlement shows an upgrade prompt. A missing capability shows a disabled control with the reason and, where one exists, the manual fallback.

### 7.1 Capability states (**Proposed**; they match the integrations matrix and blueprint §11)

| State | Meaning | Control behaviour | Copy direction |
|---|---|---|---|
| `supported` | Platform allows it for this account now | Enabled | none |
| `pending_platform_approval` | We have not yet passed the platform's review | Disabled, reason | "Instagram comment replies are waiting on Meta approval." |
| `not_permitted_for_account` | The account's permission was not granted | Disabled, reason and reconnect link | "Reconnect and allow comment access to use this." |
| `manual_fallback` | Platform cannot do it through the API | Shows "Copy and post manually" | "Instagram does not allow scheduling through this integration. Copy the caption and post it in the app." |
| `not_offered` | We do not support this platform or action in v1 | Hidden, not disabled | (no UI) |

The `CapabilityBadge` component and `useCapability({accountId, action})` hook implement this. Copy comes from the capability matrix maintained by the Integrations seat, not from the front end. **Gap**: who owns the copy strings for each state (owner: UX with Integrations).

Blueprint §11 says never promise a capability before it is approved and tested. The `pending` and `manual` states exist to enforce that.

### 7.2 Rollout flags

Flags are evaluated on the server per tenant and returned with `/me`. The front end never has a flag that the server did not evaluate. This keeps incomplete platform capabilities hidden (blueprint §16: feature-flag incomplete platform capabilities). **Proposed**; the flag provider is a **Gap** for Architect (G-FE-02).

---

## 8. Internationalisation readiness

- **English only in v1.** UI strings are in ICU MessageFormat keys from the first commit. There are no hardcoded strings in components. A lint rule flags string literals in JSX that are not in an allowlist (**Proposed**).
- **Library:** react-i18next with ICU plugin (**Proposed**).
- **Locale formatting:** `en-IN` for numbers (lakh and crore grouping), currency (₹), dates (`DD MMM YYYY`), and time (12 h with IST default). Locale is a per-user setting, not per-tenant.
- **Text expansion.** Plan layouts for Hindi and Telugu running 30% to 40% longer than English. Buttons and table headers must not clip. Test with pseudo-locale in Storybook from Week 2 (**Proposed**).
- **Fonts.** A Noto Sans family that covers Latin, Devanagari and Telugu, loaded as subsets per script (**Proposed**). Check the file weight against the performance budget.
- **AI-drafted content language** is separate from UI language. Brand settings decide whether drafts may mix Hindi, Telugu and English (UX finding F4, **Gap**, owner Product).
- **Keep dates and numbers out of strings.** Use the formatter so localisation is not a rewrite.

---

## 9. White-label theming through design tokens

- **Token layers.** Primitive tokens (raw colours, spacing scale, radius, font sizes) → semantic tokens (`--color-surface`, `--color-accent`, `--color-danger`, `--color-warning`, `--radius-card`) → component tokens only where needed. Components read semantic tokens only. (**Proposed**)
- **Mechanism.** Tailwind v4 theme reads CSS custom properties. The tenant theme is a JSON document of allowed keys: accent colours, logo, font family from an allowlist, radius scale. There is no custom CSS.
- **Load order.** The theme is fetched from `/tenants/theme` (or a public theme endpoint keyed by host) before first paint. A small inline style sets the variables so there is no flash of default colours. Fallback is the BrandPilot theme.
- **Contrast.** The server rejects theme values that fail WCAG AA contrast for text on surfaces and for status colours. The front end also checks on load and falls back if a value fails. Status (approved, failed, pending) is never shown by colour alone.
- **Two different "brand"s.** A customer's brand colours (used inside drafts and previews) are data, not theme. The workspace UI theme is the agency's white-label theme (if any). Do not mix them. Preview components use the customer's brand, labelled as a preview. (**Proposed**)
- **Scope.** Whether white-label is in the first paid agency release or later is open (blueprint §21). **Gap** G-FE-08. Build the token system in v1 regardless, because retrofitting tokens costs more than the spike. The theme loader spike is P-41 (Week 16, S).

---

## 10. Mobile strategy: responsive web now, native later

### 10.1 Recommendation

**Responsive web app for v1, built mobile-first for the approval and status flows. No native app in v1. Revisit at the post-pilot review.** **Proposed**.

### 10.2 Reasoning

- **Approvals matter on the phone.** The owner who buys (persona P1) and the client who approves (P5) use phones and will not open a laptop for a weekly task. The UX seat's finding F3 says the phone is the primary approval surface for SMEs and clients. So the approval flow, the external approver page, the pause control and the Command Centre summary must work well at 360 px wide from day one.
- **A native app does not buy much for v1.** The needs are approve, read status, pause and see the calendar. A well-built responsive app covers them. Native would add app-store review cycles, a second UI codebase and push-notification plumbing, with two front-end engineers and a pilot in Week 16.
- **Push notifications are the real gap.** Web push on iOS works only for web apps added to the home screen, and it needs testing on the target devices (**Gap**, verify on current iOS and Android Chrome before relying on it). Email is the reliable v1 channel for approval requests (G-FE-19). WhatsApp notifications need opt-in and approved templates (blueprint §11; persona F7), so they are not in v1.
- **Installable web app (PWA) for v1 is optional.** It helps the owner who wants an icon on the home screen. It adds a service worker, which must not cache authenticated API data (§5.4). Decide in Week 10 (**Proposed**).
- **Future native option.** BlueMount's other mobile product (Chintu) is React Native with Expo. If a native approvals companion is needed later, the shared `packages/domain` and `packages/api-client` make it cheaper. This is not a v1 commitment.

### 10.3 Mobile layout requirements (**Proposed**)

| Screen | Phone requirement |
|---|---|
| EXT-01 `/a/:token` | Single column, one primary decision button, preview first, under 60 KB JS, loads without login |
| APR-01, APR-02 | Decide in one or two taps; diff can be collapsed; comment field appears on demand |
| CC-01 | Pause control reachable in one tap from any screen |
| PUB-02 | Timeline readable without horizontal scroll |
| CAL-01 | Week and list views only on phones. Month view is desktop only. |
| CNT-02 | Editing is supported on phones but not optimised. Preview and approval are the phone priority. |

### 10.4 Triggers for revisiting native

A native app is reconsidered if any of these is true after the pilot: more than about 40% of approvals are decided on mobile web and drop-off is high; clients ask for offline approval; push notifications prove unreliable on target devices; or agencies ask for a native app as a purchase condition.

---

## 11. Accessibility (WCAG 2.2 AA)

Target: WCAG 2.2 AA on all v1 screens, in all five states. The target comes from the discovery request (**Decided** for this workstream); the specific criteria below are **Proposed**.

| Criterion | Requirement for BrandPilot |
|---|---|
| 1.4.1 Use of colour | Capability states, approval status and "AI-drafted" use text and icon, not colour alone |
| 1.4.3, 1.4.11 Contrast | Token checks in CI (axe and a token contrast test). Status colours checked against their backgrounds |
| 1.4.4 Resize text | Layouts work at 200% zoom without loss |
| 1.4.10 Reflow | Approval and calendar views reflow to 320 px |
| 2.1.1 Keyboard | Calendar reschedule has a keyboard path (menu with "Move to date") |
| 2.4.7 Focus visible | Shared focus ring token; never removed |
| 2.4.11 Focus not obscured | Sticky pause bar and toasts do not cover the focused element |
| 2.5.7 Dragging movements | Every drag has a single-pointer alternative (C-21) |
| 2.5.8 Target size (minimum) | 24 px minimum; 44 px for phone approval actions |
| 3.2.6 Consistent help | Help link in the same place on each screen |
| 3.3.1, 3.3.3 Errors | Error text names the field and the fix; not only red border |
| 3.3.7 Redundant entry | Onboarding pre-fills from earlier steps |
| 3.3.8 Accessible authentication | Paste allowed in every field, including passwords and OTP; `autocomplete="one-time-code"` and WebOTP where supported |
| 4.1.2 Name, role, value | Shared primitives only; custom widgets (calendar grid, timeline) use ARIA patterns tested with axe and by hand |

**Testing.** axe-core runs in Playwright on each screen in each of the five states (QA strategy, frontend tooling section). Manual screen-reader pass (VoiceOver on iOS, TalkBack on Android) on the approval flow and the external approver page before the pilot (Week 15).

---

## 12. Performance budgets

Measured on a mid-range Android phone with 4x CPU slowdown and a 4G profile in Lighthouse CI, and on a laptop. These are **Proposed** and will be tuned after Week 6.

| Metric | Budget | Where enforced |
|---|---|---|
| LCP, p75 field data | ≤ 2.5 s on phone (CC-01, EXT-01) | RUM (Web Vitals), Lighthouse CI |
| INP, p75 | ≤ 200 ms | RUM |
| CLS | ≤ 0.1 | RUM |
| App shell JS, gzip | ≤ 180 KB | size-limit in CI, fails build |
| Per-route chunk, gzip | ≤ 80 KB (editor and calendar are lazy and may exceed with a separate budget) | size-limit |
| External approver entry, gzip | ≤ 60 KB | size-limit |
| Calendar render, 500 items | ≤ 200 ms (virtualised rows and grid) | Playwright performance test |
| SSE event to visible UI | ≤ 2 s p95 | Playwright with mocked stream |
| Thumbnails | Server-generated, sized for the viewport (srcset); WebP or AVIF | Review in Week 10 |

Data cost matters in India. Images are served at the size needed, not the original. Media is not autoplayed. Client-side compression is offered on upload, not forced.

---

## 13. Observability (front end)

- **Traces.** OpenTelemetry web instrumentation on fetch and SSE. Each request carries the correlation id the API returns; the error state shows it so support can search by it. The blueprint requires traces across workflows (§14), so the front end joins them. **Proposed.**
- **Errors.** Error reporting for uncaught exceptions and error boundaries. PII scrubbing rules: no content text, no brand text, no email or phone in payloads (DPDP, blueprint §14). Stack traces only.
- **Web Vitals** from RUM, tagged by route and device class, not by user.
- **Product events** (for pilot metrics, blueprint §13): approval turnaround, time to first approved post, edits per draft, pause usage. Named events in a typed list, no free text.
- **Audit is server-side only.** The front end does not write audit events.

---

## 14. Security (front end)

- **CSP.** `default-src 'self'`; no inline scripts; `connect-src` limited to the API and SSE hosts; `img-src` limited to the media domain; `frame-ancestors 'none'`. (**Proposed**)
- **Untrusted text.** Comments, DMs, AI drafts and brand content are untrusted. They render as text only. No `dangerouslySetInnerHTML` in the codebase (lint rule). If rich text is added later, it passes through DOMPurify and a reviewed allowlist.
- **Links.** Links from brand profiles, comments and AI drafts are shown as text with protocol checks (`https:` only), `rel="noopener noreferrer"`, and an interstitial for links in inbound messages.
- **Tokens.** None in JS storage. The session cookie is HttpOnly. (A-08)
- **Clickjacking.** `frame-ancestors 'none'`, and the app refuses to render inside a frame.
- **Rate limiting.** A 429 shows the wait time from `Retry-After`. The UI disables repeated submit for the same intent.
- **External approver links** (`/a/:token`) carry a token in the URL. The page reads it once, then replaces the URL so the token is not left in history. Credentials should not sit in URLs (they leak into logs, history and referrers). Because the external approver link must work without login, the token has to be in the URL, so this is the minimum handling. The token is scoped to one approval request, expires, and is rate limited server-side (**Gap** G-FE-13).
- **Uploads.** Client checks on type and size mirror server checks. The server is the authority. Files are scanned before they are shown (BE).

---

## 15. Testing strategy (front end)

| Level | Tool | What it covers | Runs |
|---|---|---|---|
| Unit | Vitest | Scope keys, capability mapping, formatters, schema rules, reducers for SSE event versioning | Every PR |
| Component | Vitest + React Testing Library | Shared primitives in all five states, form behaviour, approval decision bar disabled states | Every PR |
| Contract | `openapi-typescript` drift check; oasdiff (BE CI) | Generated client matches the spec; no hand edits | Every PR |
| Integration | MSW + Vitest | Page-level flows against fixtures, including error and offline paths | Every PR |
| Visual | Storybook + Playwright screenshots | Previews, five-state primitives, pseudo-locale | Nightly and PR for `packages/ui` |
| Accessibility | axe-core in Playwright | Every screen in every state | Every PR (smoke), nightly (full) |
| E2E | Playwright | Onboarding to approve to publish (C-46), calendar reschedule, emergency pause, tenant isolation canary (§5.3) | PR (smoke, under 10 min), nightly (full) |
| Performance | Lighthouse CI, size-limit, Playwright timing | §12 budgets | Every PR (size), nightly (Lighthouse) |

Mocks use MSW for both tests and the local dev server, from the same handlers (`packages/test-fixtures`). Mock data is per workspace (§5.3). E2E tests run against the staging environment with the Meta test app, per the QA strategy.

---

## 16. Build, release and environments

- Static build, deployed to S3 behind CloudFront (**Proposed**, DevOps plan). Runtime config (API host, SSE host, flags endpoint) is loaded from a config file written at deploy, so one build runs in dev, staging and production.
- Environments: dev (per-PR preview), staging (Meta test app, mock LLM for deterministic flows), production. The front end holds no secrets.
- Feature flags gate incomplete capabilities. A release checklist covers flags, budgets, accessibility smoke and the tenant isolation suite (blueprint §16).
- Rollback is a redeploy of the previous build. Because the front end holds no state, rollback does not need a data migration.

---

## 17. Gaps and decisions for this document

| ID | Item | Owner | Close by |
|---|---|---|---|
| G-FE-01 | SSE event endpoint and event schema in the API spec | Architect | Week 2 |
| G-FE-02 | `/me/entitlements`, `/me/flags`, platform rules for character limits; field list | Architect, BE | Week 2 |
| G-FE-03 | Session model (cookie), CSRF, MFA scope for v1 | Architect, Security | Week 1 (ADR) |
| G-FE-08 | White-label scope and tier | Product | Week 8 |
| G-FE-09 | OpenAPI spec published and versioned from the backend | BE lead | Week 1 |
| G-FE-11 | Publish job state machine | BE | Week 6 |
| G-FE-13 | External approver token model | Product, Security | Week 8 |
| G-FE-19 | Approval notification channels (email, web push) | Product | Week 8 |
| G-FE-27 | CloudFront behaviour for streaming (SSE) responses and origin timeouts | DevOps | Week 3 |
| G-FE-28 | Web push on iOS home-screen web apps and Android Chrome, tested on target devices | FE#1 spike | Week 10 |
| G-FE-29 | Calendar library spike (custom vs react-big-calendar) | FE#1 | Week 4 |
| G-FE-30 | Whether AI drafts may mix Hindi, Telugu and English (UX finding F4) | Product | Week 6 |

The Architect seat's backend choice (FastAPI against NestJS, Q-007) does not change this document. The typed client is generated from whichever OpenAPI spec the backend publishes.
