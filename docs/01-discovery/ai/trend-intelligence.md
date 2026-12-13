# BrandPilot AI: trend intelligence sources and v1 scope

Owner seat: Backend/AI Engineer #1 (with Integrations seat for platform API facts). Blueprint sections: §3 (Trend Intelligence module), §8 (Trend Agent), §11 (platform integration), §14 (API security), §17 (platform access risk).
Status legend: **Decided**, **Proposed**, **Gap**. Date of platform facts: 2026-12-13.

## 1. Position (Proposed)

- **Decided (blueprint §3, §8):** Trend Intelligence monitors *permitted* trend sources, and the Trend Agent scores them for brand fit, freshness and opportunity.
- **Decided (README ground rules):** No scraping, no CAPTCHA defeat, no UI automation.
- **Proposed:** In v1, "trends" is mostly **brand-owned context plus a curated seasonal calendar**, with at most two licensed or official feeds. Do not build a generic social listening product. Live platform-wide trend detection is v2 and needs a licensed provider decision.

## 2. Source-by-source assessment

### 2.1 Google Trends

- **Official API status: alpha, application-only.** Google's Trends API page says "Get early access to the Google Trends API alpha" and "We're now accepting applications for alpha testers", with an application form and no public access. Checked https://developers.google.com/search/apis/trends on 2026-12-13.
- **Published data:** the page describes a rolling 5-year window, daily/weekly/monthly/yearly aggregation, country and sub-region comparison, and "consistently scaled" values. A third-party write-up describes a 1,800-day window; the official page says 5 years. Use the official page; the discrepancy is itself a reason to confirm during alpha onboarding.
- **Pricing and quotas:** none published on the page (checked 2026-12-13).
- **Unofficial access (pytrends and similar): not permitted.** Third-party sources say pytrends was archived on 17 April 2025 (not verified on GitHub in this pass; **Gap**). Any approach that scrapes the Google Trends web UI or its undocumented endpoints is scraping and is prohibited by the ground rules.
- **Verdict:** Not available as a launch dependency. Apply for alpha access now (**Gap, Owner: Product or Integrations**, since acceptance is not guaranteed and no timeline is published). Design the Trend adapter interface so Google Trends can be added later without changing the Trend Agent contract.

### 2.2 Meta (Instagram and Facebook)

Official Graph API only. Relevant to trends and competitor signals:

- **Hashtag Search (Instagram):** a professional account can query up to 30 unique hashtags in a rolling 7-day window; re-querying a hashtag already counted in the window does not add to the count. Requires instagram_basic and the Instagram Public Content Access feature, approved through App Review. Source (third-party summary, verify on Meta docs): https://apidojo.io/blog/instagram-api/graph-api-limits/ and https://www.outstand.so/blog/instagram-graph-api (checked 2026-12-13).
- **Business Discovery:** reads public business account data for a named account. Platform rate limit reported as roughly 200 calls per hour multiplied by app users (third-party; **Gap** to verify). Useful for competitor *account* monitoring only if the customer names the accounts and Meta's terms allow the use. **Proposed:** not in v1.
- **Verdict:** Hashtag Search is usable for "what is being posted about this hashtag" with a 30-per-week cap. It needs App Review approval (critical-path, blueprint §11). Build behind a feature flag; off until approved.

### 2.3 YouTube Data API

