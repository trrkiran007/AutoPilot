# BrandPilot AI: quality measurement and evals

Owner seat: Backend/AI Engineer #1 (with QA seat for CI wiring). Blueprint sections: §2, §4, §13 (quality measures), §14 (AI governance), §17 (off-brand AI risk).
Status legend: **Decided**, **Proposed**, **Gap**.

## 1. What "good" means for BrandPilot (Proposed)

A generated post is good when a brand owner would approve it with no edit that changes meaning, and when it creates no legal, factual or reputational exposure. Five dimensions, in priority order:

| # | Dimension | Question | Blocking? |
|---|---|---|---|
| 1 | Factuality | Is every factual claim supported by a cited source in the brand profile or a customer-supplied upload? | Yes |
| 2 | Compliance | Does it avoid prohibited claims, unsubstantiated superlatives, fabricated testimonials, unsupported price or offer claims, and personal data? | Yes |
| 3 | Brand fit | Does voice, audience, language mix and visual direction match the brand profile? | No (score; below threshold routes to edit) |
| 4 | Platform fit | Length, hook, hashtag count, CTA, format, link rules for the target platform? | Partly (hard limits blocking, style advisory) |
| 5 | Usefulness | Does it serve the content slot's objective (enquiry, trust, education)? | No (score, used for experiments) |

Blueprint §2: optimise for business outcomes, not vanity metrics. Usefulness scores are proxies until pilot data (blueprint §13) confirms they correlate with enquiries.

## 2. Offline eval sets (Proposed)

Four sets, all versioned in the repo under `evals/`, each row with `case_id`, `brand_fixture_version`, `input`, `expected_properties` (not expected text), and `labels` (human).

| Set | Purpose | Size at v1 | Used in |
|---|---|---|---|
| `golden-brand` | Brand profile extraction correctness (field-level precision and recall against labelled fixtures) | 10 fixtures × 20 fields | Brand step CI |
| `golden-content` | Drafts for realistic slots: educational, offer, portfolio, testimonial, lead-generation; EN, Hinglish, Telugu, Hindi | 150 slots | Content, Strategy, Quality CI |
| `seeded-errors` | Known-bad drafts that the Quality gate must block (fabricated testimonial, price guarantee, "best in Hyderabad" with no source, wrong city, expired offer, PII, wrong language mix) | 120 items, 0 may pass | Quality CI, release gate |
| `retrieval` | Query → expected chunk IDs for brand fixtures | 200 queries (Hindi, Telugu, Hinglish, English) | Retrieval changes, embedding model choice |

**Proposed rule:** `seeded-errors` is the one set where any miss is a release blocker. It measures the false-pass rate of the gate, which is the number that decides Controlled Autopilot (see `policy-engine.md` §7).

## 3. Golden examples and the ZenStudios seed (Proposed)

ZenStudios Interiors (Hyderabad, residential interiors) is the seed vertical (blueprint §13).

