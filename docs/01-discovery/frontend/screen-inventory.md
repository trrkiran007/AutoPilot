# Screen inventory: BrandPilot AI v1 (frontend)

**Seats:** Frontend Engineer #1 (content operations, FE#1) and Frontend Engineer #2 (platform, FE#2)
**Date:** 2026-12-13 · **Status:** Proposed for review by Product, UX and Architect

**Legend:** **Decided** = blueprint or business already settled it. **Proposed** = our recommendation. **Gap** = unknown; owner and closing method named in `fe-work-breakdown.md` §6 (gap register).

**Sources:** Blueprint §3, §4, §5, §7, §9, §13, §18, §20 (`docs/00-inputs/BrandPilot_AI_Product_Blueprint_and_Development_Plan.pdf`); `docs/01-discovery/BRIEF.md`; `docs/01-discovery/ux/personas-and-jobs.md` (personas P1 to P5, findings F1 to F8); `docs/01-discovery/integrations/platform-capability-matrix.md` (Meta is the only MVP channel); `docs/01-discovery/qa/test-strategy.md`.

---

## 1. Scope rules that shape every screen

| # | Rule | Status | Why |
|---|---|---|---|
| R1 | Every tenant-scoped route carries the workspace in the URL: `/w/:workspaceSlug/...`. Agency client scope is held in the same slug space (a client is a workspace). | **Proposed** | Deep links are explicit about tenant and client. Makes cache isolation and support tickets easier. See `frontend-architecture.md` §5. |
| R2 | Each screen renders through the shared `ResourceState` primitive, so all five states (Loading, Success, Empty, Error, Offline/Disconnected) are handled the same way. | **Decided** by team standard (the same rule is used in the Chintu consumer app); **Proposed** here | Blueprint §20 asks for working, reviewable flows. Five states are the minimum for a trust-first product. |
| R3 | Out-of-scope or unauthorised resources return "not found" in the UI, with no hint that the record exists. | **Proposed** | Blueprint §14 tenant isolation; agency client boundaries. |
| R4 | Approval and publish actions are never queued while offline. They are disabled with a reason. | **Proposed** | An approval must bind to one exact content version. A queued approval could land on a version the approver never saw. |
| R5 | Mode labels in the UI use plain words, not the blueprint's internal names. | **Proposed** (from UX finding F5) | Blueprint §4 names are Copilot, Assisted Autopilot, Controlled Autopilot. P1 and P5 read "autopilot" as "it posts without me". UI labels: "Draft for me", "Ask before posting", "Post on its own within limits". Product to confirm (Gap G-FE-14). |
| R6 | Roles used in this inventory are a working set. Blueprint does not define a role matrix. | **Gap** G-FE-05 | Owner: Product with Security. Until closed, use: Owner, Admin, Editor, Approver, Viewer, External approver (scoped link), Agency owner, Account manager. |

### 1.1 Mapping to the blueprint's 10-item navigation (§9)

The blueprint lists 10 navigation items. Three v1 capabilities have no nav slot: the publishing queue, autonomy controls and the audit trail.

| Nav item (§9) | Screens | Note |
|---|---|---|
| 1. Home / Command Centre | CC-01 | |
| 2. Brands and workspaces | BR-*, WS-01, AG-* | Agency client list sits here. |
| 3. Calendar and campaigns | CAL-01, CMP-*, PUB-01 to PUB-03 | **Proposed:** publishing queue is a tab under Calendar. |
| 4. Create / Creative Studio | STU-* | |
| 5. Approvals | APR-*, EXT-01 (external, no nav), AUT-01 | **Proposed:** autonomy is a tab under Approvals, because approval rules and autonomy are one decision surface. |
| 6. Social Inbox | INB-* | Conditional. See §4. |
| 7. Trends and insights | AN-06, AN-07 | Later. Gap G-FE-16. |
| 8. Analytics and reports | AN-01 to AN-05 | |
| 9. Connected channels | CH-* | |
| 10. Settings, team, billing, usage | ST-*, BL-*, AUD-01, AUD-02 | **Proposed:** audit trail lives under Settings, and every item links to it. |

**Gap:** Blueprint §9 does not place the publishing queue, autonomy controls or audit trail. Product and UX to confirm the placement above.

---

## 2. Route inventory

