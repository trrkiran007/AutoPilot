# ADR-0010: Billing and payments in India

- **Status:** Proposed. v1 is manual GST invoices with in-app metering (report §4, "Manual GST invoices"). The gateway
  and UPI AutoPay choice is for v1.1 and needs the spike in Gap G-U13.
- **Date:** 2026-12-13
- **Owner:** Engineering lead with finance. CA answers GST inclusive or exclusive (Gap G-U4, B-08).

## Context

Plans are Starter ₹1,499, Growth ₹3,999, Professional ₹7,999 and Agency ₹14,999 or more per month (report §10). Agency at
₹14,999 sits just under the ₹15,000 limit for recurring UPI debits without extra authentication. Discovery sources (secondary,
checked 2026-12-13) say the RBI e-mandate framework dated 2026-04-21 sets that limit. The sources say a UPI mandate cannot be
modified, only cancelled or paused, so a plan change needs a new mandate. Cashfree describes a 24-hour pre-debit notice.
These are secondary sources and must be checked against the RBI text before a gateway is chosen.

Overage and metering need invoices for AI units, images and seats. The v1 pilot has design partners, not self-serve
signups. A payment gateway is not needed before B4 (three paid design-partner agreements) is met.

## Decision drivers

1. GST-compliant invoices from day one (fields, rate, state of supply, GSTIN where provided).
2. No stored card or bank data. Tokens from a gateway only.
3. Plan changes and overage must not break a recurring mandate.
4. Build only what the pilot needs. Metering and entitlements are v1. Recurring self-serve payments are v1.1.
5. Meta-style "approved before promised": do not claim a payment flow that is not tested.

## Options considered

### A. Razorpay Subscriptions (UPI AutoPay and cards) in v1
- **Cons:** the v1 pilot does not need it. Adds a processor, webhooks and reconciliation before there are payers.

### B. Cashfree subscriptions in v1
- Same objection as A.

### C. Global processor with INR support
- **Cons:** cross-border flow and GST treatment need a separate review.

### D. Manual GST invoices and bank transfer in v1; gateway in v1.1 after a spike (chosen)
- **Pros:** no processor before design partners pay; a tested gateway later; metering and entitlements built now.
- **Cons:** manual reconciliation of payments in v1. Invoice numbering and records must be right from the first invoice.

## Decision

Option **D**.

**In v1:**
- Plans, entitlements and metering in the `billing_metering` module: `check_quota` and `record_usage`, enforced at the
  policy engine's quota stage (ADR-0007).
- Invoices generated manually from the app, with sequential numbering per financial year, GST fields, HSN or SAC for
  the service, the GST rate and customer state on each invoice, and GSTIN when the buyer gives one (security doc §7).
- Overage is an **invoice line**, never a change to a recurring mandate.
- Payments recorded against invoices. No card or account numbers are ever entered into or stored by BrandPilot.
- The GST treatment (18% assumed, prices inclusive) is a **Gap** until the CA answers. Invoices must be generated from one
  rule set so a change is a single update.

**For v1.1 (gateway spike, G-U13).** The spike must test: plan change behaviour, proration above ₹15,000, GST invoice
generation, webhook reliability, refund flows, and the pre-debit notice. Candidates are Razorpay Subscriptions and Cashfree
Subscriptions. Until the spike, neither is chosen.

- Agency pricing must avoid the UPI limit. Either add-ons are separate invoices, or Agency uses a card or net-banking
  mandate (pricing doc §7).
- Plan changes use a new mandate, not an update.

## Consequences

- The v1 pilot's money handling is manual. The finance owner must operate invoice numbering and payment matching by hand.
- The metering module is needed in v1 because AI caps depend on it (ADR-0004, Gap COST-002). Build it once, and the
  gateway later reads from it.
- A CA review of the invoice template is a pilot gate (report §5, phase 6).
- Exchange rates (₹88 in the pricing doc, ₹93 in the cost model) are versioned settings. Prices shown to customers come
  from one rate, decided by finance (Gap G-U3).

## Revisit triggers

- The CA answers GST inclusive or exclusive (G-U4), or a different rate applies.
- Three paid design-partner agreements exist (gate B4), or self-serve signups are planned.
- The RBI framework text is checked and differs from the secondary sources.
- The Agency tier changes price or the add-on structure changes.
- The gateway spike results, which set the v1.1 provider.

## Links

- [Pricing and unit economics §5 to §7 (plans, UPI rules, Agency limit)](../../01-discovery/product/pricing-and-unit-economics.md)
- [Architecture §1, §4 (billing), ADR-006 pointer](../../01-discovery/product/architecture.md)
- [Security and compliance §7 (GST implications)](../../01-discovery/devops/security-and-compliance.md)
- [AI cost model §5 (allowances), §6 (cost controls)](../../01-discovery/ai/ai-cost-model.md)
- [Discovery report §4, §5 (gate B4), §10](../../02-report/DISCOVERY-REPORT.md)
- [ADR candidates ADR-006](../../01-discovery/product/adr-candidates.md)
