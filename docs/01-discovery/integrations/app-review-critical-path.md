# App review critical path

Seat: Backend/AI Engineer #2 (integrations + data). Status date: 2026-12-13.

Status labels: **Decided** (blueprint), **Proposed** (our plan), **Gap** (unknown; owner and close method given).

Week numbering: **W0** is the week the integrations workstream starts, which the blueprint asks for at the beginning of the program (§11, §20 P0). **Gap:** the program start date is not set in any input. Every calendar estimate below is relative to W0.

Timeline estimates are **Proposed**. Official Meta, LinkedIn, Google and WhatsApp pages give no firm review SLAs for 2026. The waits below come from forum reports and from the sources in the capability matrix. Treat them as planning ranges, not commitments.

---

## 1. Meta (Instagram and Facebook Pages)

### 1.1 Why this is the critical path

- The blueprint puts the Meta connector in weeks 7 to 9 (§10). For that to hold, Meta approval has to land before W7.
- Advanced Access is required to serve Instagram accounts that BrandPilot does not own or manage. Standard Access covers only accounts the app owner manages, or testers with roles on the app. **Verified** (S2, Instagram Platform overview, 2026-12-13).
- Advanced Access requires App Review and Business Verification. **Verified** (S2).
- For a product whose customers connect their own accounts (SMEs and agencies), Advanced Access is not optional. It is a launch gate, not a pilot detail.

**Challenge to the blueprint:** §11 says "start Meta workstreams in parallel". That is right, but the plan does not say that Advanced Access gates the product's core model, and that the review is the longest pole. §10 does not reserve time for resubmissions.

### 1.2 Step by step

| Step | Action | Output | Owner | Start | Est. duration |
|---|---|---|---|---|---|
| M1 | Create a Meta Business Portfolio under BlueMount Software Pvt Ltd. Add two admins (not one person). | Portfolio ID | Product / Integration lead | W0 | 1 day |
| M2 | Complete Business Verification in Meta Security Center: company registration (CIN), GST certificate, address proof, domain email, phone. Use documents that match the portfolio name exactly. | Verified portfolio | Integration lead, with finance for documents | W0 | Submission: 1 day. **Review: 2 to 6 weeks (Proposed).** Meta's FAQ says "a few days ... depends on the quality of documentation" (S3). Forum reports from autumn 2026 show 3 to 5+ week waits (S4). |
| M3 | Create the Meta app (type: Business). Add Instagram (Instagram Login) and Facebook Login for Business products. Set privacy policy URL, terms URL, data deletion callback URL, app icon, category, contact email. | App ID, app secret stored in vault | Backend | W0 | 2 days |
| M4 | Set up test assets: a BlueMount-owned Instagram Business account, a Facebook Page, a test IG creator account, and a second test user with a role. Link IG to Page for the Facebook Login path. | Test accounts | Product + ops | W0 | 1 week |
| M5 | Build the minimum screens needed for review: connect account, show granted permissions, publish a post, show status. These must work without any customer-only data. | Working reviewer flow on staging | Frontend + backend | W1 to W4 | 3 weeks, in parallel with M2 |
| M6 | Record a screencast for each permission requested. Each one shows the exact in-app step that uses the permission, with the user consent screen, the data displayed, and the result. Include the app's privacy and deletion links. | Per-permission video, under the platform's size and length limits (**Gap:** check current limits in the App Review docs) | Product designer + QA | W4 | 1 week |
| M7 | Write reviewer notes: step-by-step instructions, test account credentials (created for this purpose only, rotated after review), and the reason each permission is needed. Reviewer notes are where most rejections are decided. | Reviewer notes doc | Product + integration lead | W4 | 2 days |
| M8 | Submit Phase 1 permissions for App Review: `instagram_business_basic`, `instagram_business_content_publish`, and for the Facebook Login path `pages_show_list`, `pages_read_engagement`, `instagram_basic`, `instagram_content_publish`. Request Advanced Access in the same submission where the product requires it. | Submission ID | Integration lead | W4 (after M2 verified) | Review: **2 to 6 weeks per cycle (Proposed).** |
| M9 | Respond to any rejection within the window. Rejections usually ask for a clearer screencast, a privacy policy fix, or a reviewer step that did not work. Re-record only the failing part. | Resubmission | Integration lead | Per cycle | Plan for **2 cycles**. Each cycle adds 1 to 2 weeks (Proposed). |
| M10 | Phase 2 (after Phase 1 approval): `instagram_business_manage_comments` (read and reply). Submit as a separate review with its own screencast. | Approval | Integration lead | When Phase 1 approved | 2 to 6 weeks |
| M11 | Phase 3 (optional, later): `instagram_business_manage_messages`. Treat as a separate product decision, because it brings the 24-hour messaging window and consent rules. | Approval | Integration lead | Only if the inbox scope is confirmed | 2 to 6 weeks, plus product decision |
| M12 | Data Use Checkup and platform terms acceptance. Re-check annually. | Compliance record | Legal / founder | Before launch | Days |

