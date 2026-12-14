# D-4 structural review (interim rule): ARC-001-C2, PR #10

This is the independent manual review required by CLAUDE.md rule 12 and spec AC-66.

- **Reviewer:** `bp-reviewer`, not the PR's author (`bp-architect`), on 2026-12-14.
- **Read-only:** the reviewer wrote, committed and pushed nothing.
- **Reviewed:** `openapi.yaml` at commit `57398fd`, with no uncommitted changes.
- **Method:** the reviewer's own walker, unchanged since the C-1 review (`ARC-001-C1-structural-review.md`). It did not use `inventory.mjs` or the architect's evidence.

| Condition | Result | Offending pointers |
|---|---|---|
| (a) objects with `properties` but no `type` | PASS | none |
| (b) composition wrappers carrying `additionalProperties` or `unevaluatedProperties` | PASS | none |
| (c) wrappers carrying `x-bp-object-class`, and class/value agreement | PASS | none |
| (d) `allOf` with a closed branch | PASS | none (no `allOf` or `anyOf` in the contract) |

## Counts

These are identical to the C-1 review:
- 1,101 schema nodes and 179 object nodes: 155 closed, 21 extensible, 3 provider.
- 7 typed maps.
- 1 composition node: the `oneOf` at `#/components/schemas/PostMetricsRow/properties/metrics/additionalProperties`. It carries none of the keywords.
- No `$ref` has siblings.

## Diff against main (59fc319)

The only change to `openapi.yaml` is +2/−2 lines:
- **`Workspace.timezone`:** `default: Asia/Kolkata` removed and a description added. `example` is unchanged.
- **`PublishJob.max_attempts`:** `default: 3` removed and a description added. `minimum: 1` and `maximum: 5` are unchanged.

The reviewer also confirmed:
- both fields are still `required`;
- `WorkspaceCreate.timezone` keeps `default: Asia/Kolkata`;
- no other `default` was touched (124 `default:` lines on main, 122 at the PR head);
- the rest of the PR is evidence files only.

## Other checks

- No closed object lists a `required` name it does not declare.
- No `pattern` lacks a `maxLength`.
- The `getHealth` example still validates.

## Not checked by the reviewer

- The evidence files and regression scripts. The coordinator re-ran the regression independently: 22/22 hold on the C-2 output and 10/22 fail on the C-1 output.
- Whether the new descriptions match their cited sources. The coordinator checked both citations for `max_attempts`: `schema.sql` line 926 (`max_attempts integer NOT NULL DEFAULT 3`) and `connector-interface.md` line 249 ("The default cap is 3 (`max_attempts`)"). Both support the description. *Correction:* an earlier version of this note said `connector-interface.md` had no such reference. That was wrong: the coordinator's search output was cut off before line 249.
- Unknown-field validation of every OpenAPI object type.

**Verdict: approve.**
