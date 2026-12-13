# Platform capability matrix

Seat: Backend/AI Engineer #2 (integrations + data). Status date: 2026-12-13.

## How to read this

- **Decided:** settled by the blueprint or brief.
- **Proposed:** our recommendation from the evidence below.
- **Gap:** unverified, or sources conflict. Each Gap names how to close it.
- **Verified** means read from an official developer page on the date shown. Anything else is from a secondary source or a community forum and is labelled as such.
- Unattended codes: **Y** = the platform API allows the action with no human in the loop, given valid permissions. **N** = the API does not allow it at all. **Assisted** = the API cannot do it, so BrandPilot produces a draft or task and a human performs it in the native app.

Sources checked 2026-12-13 (cited per row below):

| Ref | Source | URL |
|---|---|---|
| S1 | Instagram Platform, content publishing | https://developers.facebook.com/docs/instagram-platform/content-publishing/ |
| S2 | Instagram Platform, overview (login paths, permissions, token lifetimes) | https://developers.facebook.com/docs/instagram-platform/overview |
| S3 | Meta App Review FAQ | https://developers.facebook.com/documentation/resp-plat-initiatives/appreview/FAQs |
| S4 | Meta community forum, business verification delays (anecdotal) | https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-since-oct-1-2026-22-business-days-blocking-advanced-access-for-an-instagram-publishing-app-181550 |
| S5 | Threads, create posts | https://developers.facebook.com/documentation/threads/create-posts |
| S6 | Threads, get access tokens and permissions | https://developers.facebook.com/documentation/threads/get-started/get-access-tokens-and-permissions |
| S7 | LinkedIn Community Management, app review and access tiers | https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-app-review |
| S8 | LinkedIn, increasing access | https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access |
| S9 | LinkedIn UGC Post API (legacy; Posts API replaces it) | https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/ugc-post-api |
| S10 | YouTube Data API, quota and compliance audits | https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits |
| S11 | Google OAuth restricted-scope verification | https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification |
| S12 | Google CASA security assessment | https://support.google.com/cloud/answer/13465431 |
| S13 | WhatsApp Cloud API overview | https://developers.facebook.com/docs/whatsapp/cloud-api/overview |
| S14 | WhatsApp pricing (page updated 2026-09-30 per search snippet) | https://developers.facebook.com/docs/whatsapp/pricing |
| S15 | X API pricing | https://docs.x.com/x-api/getting-started/pricing.md |
| S16 | X post cap | https://docs.x.com/x-api/fundamentals/post-cap.md |
| S17 | Pinterest access tiers | https://developers.pinterest.com/docs/key-concepts/access-tiers/ |
| S18 | Google Business Profile API prerequisites | https://developers.google.com/my-business/content/prereqs |
| S19 | Google Business Profile API FAQ (14-day review, per search snippet) | https://developers.google.com/my-business/content/faq |
| S20 | TechCrunch, TikTok India (Aug 2025; government says ban stands) | https://techcrunch.com/2025/08/22/tiktok-denies-india-comeback-after-reports-of-website-going-live |
| S21 | PIB backgrounder, DPDP Rules 2025 | https://pib.gov.in/PressReleasePage.aspx?PRID=2190655 |

Note on the fetch record: S1, S2, S9 and S13 were read in full with WebFetch on 2026-12-13. The others are from search snippets only. Where the snippet is all we have, the row says so.

---

## Table A: publishing, reading and replying