### 1.3 What the reviewer will test

The reviewer needs to see the permission used in a real flow, not described. For publishing, that means: the user logs in, sees which permissions are requested, creates a post, the post goes live, and the status updates. The screencast must match the reviewer notes exactly. A mismatch is a common rejection cause (Proposed, based on general practice; **Gap:** confirm against the current App Review guidance).

### 1.4 Risks specific to Meta

- **Verification stalls.** A verification stuck in review blocks App Review submission (S4). Mitigation: use a single, clean legal entity and exact name match on every document; escalate through Meta Business Support after 14 business days (forum guidance, **Gap:** confirm the official escalation path).
- **Advanced Access for customers.** Without it, the product works only for accounts BlueMount owns or manages. The pilot can run that way only if the customer's admin is a tester or role-holder on the app. **Decision needed.**
- **Instagram publish rate limit.** Sources conflict (100 or 50 per 24 h). Design the publish queue to read `content_publishing_limit` at runtime rather than hard-code it. **Gap:** verify the figure on the reference page.
- **Token lifetime.** Long-lived tokens last 60 days and must be refreshed (S2). Refresh job must run before expiry, with a re-auth path when refresh fails.

---

## 2. LinkedIn (Community Management API and Marketing Developer Platform)

### 2.1 Access tiers

- **Development tier.** Granted on approval of a new app with a use case and a verified business email. Limited to 500 API calls per app per 24 hours, and social action push notifications are off. Integration and testing must finish within 12 months. **Verified** (S7, LinkedIn Community Management).
- **Standard tier.** A separate application. Requires a verified organisation, a verified domain, a LinkedIn Page verified for the same organisation, a valid privacy policy, and a screen recording of core functionality. **Verified** (S7, S8).
- The developer app for Community Management must be a new app that has no other API product attached (for example, not an old Advertising API app). **Verified** (S7).
- The member who uses the organisation APIs must be an admin of the LinkedIn Page. **Verified** (S7).
- **Marketing Developer Platform** (for ad or marketing products) is a separate application. **Gap:** not reviewed in this pass. Not needed for organic posting.

### 2.2 Step by step

| Step | Action | Owner | Start | Est. duration |
|---|---|---|---|---|
| L1 | Create a new LinkedIn developer app, owned by BlueMount, with the company LinkedIn Page attached and verified. Use a business email (not personal). | Integration lead | W0 | 1 day |
| L2 | Verify the organisation and a domain. Use the BrandPilot product domain once it is registered (**Gap:** product domain not yet decided; do not use an unrelated BlueMount marketing domain). | Integration lead | W0 | 1 week (Proposed) |
| L3 | Apply for Community Management API Development tier with a clear use case: organic posting to customer organisation pages on the customer's behalf, after the customer's own admin consents. | Integration lead | W0 | Days to weeks (**Gap:** no SLA published) |
| L4 | Prepare the Standard tier application: privacy policy, screen recording (publish flow with approval), verified domain, verified page. | Product + designer | W2 | 1 week |
| L5 | Submit Standard tier application. | Integration lead | W3 | **Review: 4 to 8 weeks (Proposed).** |
| L6 | Build and test publish using Development tier with BlueMount's own test org page. | Backend | W2 to W6 | 4 weeks |

**Gap:** the official pages do not state a review SLA for either tier. Close by asking LinkedIn's developer support in W0 and recording the answer.

### 2.3 Calendar consequence

LinkedIn cannot serve customers until Standard tier is granted. The Development tier is for building only. If Standard is not granted by the MVP end, LinkedIn stays **Assisted** (draft to human) in the MVP. That is consistent with the matrix.

---

## 3. YouTube (Data API and Google OAuth verification)