- Official, OAuth or API key, quota-based. The `videos.list` method with `chart=mostPopular` and `regionCode=IN` returns popular videos by region and category. Quota cost per call and current daily quota for a new project were **not verified** in this pass (**Gap, Owner: Integrations**; check https://developers.google.com/youtube/v3/determine_quota_cost on the day of build).
- **Proposed:** v1 uses it only for weekly category snapshots (a few calls per brand category per week), cached, which keeps quota use trivial.

### 2.4 News and publisher feeds

- **Publisher RSS/Atom feeds** that a publisher publishes for syndication are permitted to read at a polite rate, with attribution. Each feed's terms still apply (**Gap**: build a short allowlist with terms checked per feed).
- **Licensed news APIs** (for example NewsAPI-type providers) have terms that restrict commercial use on their lower tiers (**Gap**: confirm licence for commercial SaaS use before any call; do not assume).
- **Google News RSS** endpoints are not an official API and their terms need legal check before use. **Proposed:** do not use in v1 without legal sign-off.

### 2.5 Licensed social-listening providers

- Commercial listening platforms (examples include Brandwatch and Sprinklr) are licensed sources with defined data rights. Cost is typically enterprise-tier; no pricing checked in this pass (**Gap**).
- **Proposed:** evaluate in v2 only, after pilot evidence that trends drive engagement (blueprint §13 measures).

### 2.6 X (Twitter), Reddit, TikTok, other platforms

- **TikTok:** not available in India (discovery brief). Out of scope for India.
- **X:** API access is paid and tiered (discovery brief; tiers and prices **not verified** in this pass, **Gap**). Consider only if a customer requires it and pricing supports it.
- **Reddit:** API access has commercial terms and rate limits (**Gap**, not verified). **Proposed:** not in v1.

### 2.7 Internal and customer-owned signals (no licensing risk)

- **Indian and regional calendar:** festivals, seasons, sale periods, school and exam periods, monsoon and summer, wedding season. Maintained by BlueMount as a curated dataset with source notes. For ZenStudios Interiors this includes Hyderabad-relevant dates. Proposed as the v1 default trend source. **Gap (Owner: Product):** curate the first year's dataset and verify dates against an official or authoritative calendar.
- **Customer analytics and lead enquiries:** the brand's own top-performing topics from the connected account, and the enquiry questions the business receives (from its own CRM or uploads).
- **Customer-supplied topic list** and competitors' own public posts that the customer pastes (manual, not scraped).

## 3. What is NOT allowed (Decided)

- Scraping any platform, search engine, or trend page, including Google Trends UI or undocumented endpoints, Instagram or Facebook public pages, YouTube pages, news site listings beyond the feed terms.
- Using unofficial libraries that wrap scraping (pytrends-style) in production.
- Headless browser or UI automation to read trend pages, to bypass login walls, or to defeat CAPTCHA or bot detection.
- Buying or using third-party scraped datasets of platform content without a licence that covers the use.
- Storing or training on personal data from comments or profiles collected through trend sources without a lawful basis (DPDP Act 2023; see `quality-and-evals.md` §8).

## 4. Honest v1 scope (Proposed)

| Source | In v1? | Condition | Owner |
|---|---|---|---|
| Curated Indian and Hyderabad calendar | Yes | Dataset curated and dated | Product |
| Customer's own analytics and enquiry topics | Yes (after analytics is connected, v1.x for LLM narrative) | Permission granted | Backend/AI |
| Customer-pasted topics and competitor posts (manual) | Yes | Entered by user; treated as user text | Backend/AI |
| YouTube mostPopular (IN) weekly snapshot | Yes, if quota verified | Quota check and API project set up | Integrations |
| Meta Hashtag Search (30 per 7 days) | Behind flag | Public Content Access approved | Integrations |
| Publisher RSS (allowlisted) | Behind flag | Per-feed terms checked | Product + Legal |
| Google Trends | No (v1.x if alpha accepted) | Alpha access granted | Product |
| Licensed news API | No (decide by Week 8) | Commercial licence confirmed | Product |
| Licensed social listening | No (v2) | Pilot evidence | Product |
| X, Reddit, TikTok | No | TikTok out of market; X and Reddit need pricing and terms | Product |

Expected v1 output: each brand gets a weekly list of 10–20 scored items drawn from the calendar and at most two feeds, each with source, date and licence string. The Trend Agent scores them and cites the brand profile chunk behind each fit score (see `agent-workforce.md` §4.3).

Honest limitation: in v1, "trend" does not mean "what is trending across India this hour". Marketing copy and sales conversations must not say it does. This ties to the discovery brief's warning about promising autonomy and capability before permissions are approved.

## 5. Trend adapter contract (Proposed)

```json
{"source_id":"yt_mostpopular_in","source_type":"official_api|licensed_feed|owned_data|curated|manual",
 "fetch_method":"api|rss|import|manual","licence":"string","terms_checked_on":"2026-12-13","rate_limit":"string",
 "items":[{"item_id":"string","title":"string","url":"string|null","published_at":"ts","region":"IN","topics":["string"],"raw_hash":"sha256"}]}
```

Rules (Proposed):
- Every source row carries `terms_checked_on`. A source with no date is disabled.
- Adapters return only title, URL, timestamp and topic labels. Full article or post bodies are not stored unless the licence allows it.
- Rate limits are honoured from response headers; no retry storms.
- Failure of one source never blocks the Trend Agent; it scores what it has and records the gap.

## 6. Ticket-ready list

| ID | Ticket | Status |
|---|---|---|
| TRD-001 | Trend adapter interface and `trend_items` table with provenance | Proposed |
| TRD-002 | Curated India and Hyderabad calendar dataset with sources | Gap (Product) |
| TRD-003 | Apply for Google Trends API alpha; record decision | Gap (Product / Integrations) |
| TRD-004 | YouTube mostPopular adapter; verify quota cost and set weekly cache | Gap (Integrations) |
| TRD-005 | Meta Hashtag Search adapter behind feature flag; 30-per-7-days limiter | Proposed (blocked on App Review) |
| TRD-006 | Publisher RSS allowlist with per-feed terms check | Gap (Product + Legal) |
| TRD-007 | Licensed news API evaluation (commercial licence) | Gap (Product) |
| TRD-008 | Confirm X and Reddit access terms if a customer asks | Gap (Product) |
| TRD-009 | Re-verify Meta limits (publishing, hashtag search, Business Discovery) on Meta's own docs before build | Gap (Integrations) |

## 7. Sources and verification log (2026-12-13)

- Google Trends API alpha page: https://developers.google.com/search/apis/trends (checked 2026-12-13; alpha, application-only, no published pricing).
- Third-party summaries (not verified against Google or Meta primary docs; **Gap** where noted): https://www.cite42.dev/blog/google-trends-api (alpha status and pytrends archival claim), https://apidojo.io/blog/instagram-api/graph-api-limits/ (Hashtag Search 30 per 7 days), https://www.outstand.so/blog/instagram-graph-api (Hashtag Search and publishing limits).
- Discovery brief (repo): TikTok ban in India; X API now paid and tiered.

Primary-source checks still owed: Meta Graph API reference for hashtag search and Business Discovery, YouTube quota cost page, and each RSS publisher's terms.

## 8. Risks

- **Platform access delays.** Hashtag search depends on App Review. Mitigation: v1 works without it.
- **Overpromising "trends".** Mitigation: v1 wording says "calendar and brand-context signals"; blueprint §11 "never promise until approved".
- **Accidental scraping by a library dependency.** Mitigation: dependency review for scraping packages in CI; code review checklist.
- **Stale or wrong festival dates.** Mitigation: dated curated dataset with sources, reviewed each quarter.
