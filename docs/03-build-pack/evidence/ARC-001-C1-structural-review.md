# D-4 structural review (interim rule): ARC-001-C1, PR #8

Independent manual review required by CLAUDE.md rule 12 and spec AC-66. Done by `bp-reviewer`, not
by the PR's author (`bp-architect`), on 2026-12-14. Read-only: the reviewer edited nothing.

- **Contract reviewed:** `docs/03-build-pack/contracts/openapi.yaml` at commit `eaabfa9`. This
  file is unchanged at `3ca1293` and `c058375` (`git diff --quiet eaabfa9 <head> -- openapi.yaml`).
- **Method:** the reviewer did not read or run `inventory.mjs`, and did not use the C1 evidence.
  - The YAML was converted to JSON with Ruby's built-in parser, then walked with the reviewer's own
    Python script.
  - The walk covers every OAS 3.1 schema location and every JSON Schema 2020-12 subschema keyword,
    and resolves `$ref` targets for check (d).
  - Every mapping in the document was also swept, to catch anything the walk missed. The only
    unreached mappings were the two security schemes, which are not schemas.
- **Counts:** 1,101 schema nodes, 179 object nodes and 1 composition node. No `$ref` has siblings.

| Condition | Result | Offending pointers |
|---|---|---|
| (a) object nodes with `properties` but no `type` | PASS | none |
| (b) composition wrappers carrying `additionalProperties` (or `unevaluatedProperties`) | PASS | none |
| (c) wrappers carrying `x-bp-object-class`, and class/value agreement | PASS | none |
| (d) `allOf` with a closed branch | PASS | none (there is no `allOf` or `anyOf` in the contract) |

## Detail

**(b) and (c).** The only composition node is
`#/components/schemas/PostMetricsRow/properties/metrics/additionalProperties`, a `oneOf`. It
carries neither keyword.

**(c), class/value agreement.**
- All 179 object nodes declare both a class and `additionalProperties`, and they agree:
  - 155 closed, all `false`;
  - 21 extensible and 3 provider, each with `true` or a schema.
- 7 typed maps: 6 extensible, 1 provider.
- No object lacks a class.
- No node that isn't an object carries either keyword.
- No closed object lacks properties.

## Other checks

- **AuditEventDetail:** one flat, closed object.
- **The `oneOf`:** still discriminated by JSON type. Its branches are a `number` and a closed
  `{state}` object.
- **FieldProvenance:** closed, with `required [source, edited_by_human]`.
- **AutonomySettingsWrite:** `overrides[]`, `quiet_hours` and `frequency` are closed and identical
  to their read-side twins.
- No closed object lists a `required` name it does not declare.
- No `pattern` lacks a `maxLength`.
- The only object example validates.

## Notes (non-blocking)

1. `ValidationFailedDetails` is not referenced by any operation. This is the accepted E-3.
2. AuditEventDetail and the AutonomySettingsWrite sub-objects are copies of their twins, not shared
   `$ref`s, so they can drift. A check that keeps them equal is suggested for B1.
3. `quiet_hours.tz` has no format or `maxLength`. This predates C-1.

## Not checked

- Unknown-field validation of every OAS object type.
- YAML parser edge cases. A grep of the file for the risky constructs found none.

**Verdict: approve.**