### 3.1 The three gates

1. **OAuth app verification** for sensitive scopes: consent screen, homepage, privacy policy, demo video, scope justification. **Gap:** the exact review SLA was not found. Proposed planning range: 2 to 6 weeks.
2. **Quota.** The default is 10,000 units per project per day. Extra quota requires a compliance audit through the YouTube API Services Audit and Quota Extension Form. **Verified** (S10).
3. **CASA security assessment** if the app stores or transmits restricted-scope data on its servers. Google requires an annual assessment by an approved third-party assessor. **Verified** for the general rule (S11, S12). **Gap:** whether any YouTube scope BrandPilot needs (`youtube.upload`, `youtube.force-ssl`, `youtube.readonly`) is classed as restricted. Close by reading the scopes page and the CASA page for the YouTube product. The 2 to 3 week (tier 2) and 4 to 6 week (tier 3) timings and USD 500 to 4,500 fee range were read from Google's Health API page, not the YouTube page. Applying them to YouTube is **Gap**.

### 3.2 Step by step

| Step | Action | Owner | Start | Est. duration |
|---|---|---|---|---|
| Y1 | Create Google Cloud project under BlueMount. Enable YouTube Data API v3. Set up OAuth consent screen with app name, logo, privacy policy, terms, authorised domains. | Backend | W0 | 1 day |
| Y2 | Decide the minimum scope set. Prefer `youtube.upload` plus the narrowest read scope. Remove any scope not used in the review flow. | Integration lead | W0 | 1 day |
| Y3 | Classify each scope (sensitive, restricted, or non-sensitive) from Google's scope list and record in the capability matrix. | Integration lead | W0 | 1 day |
| Y4 | Submit OAuth verification with the demo video and scope justifications. Until verified, the app is limited to test users and shows an unverified warning. **Gap:** the test-user cap and the refresh token behaviour in Testing mode were not verified in this pass. | Integration lead | W2 | **2 to 6 weeks (Proposed)** |
| Y5 | If restricted scopes are present, start CASA. Google's Trust and Safety team tells you when to start. Assessor is approved by Google. | Security lead | After Google's instruction | **2 to 6 weeks (Proposed)** plus fees **(Gap for YouTube)** |
| Y6 | Quota: after the app has been live and is compliant, file the Audit and Quota Extension Form. Plan for the default 10,000 units per day during pilot. | Backend | After Y4 | 2 to 4 weeks (Proposed) |

### 3.3 Calendar consequence

YouTube is achievable in the MVP window only if Y4 is submitted by W6. CASA, if triggered, adds months and cost. **Decision needed:** whether to include YouTube in MVP at all.

---

## 4. WhatsApp Business Platform (Cloud API)

### 4.1 Decisions before week 0

- **Direct Cloud API vs Solution Partner (BSP).** Direct integration means BlueMount holds the Meta business portfolio, the WhatsApp Business Account, the phone numbers and the messaging limits. A BSP onboards the customer and handles some of the setup, at a margin and with a dependency. **Gap:** the sources read do not describe BSP onboarding. Decide after talking to two BSPs. **Proposed:** start direct for BlueMount's own number first; decide BSP for customers after the pilot.
- **Business verification** for the portfolio is required for higher throughput and official business account status. **Verified** (S13). The portfolio is the same one as Meta step M2, so the two share the verification timeline.

### 4.2 Step by step

| Step | Action | Owner | Start | Est. duration |
|---|---|---|---|---|
| W1 | Create WhatsApp Business Account under the Meta portfolio. Register a dedicated business phone number (not used on WhatsApp consumer app). | Integration lead | After M2 | Days |
| W2 | Define the template set needed for MVP: lead acknowledgement, consultation booking confirmation, appointment reminder. Templates are category-classified (utility, marketing, authentication). | Product + content | W2 | 1 week |
| W3 | Submit templates for approval. Templates require approval before sending (S13). **Gap:** current approval turnaround not verified. | Integration lead | W3 | **Days to a week or more (Proposed)** |
| W4 | Define opt-in flow. The opt-in must state the business name and the intent (S13). Record consent with timestamp, source, and the text shown. | Frontend + backend | W4 | 1 week |
| W5 | Pricing check. Read Meta's India rate card for the current period before any price is shown to a customer. | Finance + integration | W5 | Days |

### 4.3 Risks