| Platform / surface | Publish: image / carousel / video / reels / stories | Native scheduling | Read comments | Reply to comments | Read / send DMs | Insights | Webhooks |
|---|---|---|---|---|---|---|---|
| **Instagram, Business/Creator via Instagram Login** | Image, carousel (2 to 20 items), video, reels, stories (business accounts only). **Verified S1, S2.** | Not in the Graph API. BrandPilot schedules and publishes at the due time. **Proposed.** | `instagram_business_manage_comments`. **Verified S2.** | Same permission family. **Verified S2.** Anything beyond the permission list is Gap. | `instagram_business_manage_messages`. **Verified S2.** 24-hour window rules are Gap (not fetched). | Not listed as a separate permission on the Instagram Login page. **Gap:** confirm the insights permission and metric set. | Yes, per app. Subscribe in App Dashboard. Payload schema is Gap. |
| **Instagram, Business/Creator via Facebook Login for Business** | Same formats. Needs a Facebook Page linked to the IG account. **Verified S1, S2.** | Same as above. | `instagram_manage_comments`. **Verified S2.** | Same family. **Verified S2.** | `instagram_manage_messages`, via Messenger Platform. **Verified S2.** | `instagram_manage_insights`. **Verified S2.** | Yes. |
| **Facebook Pages** | Page posts, photo, video, reels. Page-level feed scopes are **Gap** (not fetched in this pass). | Meta's native scheduler is not read in this pass. **Gap:** confirm whether the Graph API supports scheduled Page posts (`scheduled_publish_time`). | Page comments. **Gap:** exact permission. | Gap. | Page Messenger inbox via `pages_messaging`. **Gap:** not fetched. | Page Insights. **Gap:** exact metrics and deprecations. | Yes. **Gap:** payload schema. |
| **LinkedIn, organisation pages** | Posts API replaces the legacy UGC API for posts on behalf of an org or member. Video and image support in the new API: **Gap** (only the legacy page was read, which says UGC is "best suited for ... organic video posts"). **Verified S9 (legacy only).** | No scheduling API seen. Treat as **N** natively, so BrandPilot schedules. **Proposed.** | Comments on org posts need the Community Management product. **Gap:** exact permission and product. | Same product family. **Gap.** | Messaging is not granted to the Community Management product in the sources read. **Proposed:** treat DMs as **N**. | Org share statistics. **Verified S9 (link to Organization Share Statistics, not fetched).** | Social action webhooks exist. **Development tier has push notifications disabled. Verified S7.** |
| **LinkedIn, member posting** | Member posts via the Posts API. **Gap:** whether the member product is still granted to new apps. | No. | Limited. **Gap.** | Limited. **Gap.** | **N** for DMs (no public DM API seen). **Proposed.** | Member analytics limited. **Gap.** | Gap. |
| **YouTube (channel)** | Video upload via Data API. Shorts are uploaded as videos. Community posts: **N** via API (not checked; **Gap**). Thumbnails: **Gap** (not fetched). | Upload supports a publish-at time (`status.publishAt`). **Gap:** verify on the reference page. | Comments read in YouTube Data API. **Gap:** permission and quota cost. | Reply via API. **Gap:** verify. | **N** for YouTube chat/DMs. **Proposed.** | YouTube Analytics API (separate API). **Gap:** verify scopes. | Push notifications for uploads (PubSubHubbub/WebSub). **Gap:** verify. Comment webhooks: **N** (poll). **Proposed.** |
| **WhatsApp Business Platform (Cloud API)** | **Not a posting channel** (blueprint §11 is correct). Sends template messages, session messages and media. **Verified S13.** | Not applicable. Scheduled sends are BrandPilot's job. | Inbound messages are the equivalent. **Verified S13 (messages are the product).** | Reply within the 24-hour window or with a template. **Verified S13 (templates outside the window).** | Yes, within the messaging rules. **Verified S13.** | Limited to message status and conversation analytics. **Gap:** verify metrics. | Yes (inbound messages and status). **Verified S13 (webhooks are part of Cloud API; payload not fetched).** |
| **X / Twitter** | Text, image, video, poll. **Gap:** media formats under current pricing. | **N** (BrandPilot schedules). **Proposed.** | Replies and mentions. **Gap:** endpoint cost on pay-per-use. | Reply via post endpoint. **Gap:** cost. | Direct messages. **Gap:** availability and cost. | Post metrics. **Gap:** cost and fields. | Account Activity API. **Gap:** availability on current pricing. |
| **Google Business Profile** | Local posts (updates, offers, events). **Gap:** exact types and media limits (not fetched). | **N** natively. **Proposed.** | Reviews. **Gap:** endpoint and permission. | Reply to reviews. **Gap:** verify. | **N** (no messaging API seen). **Proposed.** | Performance API. **Gap:** verify. | Gap. |
| **Pinterest** | Pins (image, video). Boards. **Gap:** carousel and reels support (not fetched). | **Gap.** Assume **N** until verified. | Pin comments. **Gap.** | Gap. | **N** (not checked). **Proposed.** | Pin and account analytics. **Gap.** | Gap. |
| **Threads** | Text, image, video, carousel, and reply-approval flows. **Verified S5 (partial, from search snippets; create-posts page not fully fetched).** | Gap. Treat as **N**. | Replies (`threads_manage_replies`). **Gap:** exact. | Yes, with `threads_manage_replies` (page conflict; see below). **Gap.** | **N** (no DM API seen). **Proposed.** | Threads insights. **Gap.** | Gap. |
| **TikTok** | Content Posting API exists for other markets. **India: not available to users.** | Gap. | Gap. | Gap. | Gap. | Gap. | Gap. |

## Table B: governance, access and limits