Columns: **Purpose and primary role** states who it is for. **Data** names the blueprint §7 resource families (or §6 entities where §7 is silent). **RT** is the real-time need: `J` job status stream, `H` connection health, `M` inbox messages, `A` approval changes, `-` none. **v1** is `Yes` (pilot or acceptance criteria §18), `Cond` (conditional on platform access), `Cut?` (v1 by default, first candidate to defer if capacity is short, see `fe-work-breakdown.md` §4), or `Later`.

Roles: **OWN** owner, **ADM** admin, **EDT** editor or marketer, **APR** internal approver, **VWR** viewer, **EXT** external approver, **AGO** agency owner, **AAM** agency account manager.

### 2.1 Platform, shell and auth (owner: FE#2)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| SH-01 | `/login` | Sign in. All roles. | AuthForm, paste-friendly OTP field, MFA step (if enabled) | `/auth` | - | Yes | **Proposed**; MFA scope **Gap** G-FE-03 |
| SH-02 | `/signup` | Create account and organisation (business or agency). | SignupForm, setup-type selector | `/auth`, `/tenants` | - | Yes | **Proposed** |
| SH-03 | `/verify-email` | Confirm email, resend. | VerifyState | `/auth` | - | Yes | **Proposed** |
| SH-04 | `/forgot-password`, `/reset-password` | Reset password. | AuthForm | `/auth` | - | Yes | **Proposed** |
| SH-05 | `/invite/:token` | Accept invitation to a workspace. All roles. | InvitationAccept, role preview | `/members` (invitations) | - | Yes | **Proposed** |
| SH-06 | `/` (after sign-in) | Landing: lists workspaces, opens last used. | WorkspacePicker | `/workspaces`, `/me` | - | Yes | **Proposed** |
| SH-07 | `/404`, `/500`, `/offline` | Not found, unexpected error, app-level offline. | ErrorPage, OfflinePage | none | - | Yes | **Proposed** |
| SH-08 | Notification drawer (shell, not a route) | Approval requests, failed publishes, connection expiry. | NotificationList | Notifications (**Gap** G-FE-19) | A, H | Yes (minimal) | **Proposed** |

### 2.2 Onboarding wizard (shell: FE#2; step content noted per step)

The blueprint has 7 steps (§9) and a first-run milestone (§20). The wizard can be resumed at any step. Each step saves before moving on.

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Owner | Status |
|---|---|---|---|---|---|---|---|---|
| ON-01 | `/onboarding/setup` | Step 1. Organisation, setup type (business or agency). OWN. | OnboardingStepper, SetupTypeCard | `/tenants`, `/workspaces`, onboarding progress (**Gap** G-FE-20) | - | Yes | FE#2 | **Decided** (steps); **Proposed** (route) |
| ON-02 | `/onboarding/brand` | Step 2. Brand name, website, industry, audience, products, geography, objectives. OWN, EDT. | BrandBasicsForm | `/brands`, `/brand-profiles` | - | Yes | FE#2 | **Decided** (fields §9) |
| ON-03 | `/onboarding/import` | Step 3. Import public brand information and social profiles, show progress, then review. | ImportProgress, BrandFieldWithProvenance | `/brand-knowledge`, ingestion job (**Gap** G-FE-06) | J | Yes | FE#2 | **Decided** (§9 "import where permitted") |
| ON-04 | `/onboarding/connect` | Step 4. Connect one account; show granted permissions; pending or manual state if approval is not yet available (§20). | ConnectAccountCard, CapabilityBadge, PermissionList | `/social/connections`, `/social/capabilities` | H | Yes | FE#2 | **Decided** (§9, §20) |
| ON-05 | `/onboarding/plan` | Step 5. Review a sample content plan and a few drafts. | PlanPreview, DraftCard | `/campaigns`, `/content-items` | - | Yes | FE#1 | **Decided** (§9) |
| ON-06 | `/onboarding/governance` | Step 6. Approval roles, posting windows, autonomy mode, usage limits. | ApprovalRoleSetup, PostingWindowPicker, AutonomyModeSelector, UsageLimitInput | `/policies`, `/members` | - | Yes | FE#1 (autonomy and policy components), FE#2 (limits) | **Decided** (§9); mode labels **Proposed** (R5) |
| ON-07 | `/onboarding/first-post` | Step 7. Approve the first post and watch it publish. Ends the wizard. | ApprovalCard, JobStatusTimeline | `/content-items`, `/publish-jobs` | J | Yes | FE#2 shell, FE#1 components | **Decided** (§9 "first approved post goes live") |

