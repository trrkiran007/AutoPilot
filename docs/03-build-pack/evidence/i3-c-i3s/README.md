# C-I3s evidence: D-4 inventory of the contract after C-I3s

Story C-I3s (I-3 Wave 0 follow-up). Owner rulings I3-D18 and I3-W0-3/4/5, and the BE-007 idempotency rulings as shipped.
It supports spec §2.3.2 (object classification) and AC-53, and it is the inventory that `tests/contracts/walker.test.ts`
reads. The earlier evidence (`../arc-001-b0/`, `../arc-001-c1/`, `../i3-c-i3p/`) is unchanged: evidence is new files only.

## Files

| File | What it is |
|---|---|
| `inventory.mjs` | A byte-identical copy of `../i3-c-i3p/inventory.mjs`. No stale rows to delete this time. |
| `d4-inventory.csv`, `d4-inventory.json` | One row per object or composition node (same columns as ARC-001 B0). |
| `d4-summary.json` | Totals, scope statement, and `input_sha256`, the sha256 of the `openapi.yaml` it was run on. |
| `d4-inventory.sha256` | sha256 of the three files above. |

## How to reproduce

From `tests/contracts`:

```
node ../../docs/03-build-pack/evidence/i3-c-i3s/inventory.mjs --input ../../docs/03-build-pack/contracts/openapi.yaml --out ../../docs/03-build-pack/evidence/i3-c-i3s
```

Then, in this directory, `shasum -a 256 -c d4-inventory.sha256`.

## Result

177 object nodes and 1 composition node. Classes: 157 closed, 17 extensible, 3 provider; 5 typed maps. These are the same
as C-I3p (delta 0), and `d4-inventory.csv` is identical to C-I3p's. C-I3s adds no schema: the new 403 on
`createExternalApprovalLink` is a `$ref` to `Error`, and the new shared header `components/headers/IdempotentReplayed` has
a scalar schema (`type: string, const: "true"`). Everything else C-I3s changes is description text.

This evidence tooling is never run in CI. Rule 12's D-4 structural review must not rely on it.
