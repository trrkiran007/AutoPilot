# Component inventory: BrandPilot AI v1

**Seats:** Frontend Engineer #1 and #2 · **Date:** 2026-12-13 · **Status:** Proposed

**Legend:** **Decided** = blueprint or business already settled it. **Proposed** = our recommendation. **Gap** = unknown; owner and closing method in `fe-work-breakdown.md` §6.

**Sources:** `screen-inventory.md` (screen IDs used below), `frontend-architecture.md` (state, realtime, capability model), blueprint §4, §8, §9, §11, §18; `docs/01-discovery/ux/personas-and-jobs.md`; `docs/01-discovery/integrations/platform-capability-matrix.md`.

**Rules for this inventory.**

1. A reusable element is listed here before a screen uses it (team rule, same as the Chintu component-first rule).
2. Each component names its shadcn/ui primitives. Where none fits, the element is built from Radix primitives underneath shadcn, and the note says so.
3. Each component owns its five states where data is involved, through `ResourceState` (section 1). Screens do not build their own.
4. Owner is the FE seat that builds and maintains it. `packages/ui` components are FE#1 owned; platform components used across features are FE#2 owned.

shadcn/ui primitives referenced below: Button, Input, Textarea, Label, Select, Checkbox, RadioGroup, Switch, Slider, Form, Dialog, AlertDialog, Sheet, Drawer (vaul), Popover, DropdownMenu, ContextMenu, Command, Tabs, Table, Card, Badge, Alert, Skeleton, Progress, Tooltip, Toast (Sonner), Avatar, Separator, ScrollArea, Collapsible, Accordion, Breadcrumb, Sidebar, Calendar (react-day-picker date picker, not the event calendar), Chart (Recharts), Resizable, Toggle, ToggleGroup, Kbd.

---

## 1. Shared state primitives (the five states)

These are the only way a screen shows loading, empty, error or disconnected states. They sit in `packages/ui/src/states/`. **Owner: FE#1** (holds the standard). **Proposed.** Status **Proposed**, Week 2 (C-02).

### 1.1 `ResourceState` (wrapper)

Takes a query result and renders exactly one of the five states. It is the only place that decides which state is showing.

| Prop | Type | Purpose |
|---|---|---|
| `query` | `{ status, data, error, isFetching, dataUpdatedAt }` | From TanStack Query |
| `connection` | `'online' \| 'offline' \| 'reconnecting'` | From the browser and the realtime client |
| `disconnected` | `{ accountId?, platform?, reason }` optional | Integration-level state, for resources that depend on an account |
| `isEmpty` | `(data) => boolean` | Screen supplies the rule |
| `empty` | `EmptyStateProps` | Title, body, primary action |
| `skeleton` | `ReactNode` | Layout-shaped skeleton (required; no generic spinner) |
| `children` | `(data) => ReactNode` | Success content |
| `onRetry` | `() => void` | Retry action |

Precedence when several conditions hold: `offline` over `disconnected` over `error` over `empty` over `loading` over `success`. If there is cached data and the device is offline, show success content with an `OfflineState` banner, not a blank page.

### 1.2 `LoadingState`

| Item | Spec |
|---|---|
| Built on | Skeleton |
| Behaviour | Shown only after 150 ms, to avoid flicker. Takes a `layout` prop: `list`, `table`, `grid`, `detail`, `calendar`, `timeline`. |
| Rules | No bare spinner. Keeps the page's dimensions, so there is no layout shift. |
| Screens | All |

### 1.3 `EmptyState`

| Item | Spec |
|---|---|
| Built on | Card, Button |
| Props | `title`, `body` (one line), `primaryAction` (required), `secondaryAction` (optional), `icon` (optional, decorative) |
| Rules | The primary action is the next best step for this screen, not "Learn more". The copy is functional (what it is, what it does), not marketing (Chintu copy register rule). |
| Examples | CMP-01: "No campaigns yet." Primary: "Create a campaign brief." CAL-01: "Nothing planned this month." Primary: "Plan content." |