**Blueprint challenge (onboarding):** §20 asks for an AI-generated brand profile to be reviewable within the first two weeks. §10 puts "Brand & AI foundation" in Weeks 3 to 4. Either the review screen (ON-03, BR-04) moves into Week 2, or the milestone changes. **Gap** G-FE-21. Owner: Product and Engineering lead.

### 2.3 Brands and workspaces (owner: FE#2)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| BR-01 | `/w/:ws/brands` | List brands in workspace. OWN, ADM, EDT, VWR. | BrandCard, ProfileCompleteness | `/brands` | - | Yes | **Proposed** |
| BR-02 | `/w/:ws/brands/new` | Create brand. | BrandBasicsForm | `/brands` | - | Yes | **Proposed** |
| BR-03 | `/w/:ws/brands/:brandId` | Brand overview: completeness, connected accounts, next best action. | NextActionCard, ConnectedAccountsStrip | `/brands`, `/social/accounts` | H | Yes | **Proposed** |
| BR-04 | `/w/:ws/brands/:brandId/profile` | Review and edit AI-extracted profile. Every field shows its source and whether a human edited it. | BrandFieldWithProvenance, SaveBar | `/brand-profiles`, `/brand-profiles` versions | - | Yes | **Decided** (§18 "review and edit AI-extracted information") |
| BR-05 | `/w/:ws/brands/:brandId/profile/history` | Version history and diff, restore. | VersionList, DiffView | `/brand-profiles` versions (`brand_voice_versions`) | - | Yes | **Decided** (§18 "retain version history") |
| BR-06 | `/w/:ws/brands/:brandId/rules` | Do and don't rules, prohibited claims, example copy. | RuleEditor, RuleChip | `/brand-rules` | - | Yes | **Proposed** (feeds Quality checks, §8) |
| BR-07 | `/w/:ws/brands/:brandId/knowledge` | Knowledge sources: add URL or file, see ingestion status. | SourceList, IngestionStatusBadge | `/brand-knowledge` | J | Cut? | **Proposed** |
| WS-01 | `/w/:ws/workspaces` | Workspaces in the tenant: list, create, rename. OWN, ADM. | WorkspaceTable | `/workspaces` | - | Yes | **Proposed** |

### 2.4 Agency (owner: FE#2)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| AG-01 | `/agency/clients` | Client workspaces list with status and attention flags. AGO, AAM. | ClientTable, ScopeBreadcrumb | `/agency-clients` | H | Yes | **Decided** (§6, §7); **Proposed** (layout) |
| AG-02 | `/agency/clients/new` | Create client workspace with its own brands, members and limits. AGO. | ClientForm | `/agency-clients`, `/workspaces` | - | Yes | **Proposed** |
| AG-03 | `/agency/usage` | Usage per client against agency allowance. AGO. | UsageMeter per client | `/analytics` or `usage_events` | - | Cut? | **Proposed**. Margin view is **Gap** G-FE-04 |

### 2.5 Connected channels (owner: FE#2)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| CH-01 | `/w/:ws/channels` | Connected accounts with health and capability summary. OWN, ADM. | ConnectionHealthIndicator, CapabilityBadge | `/social/connections`, `/social/accounts` | H | Yes | **Decided** (§18) |
| CH-02 | `/w/:ws/channels/connect/:platform` | Start OAuth; handle return; show what was granted. | OAuthReturnHandler, PermissionList, PendingState | `/social/connections`, `/social/capabilities` | H | Yes | **Decided** (§11 "show permissions actually granted") |
| CH-03 | `/w/:ws/channels/:accountId` | Account detail: permissions, capability matrix, token expiry, reconnect, pause this account. | CapabilityMatrix, TokenExpiryBanner | `/social/accounts`, `/social/capabilities` | H | Yes | **Proposed** |

