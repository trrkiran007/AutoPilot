# C-I3p evidence: D-4 inventory of the M1 contract

Story C-I3p (I-3 Wave 0). Owner rulings I3-D12a and I3-D18. It supports spec §2.3.2 (object classification) and AC-53, and
it is the inventory that `tests/contracts/walker.test.ts` reads. The ARC-001 evidence (`../arc-001-b0/`, `../arc-001-c1/`)
is unchanged: evidence is new files only.

## Files

| File | What it is |
|---|---|
| `inventory.mjs` | A copy of `../arc-001-b0/inventory.mjs` with lines 38–41 deleted. Those were the B5–B8 open-review rows for `BrandProfileVersion(Create).content` and `.field_provenance`; C-I3p closes those nodes, so the rows are stale. Nothing else differs. |
| `d4-inventory.csv`, `d4-inventory.json` | One row per object or composition node (same columns as ARC-001 B0). |
| `d4-summary.json` | Totals, scope statement, and `input_sha256`, the sha256 of the `openapi.yaml` it was run on. |
| `d4-inventory.sha256` | sha256 of the three files above. |

## How to reproduce

From `tests/contracts`:

```
node ../../docs/03-build-pack/evidence/i3-c-i3p/inventory.mjs --input ../../docs/03-build-pack/contracts/openapi.yaml --out ../../docs/03-build-pack/evidence/i3-c-i3p
```

Then, in this directory, `shasum -a 256 -c d4-inventory.sha256`.

## Result

177 object nodes and 1 composition node. Classes: 157 closed, 17 extensible, 3 provider; 5 typed maps. ARC-001 C1 had 179,
155, 21 and 3, with 7 typed maps. The difference is C-I3p's:

- The 4 inline nodes (`content` and `field_provenance` on `BrandProfileVersion` and `BrandProfileVersionCreate`, 2 extensible
  objects and 2 typed maps) are replaced by `$ref`s.
- 2 new closed component schemas are added: `BrandProfileContent` and `BrandProfileFieldProvenance`.

This evidence tooling is never run in CI. Rule 12's D-4 structural review must not rely on it.