### 1.4 `ErrorState`

| Item | Spec |
|---|---|
| Built on | Alert (destructive variant), Button |
| Props | `title`, `message` (already user-safe), `correlationId` (optional), `onRetry`, `retryAfter` (seconds, optional) |
| Rules | Never shows raw server text, stack traces or status codes as the headline. Shows the correlation ID in small text with a copy button, for support. If `retryAfter` is set, the retry button is disabled and counts down. |
| Examples | PUB-02: "We could not load this job." Retry. Reference 7f3a. |

### 1.5 `OfflineState` (device offline)

| Item | Spec |
|---|---|
| Built on | Alert (warning), Badge |
| Behaviour | Shows a banner at the top of the content area with the last-updated time ("Showing data from 10:42"). Reads stay available from cache. Writes are disabled with a reason (screen inventory R4). Resumes automatically on `online`. |
| Rules | Approve, reject, publish, pause and autonomy changes are never queued offline. Saves to a content draft buffer locally, marked "not saved", are allowed. |
| Screens | All. Required on APR-02, PUB-02, AUT-01, CC-01 (pause). |

### 1.6 `DisconnectedState` (integration down)

| Item | Spec |
|---|---|
| Built on | Alert (destructive), Button, Badge |
| Props | `platform`, `accountName`, `reason` (from the capability and health model), `action` (Reconnect, or Open channel) |
| Rules | Names the platform and the account. Says what is affected ("Posts on this account are paused"). Never says "error". Different from `OfflineState`: the device is fine, the integration is not. |
| Example | CH-03: "Instagram needs you to reconnect. Scheduled posts on this account are paused until you do." |

### 1.7 Live status indicator