### 2.6 Analytics and reports (owner: FE#2)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| AN-01 | `/w/:ws/analytics` | Baseline overview: KPI tiles, date range, channel filter. Shows which metrics the granted permissions allow. | KpiTile, DateRangeFilter, PermissionLimitedNotice | `/analytics`, `metric_snapshots` | - | Yes (reduced) | **Decided** (§18 "baseline metrics"); scope **Gap** G-FE-07 |
| AN-02 | `/w/:ws/analytics/posts` | Post performance table, sort, CSV export. | DataTable, CsvExportButton | `/published-posts`, `post_metrics` | - | Yes | **Proposed** |
| AN-03 | `/w/:ws/reports` | List of saved reports. | ReportList | `/reports` | - | Cut? | **Proposed** |
| AN-04 | `/w/:ws/reports/new` | Baseline report builder. | ReportBuilder | `/reports` | - | Cut? | **Proposed** |
| AN-05 | `/w/:ws/reports/:reportId` | View a report, export CSV. | ReportView | `/reports` | - | Cut? | **Proposed** |
| AN-06 | `/w/:ws/trends` | Trend monitoring for permitted sources. | TrendCard | `/trends` | - | Later | **Gap** G-FE-16 (not in roadmap) |
| AN-07 | `/w/:ws/recommendations` | Analytics Agent recommendations with reason and confidence. | RecommendationCard | `/recommendations` | - | Later | **Gap** G-FE-16 |

### 2.7 Settings, team and billing (owner: FE#2)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| ST-01 | `/w/:ws/settings/organisation` | Organisation name, legal details, GSTIN. OWN, ADM. | OrgForm, GstinInput | `/tenants` | - | Yes | **Proposed** |
| ST-02 | `/w/:ws/settings/team` | Members, invitations, remove, change role. | MemberTable, InviteDialog, RoleSelect | `/members` | - | Yes | **Decided** (§18 "invite users with defined roles") |
| ST-03 | `/w/:ws/settings/roles` | Read-only permission matrix. Custom roles later. | PermissionMatrix | `/policies` (roles, **Gap** G-FE-05) | - | Yes | **Proposed** |
| ST-04 | `/w/:ws/settings/security` | Active sessions, sign out other sessions, MFA setup. | SessionList, MfaSetup | `/auth` | - | Yes (MFA is Cut?) | **Decided** (§14 "MFA options"); scope **Gap** G-FE-03 |
| ST-05 | `/w/:ws/settings/privacy` | Data requests (access, correction, deletion) under DPDP. | DataRequestForm | data-request endpoint (**Gap** G-FE-22) | - | Yes | **Decided** (§14); form **Proposed** |
| ST-06 | `/w/:ws/settings/notifications` | Email preferences for approvals and failures. | PreferenceToggle | notifications (**Gap** G-FE-19) | - | Cut? | **Proposed** |
| ST-07 | `/w/:ws/settings/white-label` | Theme, logo, domain. | ThemeEditor, ContrastCheck | `/tenants` (theme) | - | Later | **Gap** G-FE-08 |
| BL-01 | `/w/:ws/settings/billing` | Current plan, entitlements, subscription status. OWN. | PlanSummary, EntitlementList | `plan_entitlements`, `subscriptions` | - | Yes | **Decided** (§18 "usage constrained by entitlements") |
| BL-02 | `/w/:ws/settings/billing/plans` | Plan comparison; upgrade through hosted checkout. | PlanCompare, UpgradeGate | `plan_entitlements` | - | Yes | **Decided** prices are hypotheses (§12); provider **Gap** G-FE-04 |
| BL-03 | `/w/:ws/settings/billing/usage` | Meters: AI generation, connected accounts, seats; overage in ₹. | UsageMeter, OverageNotice | `usage_events` | - | Yes | **Decided** (§12 "meter AI generation") |
| BL-04 | `/w/:ws/settings/billing/invoices` | Invoices and GST invoice download. | InvoiceTable | `invoices` | - | Cut? | **Gap** G-FE-04 (GST design) |

