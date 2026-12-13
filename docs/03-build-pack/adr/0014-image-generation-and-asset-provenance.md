# ADR-0014: Image generation provider and asset provenance

- **Status:** Proposed. The provider is a Gap (G-U7, COST-004). Provenance tagging is Decided in direction (UX and
  report §4: every image is tagged real, render or AI). The provider must be chosen by week 6.
- **Date:** 2026-12-13
- **Owner:** Product, with legal (commercial-use terms). Backend/AI #1 for the integration.

## Context

Creative Studio needs images. The pilot's interiors business has a specific risk: an AI render passed off as a finished
project is misleading to end customers (report R6, UX §4). The report includes "one image-generation provider" in Governed
v1, and "customer uploads" as the always-available path.

Image cost is the largest single unit cost at about ₹6 to 9 per image, roughly 2.5 times a draft call (cost model §0). Vendor
terms on commercial use, licence of output, and India billing are not confirmed. The ImagineArt connector failed to
connect during discovery (cost model §0), so no vendor quote is in hand. Cost figures are third-party reference prices for
a Google image model, unverified.

Whether generated images carry provenance metadata (C2PA or similar) from the provider is open (UX §4, gap T5).

## Decision drivers

1. No misleading claim about what an image shows. A render is never presented as a completed project.
2. Commercial-use rights for output, confirmed in writing before the pilot uses generated images.
3. Provider choice must not block the pilot. Customer uploads always work.
4. Cost capped per tenant (ADR-0004; AI units, image = 4 units).
5. Each asset records its origin for audit.

## Options considered

### A. One provider with a commercial licence for generated output
- **Pros:** one integration; simpler provenance. The default direction.
- **Cons:** lock-in until the second provider is qualified.

### B. Two providers with routing
- **Cons:** double integration and double vendor terms before the pilot. Later.

### C. Customer-supplied images only in v1
- **Pros:** no vendor-terms risk at all; a fallback that cannot be blocked.
- **Cons:** less useful for SMEs with no photos.

## Decision

Build the **no-generation path first** (option C) so the pilot is never blocked. Then:

1. **Asset type is required** at upload or generation. The three types are **Real project photo**, **Rendering or concept**,
   and **AI-generated**. A post cannot describe an image as a completed project unless its type is Real project photo.
   The quality check flags any draft that calls a render a finished project (UX §4).
2. **Provenance record per asset:** type, provider, model ID, prompt version, brief ID, brand profile version, creator and
   timestamp, plus any provider metadata (C2PA or similar, if the provider supplies it). Stored with the asset and copied to
   the audit event.
3. **Provider (Gap, decide by week 6).** Option A is the direction. Selection needs:
   - a written quote with per-image price at 1K and 2K;
   - written commercial-use terms for India and for resale to customers;
   - whether output carries provenance metadata;
   - data-processing terms, since a prompt may include brand text.
   The planning reference is a third-party price of about $0.067 per 1K image, unverified (cost model A8). Do not
   use it for pricing.
4. **Post-processing.** Generated images may need background removal before use. Treat it as a pipeline step with its own
   cost (Gap in cost model §3.6).
5. **Storage.** Images live in S3 `ap-south-1` under the tenant prefix, with signed URLs (ADR-0003, ADR-0008).
6. **Feature flag.** Generation stays off in the pilot until a licensed provider is chosen and the terms are in writing.

## Consequences

- The pilot's first version can ship with uploads only, and that is a valid product (report §4).
- Provenance adds fields to every asset and to the audit event. The schema must hold them from the first migration.
- Disclosure wording for AI-generated labels is a Gap for legal review (component inventory, `AiProvenanceMarker`), due week 9.
- If the provider supplies C2PA-style metadata, the product can show it. If not, the product's own tag is the only record.
- The image provider is a new third-party data processor, subject to the DPDP position (ADR-0008).

## Revisit triggers

- Written licence review or quote cannot be obtained by week 6. Stay on option C for the pilot.
- A provider changes output licence or training-data terms.
- ASCI or India's AI-content labelling rules are finalised (status unknown, security doc §8).
- The per-image cost in a written quote differs from the planning figure by more than the image allowance can absorb.
- A second provider is needed for resilience or price.

## Links

- [UX autonomy and trust §4 (asset types), Gap T5](../../01-discovery/ux/autonomy-and-trust-ux.md)
- [AI cost model §0, §3.6, A8](../../01-discovery/ai/ai-cost-model.md)
- [Component inventory 2.10 (AiProvenanceMarker)](../../01-discovery/frontend/component-inventory.md)
- [QA acceptance criteria S04.3 (provenance)](../../01-discovery/qa/acceptance-criteria.md)
- [Discovery report §4 (provenance in Governed v1), R6](../../02-report/DISCOVERY-REPORT.md)
- [ADR candidates ADR-011](../../01-discovery/product/adr-candidates.md)
