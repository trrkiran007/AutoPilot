> [!WARNING]
> **ARCHIVED — HISTORICAL INPUT ONLY. DO NOT EXECUTE.**
> This is part of the AI-team ramp package the owner supplied on 2026-12-15. Its instructions (for example, work on
> PRs #12 and #13, or paste the kickoff prompt into the main session) are **obsolete**: #12 and #13 are closed, and the
> work they describe has merged or moved. A Claude Code session must not act on anything in this file. Use instead:
> `CLAUDE.md`, `docs/04-delivery/AI-TEAM-OPERATING-MODEL.md`, `docs/04-delivery/STATUS.md` and
> `docs/04-delivery/SPRINT-RESET-2026-12-15.md` §2.
>
> Everything below the line is the original file, verbatim (sha256 `9e3c11c8c1405437d78bc62e6eabaa539762f31f3b86da731a0928248119a50b`).

---

# BrandPilot AI — Claude Code Team Ramp Package

This package prepares the repo to operate as a coordinated AI engineering team while preserving existing BrandPilot decisions and agent definitions.

## Files

- `AI-TEAM-OPERATING-MODEL.md` — proposed permanent operating rules for subagents, optional Agent Teams, model selection, work ownership, quality gates and human authority.
- `SPRINT-RESET-2026-12-15.md` — current ARC-001 B1 / QA-1 workstreams, B2/B3 gates, owner-decision queue and next user-visible product journey.
- `CLAUDE-CODE-KICKOFF-PROMPT.md` — paste into the main Claude Code session at the root of `trrkiran007/AutoPilot` to audit current Git state, adopt the model, continue active PRs and update the repository's source documents.

## Apply

1. Open the BrandPilot `AutoPilot` repository locally in Claude Code.
2. Paste the kickoff prompt from `CLAUDE-CODE-KICKOFF-PROMPT.md` into the main session.
3. Ask Claude to create a dedicated documentation/operating-model PR first, preserving active PR #12 and #13 branches.
4. Review the operating-model and sprint changes yourself. Do not merge until the diff and validation are checked.

## Important

The GitHub connector available during preparation allowed repository reads but returned HTTP 403 for branch creation and PR comments. Therefore, this package is a ready-to-apply handoff; it has **not** been committed or pushed to GitHub. It intentionally does not overwrite the repository's existing large `CLAUDE.md`, playbook or delivery plan. Claude Code should merge the new operating model into those documents carefully, preserving existing content.