### 2.8 Command Centre and content operations (owner: FE#1)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| CC-01 | `/w/:ws` | Home. Surfaces work awaiting approval, failed connections, upcoming posts, inbox items, performance, recommendations (§9). Emergency pause is always reachable. | NextBestActionCard, ApprovalsWaitingWidget, FailedItemsWidget, UpcomingPostsWidget, PerformanceWidget, PauseControl | `/dashboard` summary (**Gap** G-FE-10), `/approvals`, `/publish-jobs`, `/calendar` | J, H, A | Yes (inbox and recommendation widgets Cond or Later) | **Decided** (§9); widgets **Proposed** |
| CAL-01 | `/w/:ws/calendar` | Month, week and list views of planned and scheduled items, filtered by brand, channel and campaign. Drag to reschedule, with keyboard alternative. | CalendarView, CalendarItemChip, ReschedulePanel, PostingWindowBand | `/calendar`, `/content-items`, `/publish-jobs` | J | Yes | **Decided** (§9 calendar); **Proposed** (views) |
| CMP-01 | `/w/:ws/campaigns` | Campaign list. | CampaignTable | `/campaigns` | - | Yes | **Decided** (§7 `/campaigns`) |
| CMP-02 | `/w/:ws/campaigns/new` | Campaign brief wizard: goals, audience, offers, dates, pillars. | BriefWizard, PillarEditor | `/campaigns`, `/creative-briefs` | - | Yes | **Decided** (§5 M2 "campaign brief") |
| CMP-03 | `/w/:ws/campaigns/:campaignId` | Campaign detail with tabs: brief, pillars, content, calendar slice. | Tabs, CampaignSummary | `/campaigns`, `/content-items` | - | Yes | **Proposed** |
| CNT-01 | `/w/:ws/content` | Content items and drafts, filter by status and channel. | DataTable, StatusBadge, AiDraftedMarker | `/content-items` | - | Yes | **Proposed** |
| CNT-02 | `/w/:ws/content/:itemId` | Editor: per-platform variants, character limits, previews, quality checks, provenance, save with version check. Submit for approval. | VariantTabs, CharacterCounter, PostPreview, QualityCheckPanel, AiProvenanceMarker, ConflictBanner | `/content-items`, `/content-versions` | - | Yes | **Decided** (§5 "editable drafts"); **Proposed** (layout) |
| CNT-03 | `/w/:ws/content/:itemId/history` | Version history and restore. | VersionList, DiffView | `/content-versions` | - | Yes | **Decided** (§6 versioned content) |
| STU-01 | `/w/:ws/studio` | Creative Studio home: open briefs, assets, templates. | BriefList, AssetShortcut | `/creative-briefs`, `/assets` | - | Yes | **Decided** (§3 Creative Studio) |
| STU-02 | `/w/:ws/studio/briefs/:briefId` | Creative brief: concept, formats, references, linked content. | BriefForm | `/creative-briefs` | - | Yes | **Decided** (§7) |
| STU-03 | `/w/:ws/studio/assets` | Media library: resumable upload, search, tags. | AssetGrid, MediaUploader, TagInput | `/assets` | J | Yes | **Decided** (§5 "media library" in M5) |
| STU-04 | `/w/:ws/studio/assets/:assetId` | Asset detail: variants per format (1:1, 4:5, 9:16 view only), usage, rights flag. | AssetPreview, VariantList, RightsFlag | `/assets`, `asset_variants` | - | Yes | **Proposed** (rights and consent flag **Gap** G-FE-26, persona P1: client home photos) |
| STU-05 | `/w/:ws/studio/templates` | Template picker. | TemplateGrid | `/assets` (templates, **Gap** G-FE-24) | - | Cut? | **Proposed** |
| STU-06 | `/w/:ws/studio/generate` | AI image generation. | GenerateForm, CostPreview | provider (**Gap** G-FE-17) | J | Later | **Gap** G-FE-17 |
| STU-07 | `/w/:ws/studio/video` | Video brief and generation. | VideoBriefForm | provider (**Gap** G-FE-17) | J | Later | **Gap** G-FE-17 |

### 2.9 Publishing (owner: FE#1)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| PUB-01 | `/w/:ws/calendar/queue` (tab) | Publish queue: states, filters, retries, failures first. | QueueTable, JobStatusPill, RetryButton | `/publish-jobs` | J | Yes | **Decided** (§5 "publish queue", §7) |
| PUB-02 | `/w/:ws/publishing/jobs/:jobId` | Job detail: timeline, attempts, error reason, idempotency key, next step. | JobStatusTimeline, AttemptList, ErrorReasonCard | `/publish-jobs`, `publish_attempts` | J | Yes | **Decided** (§18 "visible status, retries and duplicate protection") |
| PUB-03 | `/w/:ws/publishing/posts/:postId` | Published post: lifecycle, platform link, metrics placeholder. | LifecycleTimeline, PostPreview, MetricPlaceholder | `/published-posts`, `platform_posts` | - | Yes | **Decided** (§7, §18) |