- Template rejection can delay the lead flow. Keep the template set small.
- Per-message pricing is charged per delivered message (S14). The pilot's cost model depends on the India rate card, which is **Gap** (sources disagree; see the matrix).
- WhatsApp is a messaging product. Do not market it as a posting channel (blueprint §11, matrix).

---

## 5. Calendar summary

Estimates are relative to W0. Blueprint assumes Meta connector in W7 to W9 and pilot in W16.

| Workstream | Start | Earliest realistic | Likely | Notes |
|---|---|---|---|---|
| Meta business verification | W0 | W3 | W6 | Forum evidence supports 3 to 5+ weeks (S4). |
| Meta App Review, Phase 1 (publish) | W4 | W8 | W12 | Two review cycles assumed. Depends on verification. |
| Meta Advanced Access (customer accounts) | W4 | W9 | W13 | Needed before any customer account can publish. |
| Meta comments (Phase 2) | After Phase 1 | W12 | W16 | Post-MVP unless pilot needs replies. |
| LinkedIn Standard tier | W3 | W7 | W11 | Standard is required for customers. |
| YouTube OAuth verification | W2 | W6 | W10 | CASA not included; add if restricted scope. |
| YouTube CASA (if restricted) | Per Google | W14 | W22+ | **Gap** on applicability. |
| WhatsApp templates approved | W3 | W5 | W7 | Depends on the verification path and template quality. |
| Pinterest, Threads, X, GBP | Not started | n/a | n/a | Post-MVP. GBP application is cheap and can start W0 if wanted. |

**Consequence (Proposed):** the blueprint's Meta window (W7 to W9) can be met with **Standard Access and test accounts** only. Customer accounts need Advanced Access at about W9 to W13. The pilot (W16) can run on Advanced Access if verification lands by W6. Any slip past W9 moves the pilot to a tester-role workaround, which should be called out as a pilot constraint.

## 6. What must start in week 0

| # | Item | Why now |
|---|---|---|
| 1 | Meta Business Portfolio and business verification submission | Longest pole. Everything Meta depends on it. |
| 2 | Meta app creation with final privacy policy and deletion URL | Reviewer checks these before any other step. |
| 3 | Decide BrandPilot domain and legal entity name for all verifications | A name change after verification restarts it. Brief flags the AutoPilot vs BrandPilot AI conflict. **Decision needed.** |
| 4 | LinkedIn developer app and Development tier application | Standard tier is slow and separate. |
| 5 | Google Cloud project and OAuth consent screen | Verification starts only after a complete consent screen. |
| 6 | Test accounts for every platform (owned by BlueMount) | Screencasts need them. |
| 7 | Legal documents: privacy policy, terms, DPDP-aligned notice (see data model file) | Needed by every platform. |
| 8 | Choose WhatsApp direct vs BSP | Affects which business portfolio work is needed. |

## 7. Decisions needed

1. **Pilot access model.** Standard access with tester roles, or Advanced Access before the pilot? **Proposed:** Advanced Access, started in W0.
2. **Business name and domain** for all verifications. Owner: founder. Gap: not decided.
3. **YouTube in MVP.** **Proposed:** no, unless CASA applicability is resolved in W2.
4. **WhatsApp direct or BSP.** Owner: integration lead, after two BSP conversations.
5. **Budget for CASA** if triggered. Gap: fee range was read from another Google product.

## 8. Sources

All checked 2026-12-13. Full list and per-row status are in `platform-capability-matrix.md`.

- Instagram Platform overview: https://developers.facebook.com/docs/instagram-platform/overview
- Instagram content publishing: https://developers.facebook.com/docs/instagram-platform/content-publishing/
- Meta App Review FAQ: https://developers.facebook.com/documentation/resp-plat-initiatives/appreview/FAQs
- Meta community forum, verification delays (anecdotal): https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-since-oct-1-2026-22-business-days-blocking-advanced-access-for-an-instagram-publishing-app-181550
- LinkedIn Community Management app review: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-app-review
- LinkedIn increasing access: https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access
- YouTube quota and compliance audits: https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits
- Google restricted-scope verification: https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification
- Google CASA security assessment: https://support.google.com/cloud/answer/13465431
- WhatsApp Cloud API overview: https://developers.facebook.com/docs/whatsapp/cloud-api/overview
- WhatsApp pricing: https://developers.facebook.com/docs/whatsapp/pricing
