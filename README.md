# AutoPilot

A proposed BlueMount Software product: an AI-powered **autonomous social media management
platform**. It watches trends, writes content, publishes posts and handles audience interactions
with little human input.

> We are not selling an AI content generator. We are selling an **autonomous marketing
> operations system**.

**Status:** Building **BrandPilot AI** (working name; product name decision B-02 pending), scope **Governed v1**.
The business Go was given on 2026-12-14 (D-018 to D-020 in `docs/DECISIONS.md`). Sprint 0 is under way: the schema,
the scaffold and the contract pipeline's spec and generation gates (ARC-001 B1) are merged. B2 to B4 (CI and toolchain
gates, the API's runtime contract boundary and the web API client) are merged too. Next is the first product journey. Current state:
[`docs/04-delivery/STATUS.md`](docs/04-delivery/STATUS.md). How the team works: `CLAUDE.md` and `docs/04-delivery/`.

The discovery text below is kept as the original brief. Where it differs from the build pack (for example,
autonomous publishing, which Governed v1 does not include), the build pack and `docs/DECISIONS.md` win.

## Discovery team (sized to the build team)

| Seat | FTE | Discovery folder |
|---|---|---|
| Product / Technical Architect | 1 | `docs/01-discovery/product` |
| Backend / AI Engineers | 2 | `docs/01-discovery/ai`, `docs/01-discovery/integrations` |
| Frontend Engineers | 2 | `docs/01-discovery/frontend` |
| UI/UX Designer | 1 | `docs/01-discovery/ux` |
| QA / Automation Engineer | 1 | `docs/01-discovery/qa` |
| DevOps Engineer | 0.5–1 | `docs/01-discovery/devops` |
| **Total** | **7.5–8** | |

## Layout

```
docs/
  00-inputs/        Business's initial thoughts, ideas and source documents (kept as received)
  01-discovery/     Each seat's findings, written in parallel
  02-report/        Merged discovery report + cross-functional review + go/no-go recommendation
  03-build-pack/    What the dev team builds from after a Go
    adr/            Architecture decision records
    contracts/      API and data contracts
    wireframes/     UX wireframes
```

## Status markers used in every artifact

- **Decided:** agreed by business and tech. Build to it.
- **Proposed:** the team's recommendation, waiting for a business decision.
- **Gap:** unknown. Must be closed before or during the build. Each gap names an owner.

## Ground rules carried over from earlier BlueMount work

- Unattended publishing and replies only go through a platform's **official API**. Where no API
  exists, or the terms of service forbid automation, the product uses an **assisted mode** where a
  human submits. Never scrape, defeat CAPTCHAs, or automate a platform's UI.
- Platform app reviews and API pricing (Meta, TikTok, X, LinkedIn) are schedule risks and stay on
  the critical path.