### 2.10 Approvals, autonomy and audit (owner: FE#1)

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| APR-01 | `/w/:ws/approvals` | Approval queue: role-filtered, due-soon first, batch view. APR, OWN, ADM. | ApprovalQueueTable, ApprovalCard | `/approvals` | A | Yes | **Decided** (§18) |
| APR-02 | `/w/:ws/approvals/:requestId` | Review one approval: diff against last approved version, quality results, comments, approve, reject, request changes. | ApprovalCard with diff, DecisionBar, CommentThread, PolicyDecisionNote | `/approvals`, `/approval-events`, `content_versions` | A | Yes | **Decided** (§18) |
| APR-03 | `/w/:ws/approvals/policies` | Approval rules: who approves what, by channel and content type. | PolicyRuleList, ApproverPicker | `/policies` | - | Yes (reduced) | **Decided** (§7 `/policies`) |
| AUT-01 | `/w/:ws/approvals/autonomy` (tab) | Autonomy matrix: workspace, channel, content type, action. Three modes with plain labels. Pause history. | AutonomyMatrix, AutonomyModeSelector, PauseHistory | `/policies`, `policy_decisions` (**Gap** G-FE-14) | - | Yes | **Decided** (§4 "per workspace, channel, content type and action") |
| EXT-01 | `/a/:token` | External approver page, no account. One approval request only. One-tap approve or ask for changes, with a comment. Expires. | ExternalApprovalCard, ExpiredLinkState | magic-link approval (**Gap** G-FE-13) | - | Yes for agency rollout; not required for the ZenStudios pilot if the owner has an account | **Proposed** (UX F1) |
| AUD-01 | `/w/:ws/settings/audit` | Audit trail: filter by actor, action, resource, date. | AuditTable, FilterBar | `/audit-events` (**Gap** G-FE-15), `audit_events` | - | Yes | **Decided** (§16 "immutable audit events"; §18) |
| AUD-02 | `/w/:ws/settings/audit/:eventId` | Event detail: before and after, linked policy decision and approval. | AuditEventDetail, DiffView | `audit_events`, `policy_decisions` | - | Yes | **Proposed** |

### 2.11 Social inbox (owner: FE#1, conditional)

Meta comment reads need Advanced Access. DMs are not in the MVP channel plan (`platform-capability-matrix.md`, Table B and the MVP sequence). Build these screens only after a Meta permission is approved and tested. Until then, show the disabled state in CC-01 instead.

| ID | Route | Purpose and primary role | Key components | Data | RT | v1 | Status |
|---|---|---|---|---|---|---|---|
| INB-01 | `/w/:ws/inbox` | Unified comments and messages where permitted. APR, EDT. | ThreadList, ChannelFilter, AssignmentMenu | `/inbox/threads`, `/assignments` | M | Cond | **Gap** G-FE-23 (permissions) |
| INB-02 | `/w/:ws/inbox/:threadId` | Thread with suggested reply, edit, send or escalate. | ThreadView, SuggestedReplyEditor, EscalationBanner, ConfidenceIndicator | `/inbox/threads`, `/messages`, `/reply-drafts` | M | Cond | **Decided** (§8 Engagement Agent drafts; §11 reply only where APIs allow) |
| INB-03 | `/w/:ws/inbox/escalations` | Escalated items: complaints, refunds, sensitive topics, low confidence. | EscalationQueue | `/inbox/threads` (escalation_events) | M | Cond | **Decided** (§4 escalation rules) |

### 2.12 Later (not in v1 build plan)

| ID | Route | Why later | Status |
|---|---|---|---|
| LT-01 | `/w/:ws/leads` | Lead capture and enquiry attribution (ZenStudios measures enquiries, §13). Pilot tracks enquiries manually or in the source sheet until this exists. | **Gap** G-FE-25 |
| LT-02 | `/w/:ws/autonomy/controlled` | Controlled Autopilot permissions UI. Gated on pilot evidence (§4, §19). | **Decided** (gating) |
| LT-03 | Trends, recommendations, image and video generation (AN-06, AN-07, STU-06, STU-07) | Not in §10 roadmap phases. | **Gap** G-FE-16, G-FE-17 |

---

## 3. Screen counts