| Platform / surface | Required permissions / scopes | App Review / business verification | Access tier and cost | Rate limits | Token lifetime and refresh | India availability | Can it be unattended? |
|---|---|---|---|---|---|---|---|
| **Instagram, Instagram Login** | `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_comments`, `instagram_business_manage_messages`. **Verified S1, S2.** | Standard Access covers accounts you own or manage, or testers with roles. Advanced Access (needed for customers' accounts) requires App Review and Business Verification. **Verified S2.** | API access itself has no fee in the sources read. **Gap:** confirm. | 100 API-published posts per 24 hours (S1 says 100 in one place and 50 in another; **conflict, Gap**). | Short-lived token 1 hour. Long-lived token 60 days, refreshable. **Verified S2.** | Available. Users can connect Indian business accounts. | **Y** for publish (with approval gate in product). **N** for DMs without Advanced Access. **Assisted** for any action blocked by permission. |
| **Instagram, Facebook Login for Business** | `instagram_basic`, `instagram_content_publish`, `pages_read_engagement`, plus `instagram_manage_comments`, `instagram_manage_messages`, `instagram_manage_insights`. **Verified S2.** | Same as above. | Same. | Same. | Token types: Facebook User or Page tokens. Lifetime: **Gap** (not stated on fetched page). | Available. | Same as above, with a Facebook Page required. |
| **Facebook Pages** | **Gap** (Page permissions not fetched). | Same review model. **Gap.** | Gap. | Gap. | Gap. | Available. | Gap. |
| **LinkedIn, organisation** | Community Management product: `w_organization_social` for posting, comments and likes; `r_organization_social` for analysis. **Verified S7 (product page).** | Development tier needs a verified business email and an approved use case. Standard tier needs a verified organisation, a verified domain, a page verified for the same organisation, a privacy policy and a screen recording. **Verified S7.** | Development tier: 500 API calls per app per day. Standard tier: separate application. Cost: **Gap.** | Development: 500 calls per 24 h (S7). Standard: **Gap.** | **Gap.** | Available (LinkedIn is global). Indian org pages: no special rule seen. | **Assisted** for most actions until Standard tier. **Y** for publish after approval (pending Gap). |
| **LinkedIn, member** | `w_member_social`. **Verified S7 (page).** | Gap. | Gap. | Gap. | Gap. | Available. | **Assisted** until verified. |
| **YouTube** | YouTube Data API scopes: `youtube.upload`, `youtube` or `youtube.readonly`, `youtube.force-ssl`. **Gap:** which are restricted vs sensitive. | Google OAuth app verification for sensitive scopes. CASA security assessment for restricted scopes stored on servers. **Verified S11, S12 (general rule); YouTube classification is Gap.** | Default quota 10,000 units per day per project. Extra quota needs an audit (Audit and Quota Extension Form). **Verified S10.** Assessor fees and timing: **verified on Google Health page only** (USD 500 to 4,500; 2 to 3 weeks for tier 2; 4 to 6 weeks for tier 3). Applies to YouTube: **Gap.** | 10,000 units per day default (S10). Upload cost per call: **Gap** (verify unit cost). | OAuth refresh token. **Gap:** refresh-token expiry in Testing mode and on revocation was not verified; a commonly cited 7-day limit for unverified apps is unconfirmed. | Available. | **Y** for upload after approval and quota. **N** for comment replies without verification. |
| **WhatsApp Cloud API** | Business portfolio, WhatsApp account, Messaging account, business app, access token. **Verified S13.** | Portfolio verification unlocks higher throughput and official business account status. **Verified S13 (not a hard gate).** Template approval required. **Verified S13.** | Per delivered message (marketing, utility, authentication, service; volume tiers on utility and authentication). **Verified S14 (structure).** **Rates conflict:** Oct 2026 India rates reported as marketing about INR 0.86 and utility/authentication about INR 0.115 (plus GST). Several sources list higher figures. **Gap:** read the Meta rate card for India before pricing. | Default throughput up to 80 messages per second per number. Unique-user messaging limits per 24 h at portfolio level. **Verified S13.** | System user token (long-lived). Gap: exact lifetime. | Available. Consumer-facing messages need opt-in. | **Y** for template and session messages within rules and opt-in. **N** for posting. |
| **X / Twitter** | Gap (not fetched in detail). | Gap. | **Pay-per-use model** on the official pricing page (read on 2026-12-13). Legacy Basic and Pro: status conflicts in third-party sources (**Gap**). Per-resource pricing (e.g. Posts: Read at USD 0.005 per resource per official search snippet). | Post cap (S16). Gap: current numbers. | Gap. | Available, but the cost model makes it expensive for SME volume. | **Y** for publish if budget allows. **Gap:** replies and DMs cost. |
| **Google Business Profile** | Business Profile APIs; scope and endpoint names not fetched. **Gap.** | Application for Basic API Access via contact form. **Verified S18, S19.** Access is per Google Cloud project and per profile. **Verified S18.** | Free to apply (no fee seen). Gap: review SLA (FAQ says 14 days, per snippet). | Gap. | Gap. | Available (Indian listings). | **Y** for posts after approval. **Gap** for reviews. |
| **Pinterest** | Gap. | Trial vs Standard access. Standard access requires a demo video and manual review. **Verified S17 (tier table).** Review time: **Gap** (forum posts report slow or denied reviews). | Free per third-party guides. **Gap:** confirm on the official page. | Trial: 1,000 requests per day (third-party). Standard: **Gap** (sources disagree). | Gap. | Available. | **Assisted** until Standard access and verification. |
| **Threads** | `threads_basic` (all calls), `threads_content_publish` (publish), `threads_manage_replies` (replies). **Conflict:** the create-posts page omits `threads_manage_replies`, the overview page includes it. **Gap:** resolve against the current permissions reference. **Verified S5, S6 (partial).** | App must be published and each permission approved through App Review. Before approval, only the app's own accounts and tester accounts can post. **Verified S6.** | Free per the sources read. **Gap:** confirm. | Gap. | Permission grants last 90 days for public profiles. Private profiles must re-grant after expiry. **Verified S6.** | Available (Threads app is global). Gap: check Indian availability. | **Y** for publish after approval. **N** for DMs. |
| **TikTok** | Not applicable in India. | Not applicable. | Not applicable. | Not applicable. | Not applicable. | **Not available.** Government says the ban remains in force. **Verified S20 (August 2025 reporting); Gap:** the December 2026 status was only read from a secondary source. | **N** for Indian users. |

## Cross-platform flags

1. **Meta is the only channel where the blueprint's plan (Meta connector in weeks 7–9) is plausible at all.** The other channels have approval paths that are slower, costlier, or not yet verified.
2. **The conflicts are real.** Three points disagree between sources, and each needs an official check before any customer-facing promise: Instagram publish rate limit (100 versus 50 per 24 h), Threads `threads_manage_replies`, and WhatsApp India rates.
3. **Permission scope is the product, not the API.** The matrix says what the API could do. What BrandPilot can promise depends on which permissions the app has been approved for, and which accounts it serves (own versus customer accounts).

---

## Recommended MVP channel sequence

**Proposed.** Reasoning follows the blueprint's own rule ("one reliable publishing integration" first, §19) and the sources above.

| Order | Channel | Scope for MVP | Why this position |
|---|---|---|---|
| 1 | **Instagram Business/Creator (Instagram Login)** plus **Facebook Pages** (publishing only) | Publish image, carousel, reels, stories. Comments read and reply later, after Advanced Access. DMs not in MVP. | It is the pilot channel (blueprint §13). Publishing needs the widest approval, but the publish permission set is documented and the account model is clear. Pilot works on Standard access only if the customer's admin is added to the app with a role; scale needs Advanced Access. |
| 2 | **LinkedIn organisation pages** | Publish via Posts API after Standard tier. | Development tier allows 500 calls per day, which is enough for testing, not for customers. Standard tier is a separate application with a verified organisation. Start the application in week 0. |
| 3 | **YouTube** | Upload video (including Shorts) with publish-at time. | Upload fits the video-heavy plan. Quota is the constraint, and the Google verification path needs a quota audit. |
| 4 | **Google Business Profile** | Local posts only. | It fits interiors businesses (local search). Basic access application is cheap and fast to start. |
| 5 | **WhatsApp Business (Cloud API)** | Lead capture and template notifications, not posting. | It belongs in the inbox and lead flow, not the publishing flow. It needs opt-in and template approval, and India message pricing is unsettled. |
| Later | Threads, Pinterest, X | Only if design partners demand it. | Threads: permissions approved, but the reply permission is ambiguous. Pinterest: Standard access is slow and opaque. X: pay-per-use cost makes it a poor fit for SME volumes. |
| Excluded | TikTok | Not offered in India. | Government position is that the ban stands (S20). |

**Blueprint challenge.** §10 has Meta as the only connector in the MVP, and §19 says "one reliable publishing integration". That is correct for the first release. The blueprint is optimistic about timing (see the critical-path file). Do not add LinkedIn and YouTube to the plan without their own week-0 application work.

## Decisions needed

1. Does the pilot run on Standard access with a tester role on the Meta app for ZenStudios' accounts, or does Advanced Access (and its review) gate the pilot? **Proposed:** start Advanced Access review in week 0 so the pilot can run without a tester workaround.
2. Accept that comments and DMs are not in MVP for Instagram, pending Advanced Access. **Proposed:** yes.
3. Accept that LinkedIn and YouTube are post-MVP unless their applications start in week 0. **Proposed:** start the applications in week 0 but schedule the adapters after the Meta publish path ships.