`LiveStatusIndicator` (**Proposed**, FE#2) shows the realtime state from the architecture: Live, Reconnecting, Updates may be delayed (polling), Offline. It is visible on CC-01, CAL-01, PUB-01 and APR-01 only.

---

## 2. Content, calendar and publishing

| # | Component | Purpose | Built on | Used on | Owner | Status |
|---|---|---|---|---|---|---|
| 2.1 | `PostPreview` (`InstagramFeedPreview`, `FacebookPostPreview`) | Shows roughly how a post will look on the platform. Labelled "Illustrative preview". LinkedIn and YouTube previews are later. | Card, Tabs (platform switch), ScrollArea | CNT-02, APR-02, EXT-01, PUB-03, ON-05 | FE#1 | **Proposed** |
| 2.2 | `CalendarView` (month, week, list) | Planned and scheduled items on a date grid. Virtualised rows. Keyboard navigation between cells. | Custom on date-fns; Tabs for views; Toggle group for filters | CAL-01, CC-01 (upcoming) | FE#1 | **Proposed** (library spike G-FE-29) |
| 2.3 | `CalendarItemChip` | One item on the grid: channel icon, title, status pill. Accessible name includes status and time. | Badge, Tooltip | CAL-01 | FE#1 | **Proposed** |
| 2.4 | `ReschedulePanel` | Move an item to another date or time. Drag is an enhancement; this panel is the complete alternative (WCAG 2.5.7). | Dialog, Calendar (date picker), Select (time) | CAL-01 | FE#1 | **Proposed** |
| 2.5 | `PostingWindowBand` | Shows posting windows and quiet hours on the grid, with a warning when an item falls outside. | Tooltip | CAL-01, ON-06 | FE#1 | **Decided** (§4 posting windows, quiet hours) |
| 2.6 | `CharacterCounter` | Count against a platform limit. Shows the limit and warns at 90%. Exceeding blocks save with a reason. | Input adornment, Label | CNT-02, ON-05 | FE#1 | **Proposed** |
| 2.7 | `HashtagInput` | Chip input for hashtags with a count limit. | Command (suggestions), Badge | CNT-02 | FE#1 | **Proposed** |
| 2.8 | `VariantTabs` | Per-platform variants of one content item. Shows which variants differ from the master. | Tabs, Badge | CNT-02 | FE#1 | **Proposed** |
| 2.9 | `QualityCheckPanel` | Results from the Quality Agent and policy checks: brand, factual, policy, personal data, claim checks. Each result has a status, a reason and a link to the rule. | Accordion, Badge, Alert | CNT-02, APR-02 | FE#1 | **Decided** (§8 Quality Agent, §4 checks) |
| 2.10 | `AiProvenanceMarker` | Marks AI-drafted text or media, with a short description of the source (brand profile version, brief, model family). Visible in the editor and the approval view, and in the audit event. | Badge, Popover | CNT-01, CNT-02, APR-02, AUD-02 | FE#1 | **Proposed**. Disclosure wording **Gap** (legal review, UX F8) |
| 2.11 | `ConflictBanner` | Shown when the saved version has changed underneath an open editor. Offers "Reload theirs" and "Keep mine and review". | Alert, Button | CNT-02, APR-02 | FE#1 | **Proposed** |
| 2.12 | `VersionList` and `DiffView` | Version history list; word-level diff between two versions. | Table (list), Collapsible, Card; diff library (**Proposed**) | BR-05, CNT-03, APR-02 | FE#1 (diff), FE#2 (brand use) | **Proposed** |
| 2.13 | `MediaUploader` | Resumable upload with progress, pause, retry. Client-side type and size checks mirror the server. Optional compression on phones. | Progress, Button, Card | STU-03, BR-04 (logo), CNT-02 | FE#1 | **Proposed** (protocol **Gap** with BE: tus or S3 multipart) |
| 2.14 | `AssetPreview` and `VariantList` | Image or video preview, format variants (1:1, 4:5, 9:16 view only), rights flag. Signed URL refreshed on expiry. | Card, Tabs, Badge | STU-03, STU-04, CNT-02 | FE#1 | **Proposed**. Rights flag **Gap** G-FE-26 |
| 2.15 | `AssetCard` (grid item) | Thumbnail, name, tags, status. | Card, Checkbox (multi-select) | STU-03 | FE#1 | **Proposed** |
| 2.16 | `JobStatusTimeline` | The step-by-step state of a publish job: queued, checks run, awaiting approval, scheduled, publishing, published, failed, retrying, cancelled, dead-lettered. Each step shows time and reason. | Custom list with ARIA list semantics; Badge, Tooltip | PUB-02, ON-07, CC-01 (drill-in) | FE#1 | **Proposed** (state names **Gap** G-FE-11) |
| 2.17 | `JobStatusPill` | Compact status for lists and calendar. Text, icon and colour (never colour alone). | Badge | PUB-01, CAL-01, CNT-01 | FE#1 | **Proposed** |
| 2.18 | `AttemptList` | Publish attempts with error class and provider error code (safe subset). | Table | PUB-02 | FE#1 | **Proposed** |
| 2.19 | `PublishRetryButton` | Retry or cancel with confirmation. Shows that the idempotency key keeps the retry from creating a duplicate post. | Button, AlertDialog | PUB-01, PUB-02 | FE#1 | **Decided** (§18 duplicate protection) |
| 2.20 | `LifecycleTimeline` | The published post's lifecycle from draft to published, with approval and job events. | Custom list; Badge | PUB-03, ON-07 | FE#1 | **Proposed** |
| 2.21 | `MetricPlaceholder` | Shows "Metrics appear after the post is live" or "Not available for this account" (capability state). Never shows zero for unavailable data. | Card, Badge | PUB-03, AN-02 | FE#2 | **Proposed** |

---

## 3. Approvals, governance and autonomy

| # | Component | Purpose | Built on | Used on | Owner | Status |
|---|---|---|---|---|---|---|
| 3.1 | `ApprovalCard` | One approval request: thumbnail or text preview, channel, scheduled time, requester, due, status, quick decision. Phone layout: stacked, one primary action. | Card, Badge, Button | APR-01, ON-07, CC-01 | FE#1 | **Decided** (§18) |
| 3.2 | `ApprovalCardWithDiff` | Full review: diff against the last approved version, quality results, AI provenance, comments. | Card, Tabs (text, media, diff), Collapsible | APR-02 | FE#1 | **Decided** (persona P2: "what changed since the last approval") |
| 3.3 | `DecisionBar` | Approve, request changes, reject. Each decision requires the version the reviewer saw; disabled offline (R4) with the reason; reject and request-changes require a comment. Sticky on phones, above the fold on desktop. | Button, Textarea, AlertDialog | APR-02, EXT-01 | FE#1 | **Proposed** |
| 3.4 | `CommentThread` | Comments on a version. Plain text only (untrusted text, architecture §14). | Textarea, Avatar, ScrollArea | APR-02, EXT-01 | FE#1 | **Proposed** |
| 3.5 | `PolicyDecisionNote` | Explains why content was held, blocked or allowed: the rule that applied, the actor (policy engine), and what to do. | Alert, Popover | APR-02, AUT-01, PUB-02, AUD-02 | FE#1 | **Decided** (§4 policy engine; audit) |
| 3.6 | `AutonomyModeSelector` | Three modes with plain labels (R5): "Draft for me" (Copilot), "Ask before posting" (Assisted, default after onboarding), "Post on its own within limits" (Controlled, later). Shows what each allows, in one sentence. | RadioGroup (card style), Badge, Tooltip | AUT-01, ON-06 | FE#1 | **Decided** (modes §4); **Proposed** labels (R5, UX F5); Controlled mode **Later** |
| 3.7 | `AutonomyMatrix` | Matrix of scope (workspace, channel, content type) by action (draft, schedule, publish, reply). Each cell shows the mode. Changes apply on save with a summary. | Table, Select (in cell), Dialog for summary | AUT-01 | FE#1 | **Decided** (§4 "per workspace, channel, content type and action") |
| 3.8 | `PauseControl` | Emergency pause at the chosen scope: tenant, workspace, channel, campaign. Confirmation names what will stop. Always reachable in the header. Resume requires the same scope. | Button (destructive), AlertDialog, Select (scope) | Shell header, CC-01, AUT-01 | FE#1 | **Decided** (§4 emergency pause at every level) |
| 3.9 | `PauseBanner` | Persistent banner when any scope the user can see is paused. Names the scope and who paused it. | Alert | Shell, all content screens | FE#1 | **Decided** (pause visible) |
| 3.10 | `PauseHistory` | List of pause and resume events with actor and reason. | Table | AUT-01 | FE#1 | **Proposed** |
| 3.11 | `ApproverPicker` | Choose approvers by role or person. Shows external approvers separately (persona P5). | Command, Badge, Popover | APR-03, ON-06 | FE#1 | **Proposed** (external approver model **Gap** G-FE-13) |
| 3.12 | `PolicyRuleList` | List of approval rules: who approves, which channels and content types, quiet hours. Read-only in v1 beyond simple edits. | Table, Switch, Dialog | APR-03 | FE#1 | **Decided** (§7 `/policies`) |
| 3.13 | `PostingWindowPicker` | Choose days and times for posting. Shows the workspace timezone. | Toggle group, Select | ON-06, AUT-01 | FE#1 | **Decided** (§9 posting windows) |
| 3.14 | `UsageLimitInput` | Sets the usage limit for the workspace or client, with the plan allowance as the maximum. | Slider, Input, Alert | ON-06, AG-03 | FE#2 | **Decided** (§12 entitlements) |
| 3.15 | `ExternalApprovalCard` | Single-request approval for an external approver. Preview first, one primary action, comment on demand, expiry shown. | Card, Button, Textarea | EXT-01 | FE#1 | **Proposed** |
| 3.16 | `ExpiredLinkState` | Explains a used or expired approval link and how to ask for a new one, without revealing the request contents. | Card, Button | EXT-01 | FE#1 | **Proposed** |

---

## 4. Platform, channels and capabilities

| # | Component | Purpose | Built on | Used on | Owner | Status |
|---|---|---|---|---|---|---|
| 4.1 | `CapabilityBadge` | One capability state for one account and action: `supported`, `pending_platform_approval`, `not_permitted_for_account`, `manual_fallback`, `not_offered` (architecture §7.1). Text and icon, never colour alone. | Badge, Tooltip | CH-01, CH-03, ON-04, AN-01, INB-01 | FE#2 | **Proposed** (copy owned by UX with Integrations) |
| 4.2 | `CapabilityMatrix` | Grid of platform actions by capability state for one account. | Table, CapabilityBadge | CH-03, ON-04 | FE#2 | **Proposed** |
| 4.3 | `ConnectionHealthIndicator` | Health of one connection: `healthy`, `expiring_soon`, `reauth_required`, `rate_limited`, `broken`, `disconnected`. Shows the last checked time. | Badge, Tooltip, Popover | CH-01, CH-03, CC-01, AG-01, BR-03 | FE#2 | **Decided** (§18 connection health); **Proposed** states |
| 4.4 | `PermissionList` | Permissions actually granted, with plain labels, shown after OAuth return. Shows which ones are missing for the planned actions. | List (Card), Badge | CH-02, ON-04 | FE#2 | **Decided** (§11 "show the permissions and capabilities actually granted") |
| 4.5 | `ConnectAccountCard` | Platform card with connect action, requirement notes, and pending or manual state if approval is not yet available. | Card, Button, Badge | CH-01, CH-02, ON-04 | FE#2 | **Decided** (§20 pending or manual state) |
| 4.6 | `TokenExpiryBanner` | Appears when a token will expire soon or has expired, with the reconnect action. | Alert | Shell, CH-03 | FE#2 | **Proposed** |
| 4.7 | `OAuthReturnHandler` | Handles the return from platform OAuth: reads state, shows result, clears URL parameters. | Route component; Skeleton | CH-02 | FE#2 | **Proposed** |
| 4.8 | `IngestionStatusBadge` | Status of a knowledge source or import: queued, reading, done, failed, partial. | Badge | BR-07, ON-03 | FE#2 | **Proposed** |
| 4.9 | `ProgressStepList` (import) | Import progress as steps with counts. Live via SSE `import.progress`. | Progress, Card | ON-03 | FE#2 | **Proposed** |

---

## 5. Brand and onboarding

| # | Component | Purpose | Built on | Used on | Owner | Status |
|---|---|---|---|---|---|---|
| 5.1 | `BrandFieldWithProvenance` | One brand profile field: value, source (website, social profile, human entry), confidence band, edited-by-human marker, and history link. | Input or Textarea, Badge, Popover, Tooltip | BR-04, ON-02, ON-03 | FE#2 | **Decided** (§18 review and edit AI-extracted information); **Proposed** UI |
| 5.2 | `OnboardingStepper` | Seven steps; current, done, locked. Resume at the last saved step. Keyboard navigable. | Breadcrumb or custom list, Progress | ON-01 to ON-07 | FE#2 | **Decided** (§9, seven steps); **Proposed** UI |
| 5.3 | `SetupTypeCard` | Business or agency choice, with what each one sets up. | RadioGroup (card style), Card | ON-01, SH-02 | FE#2 | **Proposed** |
| 5.4 | `NextActionCard` | The single next best action for a brand or workspace (§9 "make the next best action obvious"). | Card, Button | BR-03, CC-01, ON-* | FE#1 (Command Centre), FE#2 (brand) | **Decided** (§9) |
| 5.5 | `BrandRuleChip` and `RuleEditor` | Do and don't rules, with examples. Prohibited claims listed with the check they feed. | Badge, Textarea, Command | BR-06 | FE#2 | **Proposed** |
| 5.6 | `ProfileCompleteness` | Percentage and missing items for a brand profile. | Progress, List | BR-01, BR-03 | FE#2 | **Proposed** |

---

## 6. Workspace, agency, roles and billing

| # | Component | Purpose | Built on | Used on | Owner | Status |
|---|---|---|---|---|---|---|
| 6.1 | `WorkspaceSwitcher` | Switch workspace within the tenant. Only memberships the user has. Resets scope (architecture §5). | DropdownMenu, Avatar | Shell header | FE#2 | **Decided** (§5 multi-tenant context) |
| 6.2 | `ClientSwitcher` | Agency client switch. Shows only permitted clients from the server. | Command (in Popover), Badge | Shell header (agency only) | FE#2 | **Decided** (§6 agency client workspaces) |
| 6.3 | `ScopeBreadcrumb` | Shows Agency, then Client, then Workspace. Each part is a link. | Breadcrumb | Shell, AG-01 | FE#2 | **Proposed** |
| 6.4 | `RoleBadge` | The role the user holds in this scope. | Badge | ST-02, shell | FE#2 | **Proposed** |
| 6.5 | `PermissionGate` | Renders children, a disabled control with reason, or nothing, from role, entitlement, capability and flag (architecture §7 order). The single place where those checks combine. | Tooltip (for reason) | Everywhere with a guarded action | FE#2 | **Proposed** |
| 6.6 | `PlanGate` and `UpgradePrompt` | Shows what the plan does not include, and the upgrade route. Never blocks a read-only view without explanation. | Alert, Dialog | BL-01, BL-02, any gated feature | FE#2 | **Decided** (§12 tiers; prices are hypotheses) |
| 6.7 | `UsageMeter` | One allowance: used, limit, reset date. Amounts in ₹ where money is shown. Warns at 80% and 100%. | Progress, Card, Chart (sparkline optional) | BL-03, AG-03, shell (summary) | FE#2 | **Decided** (§12 "meter AI generation, connected accounts and users") |
| 6.8 | `OverageNotice` | What happens at the limit (work pauses, or overage is charged), in plain words. | Alert | BL-03, AG-03 | FE#2 | **Decided** (§12 "transparent overages"); overage model **Gap** G-FE-04 |
| 6.9 | `PlanSummary` and `EntitlementList` | Current plan, included features and limits. | Card, List, Badge | BL-01 | FE#2 | **Decided** |
| 6.10 | `InvoiceTable` | Invoice list with GST invoice download. | Table, Button | BL-04 | FE#2 | **Proposed**; GST design **Gap** G-FE-04 |
| 6.11 | `MemberTable` and `InviteDialog` | Members, roles, invitations, remove. | Table, Dialog, Select, Badge | ST-02, AG-02 | FE#2 | **Decided** (§18) |
| 6.12 | `PermissionMatrix` | Read-only roles against permissions. | Table, Check icon | ST-03 | FE#2 | **Proposed**; roles **Gap** G-FE-05 |
| 6.13 | `SessionList` | Active sessions with sign out. | Table, AlertDialog | ST-04 | FE#2 | **Proposed** |
| 6.14 | `MfaSetup` | TOTP enrolment with paste-friendly code entry. | Form, InputOTP (shadcn input-otp), Alert | ST-04 | FE#2 | **Decided** (§14 MFA options); scope **Gap** G-FE-03 |
| 6.15 | `DataRequestForm` | Access, correction or deletion request under DPDP. | Form, RadioGroup, Textarea | ST-05 | FE#2 | **Decided** (§14); **Proposed** form |
| 6.16 | `ThemeProvider` and `ContrastCheck` | Applies tenant theme tokens; checks contrast on load (white-label). | Provider; Alert | Root, ST-07 | FE#2 | **Proposed**; scope **Gap** G-FE-08 |

---

## 7. Analytics, reports and inbox

| # | Component | Purpose | Built on | Used on | Owner | Status |
|---|---|---|---|---|---|---|
| 7.1 | `KpiTile` | One metric: value, change, period, and the metric's availability state. Unavailable is a state, never zero. | Card, Badge | AN-01, CC-01 | FE#2 | **Decided** (§18 baseline metrics); **Proposed** UI |
| 7.2 | `TrendChart` | Time series for a metric. Follows the dataviz rules (categorical colours, labels, accessible table alternative). | Chart (Recharts), Table (alternative) | AN-01 | FE#2 | **Proposed** |
| 7.3 | `DateRangeFilter` | Preset ranges and custom range. IST default. | Popover, Calendar, ToggleGroup | AN-01, AN-02, CAL-01 | FE#2 | **Proposed** |
| 7.4 | `PermissionLimitedNotice` | Says which metrics are unavailable because the account's permissions do not allow them. A capability state, not an error. | Alert (info) | AN-01, INB-01 | FE#2 | **Decided** (§11, §18 "reports baseline metrics available through granted APIs") |
| 7.5 | `DataTable` | Sort, filter, paginate (cursor), column visibility. Used for every table. | Table, TanStack Table, DropdownMenu | Many | FE#2 (base), FE#1 (adoption) | **Proposed** |
| 7.6 | `CsvExportButton` | Exports the current view. Shows the row count and date range in the file name. | Button | AN-02, AN-05, C-40 audit | FE#2 | **Proposed** |
| 7.7 | `ThreadList`, `ThreadView`, `SuggestedReplyEditor` | Inbox threads, a conversation, and an editable suggested reply. Reply sends only after a human action. | ScrollArea, Card, Textarea, Badge | INB-01, INB-02 | FE#1 | **Decided** (§8, §11); conditional on Meta permission |
| 7.8 | `EscalationBanner` | Shows why a message was escalated: complaint, refund, sensitive topic, low confidence, legal. | Alert | INB-02, INB-03 | FE#1 | **Decided** (§4 escalation) |
| 7.9 | `ConfidenceIndicator` | Confidence band for an AI suggestion, with text ("Low confidence: a person should reply"). | Badge, Tooltip | INB-02, CNT-02 | FE#1 | **Decided** (§8 confidence handling); **Proposed** threshold values |

---

## 8. Global and shell

| # | Component | Purpose | Built on | Used on | Owner | Status |
|---|---|---|---|---|---|---|
| 8.1 | `AppShell` | Sidebar with the 10 navigation items (screen inventory §1.1), header with scope switchers and pause control, content area, status bar with live indicator. Collapses to a bottom bar with four items and a "More" sheet on phones. | Sidebar, Sheet, DropdownMenu | All authenticated | FE#2 | **Decided** (10-item nav, §9); **Proposed** layout |
| 8.2 | `NotificationList` (drawer) | Approval requests, failed publishes, connection expiry. Each item links to the object. | Sheet or Drawer, ScrollArea, Badge | SH-08 | FE#2 | **Proposed**; channels **Gap** G-FE-19 |
| 8.3 | `NextBestActionCard` | (See 5.4.) | Card | CC-01 | FE#1 | **Decided** |
| 8.4 | `CommandPalette` | Jump to a brand, campaign, content item, or page. | Command (Dialog) | Shell | FE#2 | **Later** (after pilot) |
| 8.5 | `ToastPresenter` | Short confirmations. Never used for errors that need action. | Toast (Sonner) | All | FE#1 | **Proposed** |
| 8.6 | `ConfirmAction` | Standard confirmation for destructive or external actions. Names the object, the effect and whether it can be undone. | AlertDialog | Publish, retry, cancel, pause, remove member | FE#1 (base), FE#2 (uses) | **Proposed** |
| 8.7 | `AuditEventRow` and `AuditEventDetail` | Audit list row; detail with before and after, linked policy decision and approval. | Table, Sheet, Badge | AUD-01, AUD-02 | FE#1 | **Decided** (§16 immutable audit); **Proposed** UI |
| 8.8 | `NotFoundInScope` | Not-found presentation for an out-of-scope or missing object. Says nothing about whether it exists in another scope. | Card | Any detail route | FE#2 | **Proposed** (screen inventory R3) |

---

## 9. Build order for shared components

| Week | Components | Why this order |
|---|---|---|
| 1 to 2 | Tokens; `ResourceState`, `LoadingState`, `EmptyState`, `ErrorState`, `OfflineState`, `DisconnectedState`; `AppShell` (basic); `LiveStatusIndicator` (stub); `ConfirmAction` | Every screen needs the five states. The shell is needed for auth and routing. |
| 3 to 4 | `BrandFieldWithProvenance`; `OnboardingStepper`; `IngestionStatusBadge`; `ProgressStepList`; `DataTable`; `ProfileCompleteness` | Brand onboarding (Weeks 3 to 4) |
| 5 to 6 | `CalendarView`, `CalendarItemChip`; `PostPreview`; `CharacterCounter`; `HashtagInput`; `VariantTabs`; `QualityCheckPanel`; `AiProvenanceMarker`; `ConflictBanner`; `PermissionGate`; `CapabilityBadge` (before connectors) | Content planning (Weeks 5 to 6) |
| 7 to 9 | `ConnectionHealthIndicator`, `ConnectAccountCard`, `PermissionList`, `CapabilityMatrix`; `JobStatusTimeline`, `JobStatusPill`, `PublishRetryButton`; `PauseControl`, `PauseBanner`; `ReschedulePanel`; minimal `DecisionBar` | Connectors and publishing (Weeks 7 to 9) |
| 10 to 11 | `ApprovalCardWithDiff`, `DecisionBar` (full), `CommentThread`, `ExternalApprovalCard`; `AutonomyModeSelector`, `AutonomyMatrix`, `PolicyDecisionNote`; `MediaUploader`, `AssetPreview`; `AuditEventRow`, `AuditEventDetail` | Approval and creative (Weeks 10 to 11) |
| 12 to 13 | `KpiTile`, `TrendChart`, `DateRangeFilter`, `PermissionLimitedNotice`, `CsvExportButton` | Analytics (Weeks 12 to 13). Inbox components only if the Meta permission is approved. |
| 14 to 15 | `ClientSwitcher`, `ScopeBreadcrumb`, `PlanGate`, `UsageMeter`, `OverageNotice`, `MemberTable`, `InviteDialog`, `MfaSetup` | Agency and commercial readiness |
| 16 | Accessibility fixes across all primitives; `ThemeProvider` spike | Hardening |

---

## 10. Gaps for this inventory

| ID | Item | Owner | Close by |
|---|---|---|---|
| G-FE-03 | MFA scope for v1 (affects `MfaSetup`) | Product, Security | Week 1 |
| G-FE-04 | Overage model, GST invoice design, billing provider | Product, Finance | Week 12 |
| G-FE-05 | Role matrix (affects `PermissionMatrix`, `RoleBadge`) | Product, Security | Week 2 |
| G-FE-08 | White-label scope (affects `ThemeProvider`, `ContrastCheck`) | Product | Week 8 |
| G-FE-11 | Publish job states (affects `JobStatusTimeline`) | BE | Week 6 |
| G-FE-13 | External approver model (affects `ExternalApprovalCard`, `ApproverPicker`) | Product, Security | Week 8 |
| G-FE-19 | Notification channels (affects `NotificationList`) | Product | Week 8 |
| G-FE-26 | Media rights and consent flag (affects `AssetPreview`) | Product, Legal | Week 9 |
| G-FE-29 | Calendar library spike (affects `CalendarView`) | FE#1 | Week 4 |
| Disclosure text | Wording for AI-drafted labels (affects `AiProvenanceMarker`) | Legal, UX | Week 9 |
| Copy | Capability state copy (affects `CapabilityBadge`) | UX with Integrations | Week 6 |