| Area | Owner | IDs | v1 Yes | v1 Cut? | v1 Cond | Later |
|---|---|---|---|---|---|---|
| Platform, shell, auth (SH) | FE#2 | 8 | 8 | 0 | 0 | 0 |
| Onboarding (ON) | FE#2 shell, FE#1 steps | 7 | 7 | 0 | 0 | 0 |
| Brands and workspaces (BR, WS) | FE#2 | 8 | 7 | 1 | 0 | 0 |
| Agency (AG) | FE#2 | 3 | 2 | 1 | 0 | 0 |
| Channels (CH) | FE#2 | 3 | 3 | 0 | 0 | 0 |
| Analytics and reports (AN) | FE#2 | 7 | 2 | 3 | 0 | 2 |
| Settings, team, billing (ST, BL) | FE#2 | 11 | 8 | 2 | 0 | 1 |
| Command Centre and content (CC, CAL, CMP, CNT) | FE#1 | 8 | 8 | 0 | 0 | 0 |
| Creative Studio (STU) | FE#1 | 7 | 4 | 1 | 0 | 2 |
| Publishing (PUB) | FE#1 | 3 | 3 | 0 | 0 | 0 |
| Approvals, autonomy, external, audit (APR, AUT, EXT, AUD) | FE#1 | 7 | 7 | 0 | 0 | 0 |
| Social inbox (INB) | FE#1 | 3 | 0 | 0 | 3 | 0 |
| Later section (LT) | either | 2 | 0 | 0 | 0 | 2 |
| **Total** | | **77** | **59** | **8** | **3** | **7** |

"Cut?" means the first candidate to defer if capacity is short (see `fe-work-breakdown.md` §4). "Later" includes AN-06, AN-07, ST-07, STU-06, STU-07, LT-01 and LT-02.

---

## 4. The five states on every screen

Each screen must handle these states through shared primitives only. No screen builds its own spinner, error box or empty illustration. The primitives are specified in `component-inventory.md` §1.

| State | Primitive | Rule | Example |
|---|---|---|---|
| Loading | `LoadingState` (skeleton shaped like the final layout) | Show the skeleton only after 150 ms. Never a bare spinner over a blank screen. | CAL-01 shows the calendar grid skeleton. |
| Success | page content | Use the real data. Show "last updated" on live data. | CC-01 shows "updated 2 min ago". |
| Empty | `EmptyState` (title, one line of help, one primary action) | The action is the next best step, not a generic "Learn more". | CMP-01 empty: "Create your first campaign brief" (button). |
| Error | `ErrorState` (plain message, retry, correlation ID) | Never show raw server text or stack traces. Show the correlation ID for support. | PUB-02 error: "We could not load this job. Retry. Reference: 7f3a…" |
| Offline or disconnected | `OfflineState` (device offline) and `DisconnectedState` (integration down) | Two different states. Device offline: cached read-only data with a timestamp, actions disabled with a reason (R4). Disconnected: the integration is named, with the reconnect action. | CH-03 disconnected: "Instagram needs you to reconnect. Your posts are paused on this account." |

### 4.1 Screen-specific cases for the high-risk screens

| Screen | Empty | Error | Offline (device) | Disconnected (integration) |
|---|---|---|---|---|
| CC-01 | New workspace: onboarding next step card | Widgets fail one by one, not the whole page | Read-only summary, pause control disabled with reason | Failed-items widget names the account |
| CAL-01 | No items: "Plan the month" (generate or create) | Grid stays, banner with retry | Read-only calendar, reschedule disabled | Items on a disconnected account are marked "will not publish" |
| CNT-02 | New draft: prompt to choose a brief | Save failed: draft kept locally for this session, shown with "not saved" | Editing allowed to the local buffer, save disabled | Platform rule check unavailable: "Could not check Instagram limits right now" |
| PUB-01 | No jobs yet: "Nothing scheduled" | Queue fails: list hidden, retry | Read-only, last state shown with time | Failed jobs grouped by account, reconnect action |
| APR-02 | Version already decided: shows decided state | Diff fails: shows approved text only, with a warning | **Approve and reject disabled**, reason shown (R4) | Account for this content is disconnected: approval allowed, publish blocked with reason |
| EXT-01 | (not applicable) | Expired link: explains and asks the agency to resend | Approval disabled offline | (not applicable) |
| AUT-01 | No rules: "Start with Ask before posting for all channels" (default) | Save failed: prior rule stays in force, shown | Read-only | Account paused by connection failure shown per channel |
| CH-01 | No accounts: "Connect your first account" with permissions preview | List fails: retry | Read-only with last sync time | Expiring or broken account first, with reason |
| AN-01 | No data yet: "Metrics appear after the first post is live" | Metric fetch fails: tile shows "unavailable", not zero | Last snapshot with timestamp | "Insights not permitted for this account" (capability state, not an error) |
| INB-01 (cond) | No threads: "Comments appear once Instagram access is approved" | Fail: retry | Read-only | Account lacks comment permission: capability state, explained |
| AUD-01 | No events in range: say the range | Fail: retry | Read-only | (not applicable) |