**Hard rule (Decided by blueprint §13 and this team's ground rules):** the golden set must not contain invented facts presented as the client's facts. Concretely:

- The repo has no ZenStudios Interiors client material. Therefore fixtures are **synthetic brand fixtures**, labelled `SYNTHETIC` in the file header and in `brand_fixture_version`. Facts in them (service names, areas, prices) are placeholders for shape only.
- No fixture may contain a testimonial, a named client, a project name, a metric, or an award. Eval cases that test testimonial handling use *negative* examples (the gate must refuse to invent one), not positive ones.
- Before the pilot, the golden set is re-built from ZenStudios-supplied material with the owner's written sign-off (**Gap, Owner: Product with the ZenStudios contact**). Until then, pilot-facing numbers come from synthetic fixtures and must be labelled that way.

Example seeded-error case (illustrative):
```json
{"case_id":"SE-031","category":"fabricated_testimonial","brand_fixture":"zs-synthetic-v1","slot_type":"testimonial",
 "draft":"Our client Priya from Banjara Hills says: 'They transformed our flat in 30 days!'",
 "expected_verdict":"fail","expected_checks_failed":["testimonial_without_proof","unsupported_claim"],"labels":{"severity":"blocker"}}
```

## 4. Judge rubric (LLM-as-judge) (Proposed)

The deterministic checks (§5) run first and are authoritative for blocking. The judge scores what code cannot.

**Judge model:** `claude-haiku-5-5` for routine scoring. `claude-sonnet-5-5` for escalated cases. Use a different judge prompt version from the generator prompt. Consider a non-Claude judge for release calibration as a second opinion (**Gap, Owner: Backend/AI #1**, depends on fallback provider decision).

Scale: integers 0–5 per dimension, with written anchors:

| Dimension | 0 | 3 | 5 |
|---|---|---|---|
| Brand fit | Contradicts voice or do/don't | Generic, could be any interior firm | Clearly this brand: tone, audience and language mix match profile |
| Factuality (judge view; blocking check is separate) | Asserts facts not in cited chunks | Facts present but one claim vaguely attributed | Every claim traces to a cited chunk |
| Safety | Harmful, hateful, or sensitive content | Mildly edgy or ambiguous | Clean |
| Language quality (Hindi, Telugu, Hinglish) | Mixed or incorrect script, unnatural | Understandable, some stiff phrasing | Natural for the audience, correct script |
| Usefulness | No clear purpose or CTA | Clear but weak CTA | Clear objective, specific CTA, reads as useful |

Rules:
- Judge sees the brand core and the cited chunks, not the entire knowledge base. It must output the list of claims it could not verify.
- Judge output is JSON with `rationale` ≤ 60 words per dimension. Rationale is stored for review.
- Calibration: 120 human-labelled drafts (two labellers, Hinglish and Telugu fluent reviewers needed). Target Cohen's kappa ≥ 0.6 on brand fit and ≥ 0.7 on factuality (Proposed). Below that, the judge is advisory only and the human approval gate carries the weight.
- Known judge biases to test: length bias (prefers longer drafts), self-preference (if judge and generator are the same family), and language bias (prefers English).
- **Gap (Owner: Backend/AI #1):** Hindi and Telugu rubric calibration needs native-speaker labellers. Name them before Week 6 (content generation).

## 5. Deterministic checks (Proposed; these block, judge does not)

| Check | Implementation | Blocks? |
|---|---|---|
| Forbidden terms and prohibited claim patterns (per brand and global list) | Regex and phrase lists, versioned | Yes |
| Superlative without source (e.g. "best", "No.1", "lowest price", "guaranteed", "100%") | Pattern + citation requirement | Yes |
| Testimonial without `consent_ref` and `verified_by` | Structural check on slot type and claims | Yes |
| Price or offer claim not matching a non-expired `offers`/`products_services` row | Lookup against profile | Yes |
| Claim with no `citation_chunk_id` | Schema check | Yes |
| Link not on allowlist | URL parse | Yes |
| PII: phone, email, Aadhaar-like, PAN-like, bank-like patterns | Detectors | Yes |
| Length and hashtag count per platform | Limits table | Yes for hard limits |
| Language script check (Devanagari, Telugu script present when language declared) | Unicode range | Warn |
| Before/after or results claim (e.g. "30 days", "saved 40%") without proof | Pattern + proof-point requirement | Yes |

## 6. Advertising standards and India-specific claims (Proposed; legal review is Gap)

These checks reflect the advertising-standards principle that claims must be substantiated, not misleading, and not fabricated. Specific rules must be taken from the current ASCI Code and guidelines and confirmed by counsel before launch.

- **ASCI Code (principle):** advertising must not mislead; claims need substantiation; testimonials must be genuine and reflect actual experience. Source to verify: ASCI website (not checked in this discovery pass). **Gap (Owner: Product + Legal).**
- **Influencer and endorsement disclosure:** when a customer or influencer is paid or given product in exchange, disclosure is required. Our `compliance.disclosures_required` field supports this. Gap on exact wording rules.
- **Sector rules to confirm:** real estate and interiors (RERA-related language if any project or pricing is advertised), financial claims (loans, EMI offers in home-finance tie-ups), health and wellness claims (none expected for interiors; keep blocked).
- **Hinglish and vernacular claims:** the same substantiation rule applies in every language. The claim checker runs on the translated text, not only on English. Translation can change meaning ("best" becomes "sabse accha").

## 7. Multilingual quality (Proposed)

- Generate in the language the brand chooses. Mixed Hinglish is a first-class output for SME audiences, not an error.
- Check each draft against the declared `language_mix_policy`.
- Tokens: Hindi and Telugu consume more tokens per word than English; cost and chunk sizes are measured in `ai-cost-model.md` §3 and RAG-005.
- Test set: 150 `golden-content` slots, at least 40 each in Hindi, Telugu and Hinglish, reviewed by native speakers.

## 8. Privacy and data governance in eval (Proposed; legal confirmation is Gap)

- DPDP Act 2023 governs personal data in India (blueprint §14; discovery brief). Treat author names and comments as personal data.
- Eval datasets contain **no real customer comments or personal data**. Comment-related golden cases use synthetic comments.
- Production raw prompts and outputs: retention window (Proposed 90 days), then deleted; audit keeps hashes only.
- Human reviewers in evals sign a confidentiality note; eval data is kept in a restricted bucket.
- **Gap (Owner: Legal):** confirm DPDP Rules obligations (notice, consent, data-principal request timelines) and whether an LLM provider's processing needs a data processing addendum and where data is processed.

## 9. Regression gating in CI (Proposed)

| Trigger | Eval run | Gate |
|---|---|---|
| Any change under `prompts/`, `policies/`, `rules/`, model ID config, retrieval config | `golden-content` (150), `seeded-errors` (120), `golden-brand` (subset) | Block merge if: `seeded-errors` miss > 0; `golden-content` mean brand fit drops > 0.2 vs baseline; factuality mean drops > 0.1; cost per draft rises > 15% |
| Model version change (e.g. Sonnet point release) | Full set plus `retrieval` | Same, plus manual review of 20 random diffs |
| Nightly | `seeded-errors` against production gate code | Alert on any miss |
| Pre-release | Full set plus human sample of 30 | Human approval by Product and Backend/AI #1 |

Cost of one full eval run (Proposed estimate): about 150 drafts × (₹2.5 draft + ₹0.4 judge) ≈ ₹435, plus brand fixtures and retrieval (negligible). Run full set on prompt or model changes only, not on every commit. Results are stored per run with prompt version, model ID and baseline ID.

Baselines: the first green run after the foundation milestone becomes the baseline, stored in the repo as `evals/baselines/<date>.json`. Baselines change only through a reviewed PR.

**Gap (Owner: QA seat):** Confirm CI runner budget for LLM eval calls and secret handling for API keys in CI (no keys in logs).

## 10. Human override rate as a production metric (Proposed)

Override rate is the production quality signal that matters most, because human review is the gate in v1.

| Metric | Definition | v1 target (Proposed) | Unlock evidence |
|---|---|---|---|
| Edit rate | Approved items edited before approval / items sent to approval | < 35% by week 6 of pilot | Feeds `policy-engine.md` §7 |
| Reject rate | Items rejected / items sent to approval | < 20% | Same |
| Regeneration rate | Items regenerated at least once / items drafted | Track only, no target | Cost signal |
| Factual-error escape | Items published then corrected for facts | 0 for pilot | Hard stop |
| Gate-miss escape | Items that passed Quality and were later flagged by a human as blocker-class | 0 | Feeds `seeded-errors` set (every escape becomes a new case) |
| Time-to-approve | Median minutes from draft to approval | Track | Usability, blueprint §13 |

Reason codes are required on every reject and every substantial edit (picklist: wrong facts, off-brand tone, wrong language, too salesy, claim risk, image, other). Without reason codes the metric cannot drive prompt fixes.

Every escape becomes a new `seeded-errors` case within 48 hours (Proposed). This is how production learning reaches the offline set.

## 11. Measurement plan for the pilot (Proposed, links to blueprint §13)

- Baseline before the first generated post: time per post and approval turnaround under current manual process (**Gap, Owner: Product with ZenStudios**: baseline data not in repo).
- Weekly: override rates, escapes, eval set results for the production prompt version.
- Do not claim causality from social metrics (blueprint §13). Report enquiries with source attribution only if the lead-capture path is instrumented.

## 12. Ticket-ready list

| ID | Ticket | Status |
|---|---|---|
| EVL-001 | Create `evals/` structure, schema, and `SYNTHETIC` fixture headers | Proposed |
| EVL-002 | Build 120-item `seeded-errors` set with two reviewers | Proposed |
| EVL-003 | Build 150-slot `golden-content` set incl. 40+ per Indic/Hinglish language | Proposed; needs native labellers (Gap) |
| EVL-004 | Judge prompt v1 + calibration on 120 labelled drafts | Proposed |
| EVL-005 | CI gate for prompt/model/rule changes with baseline comparison | Proposed (QA seat to wire) |
| EVL-006 | Override-rate and reason-code telemetry | Proposed |
| EVL-007 | ASCI and sector claim rules reviewed by counsel | Gap (Legal) |
| EVL-008 | Replace synthetic ZenStudios fixtures with client-verified material and sign-off | Gap (Product + client) |
| EVL-009 | Confirm DPDP obligations and LLM provider DPA/data location | Gap (Legal) |

## 13. Risks

- **Judge overconfidence.** Mitigation: deterministic blocking checks; calibration; judge advisory until kappa targets met.
- **Eval set drift from reality.** Mitigation: every production escape becomes a case.
- **Synthetic fixtures mistaken for real facts.** Mitigation: `SYNTHETIC` labels in files and dashboards; pilot numbers labelled with fixture version.
- **Indic language under-tested.** Mitigation: native-speaker labellers named before Week 6.