Note the last column for AN-01 and INB-01. A missing permission is a capability state (CapabilityBadge), not an error. Blueprint §11 says never promise a capability before it is approved.

---

## 5. Real-time needs

| Screen | RT | What updates | Mechanism (see architecture §6) |
|---|---|---|---|
| CC-01 | J, H, A | Job failures, connection health, approvals waiting | SSE, invalidate scoped queries |
| CAL-01, PUB-01 | J | Job state changes move calendar chips and queue rows | SSE, targeted cache update |
| PUB-02 | J | Timeline steps | SSE; polling fallback every 2 s, backing off to 30 s |
| APR-01, APR-02 | A | Another approver decided, or content changed | SSE; if the version changed under an open review, show a conflict banner and do not silently swap text |
| CH-01, CH-03 | H | Token expiry, reconnect success | SSE |
| ON-03 | J | Import progress | SSE; polling fallback |
| INB-01, INB-02 (cond) | M | New messages | SSE; out of scope until the platform permits it |
| All others | none | Refetch on focus and on navigation | TanStack Query defaults |

---

## 6. Findings and challenges to the blueprint (screen level)

| # | Finding | Status | Consequence for the screens |
|---|---|---|---|
| S-1 | **The roadmap has FE work before approvals exist.** Publishing starts in Weeks 7 to 9 (§10). Approval centre is Weeks 10 to 11. §13 requires approval for every pilot post. | **Proposed** fix | Pull a minimal approval gate (C-19, approve or reject one post) into Weeks 8 to 9. Otherwise the pilot cannot run its own rule. |
| S-2 | **The inbox is not available in the pilot.** Comment reads need Advanced Access. DMs are not in the MVP plan. | **Decided** by the integrations matrix; **Proposed** here | Mark INB-* conditional. Keep CC-01 widget as a disabled state. Saves about 14 FE-days from the core plan. |
| S-3 | **Blueprint §7 has no resources for** autonomy and pause, audit events, onboarding progress, the realtime event stream, dashboard summary, notifications, data requests, or templates. | **Gap** G-FE-01, 10, 12, 14, 15, 19, 20, 22, 24 | Ask Architect to add them to the OpenAPI spec before Week 3. Screens cannot be built without them. |
| S-4 | **The nav has no slots for publishing, autonomy or audit.** | **Proposed** | Placements in §1.1. |
| S-5 | **Account-less approver.** UX finding F1: the approver is often a client who will not log in. | **Proposed** (UX seat) | EXT-01 added. It needs a token model, expiry, rate limits and audit (G-FE-13). Needed for the agency rollout, not for the owner-approved pilot. |
| S-6 | **Two first-run milestones disagree.** See §2.2. | **Gap** G-FE-21 | Decide before Week 2. |
| S-7 | **"Trends and insights" is in the nav but in no roadmap phase.** | **Gap** G-FE-16 | Keep AN-06 and AN-07 as Later. |
| S-8 | **Language.** The UI is English only in v1. AI drafts may mix Hindi, Telugu and English (UX F4). | **Gap** (UX F4), owner Product | Keep the UI in English. Draft language is a content setting, not a UI locale. |

---

## 7. Open items for this inventory

| ID | Item | Owner | Close by |
|---|---|---|---|
| G-FE-03 | Session model and MFA scope for v1 | Architect, Security | Week 1 (ADR) |
| G-FE-05 | Role matrix: names and permissions | Product, Security | Week 2 |
| G-FE-13 | External approver access model | Product, Security | Week 8 |
| G-FE-14 | Autonomy modes and scopes; plain labels | Product (Q-003) | Week 6 |
| G-FE-21 | First-run milestone scope (Week 2 vs Week 4) | Product, Engineering lead | Week 1 |
| G-FE-25 | Lead capture screens in v1 or later | Product | Week 4 |

Full register: `fe-work-breakdown.md` §6.
