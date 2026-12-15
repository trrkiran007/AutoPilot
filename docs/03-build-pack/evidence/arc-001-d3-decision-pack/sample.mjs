#!/usr/bin/env node
// ARC-001 D-3 decision pack: a small, representative sample of conformance and format tests for the owner to run.
// Each case states its expected zod and Ajv results here, before any run. Judged on the zod output that
// verify-hashes.sh generates (candidate configuration, current contract) and on Ajv 2020-12 + ajv-formats 3.0.1.
// Run from the trial directory: node <repo>/docs/03-build-pack/evidence/arc-001-d3-decision-pack/sample.mjs <repo> <zod.gen.ts>
// Exit 0 if every case matches its expectation.
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { load, roots, synth, getPtr, setAt, delAt } from '../arc-001-b0-round2/corpus.mjs';

const [repo, zodFile] = process.argv.slice(2);
const ctx = await load(join(repo, 'docs/03-build-pack/contracts/openapi.yaml'), zodFile);
const byId = new Map(roots(ctx).map((r) => [r.id, r]));
const validFor = (id) => { const r = byId.get(id); return { r, v: synth(ctx.doc, r.synthSchema ?? getPtr(ctx.doc, r.ptr), r.ptr, [], []) }; };

const CASES = [
  { id: 'S1', what: 'unknown key on a closed object (Workspace) is rejected', root: 'getWorkspace response 200',
    make: (v) => setAt(v, ['zz_unknown'], 1), zod: 'reject', ajv: 'reject' },
  { id: 'S2', what: 'unknown key on an extensible object (BrandRule.body) is accepted AND kept in zod output', root: 'schema BrandRule',
    make: (v) => setAt(v, ['body', 'zz_extra'], { nested: ['SYNTHETIC', 1] }), zod: 'accept', ajv: 'accept',
    check: (data) => isDeepStrictEqual(data.body.zz_extra, { nested: ['SYNTHETIC', 1] }) },
  { id: 'S3', what: 'typed map with a wrong-typed value (PostMetricsRow.metrics value "fast") is rejected', root: 'schema PostMetricsRow',
    make: (v) => setAt(v, ['metrics', 'k2'], 'fast'), zod: 'reject', ajv: 'reject' },
  { id: 'S4', what: 'F1: empty PATCH body {} on updateTenant is rejected (minProperties: 1)', root: 'updateTenant body',
    make: () => ({}), zod: 'reject', ajv: 'reject' },
  { id: 'S5', what: 'F2: knowledge source url with a space is rejected (format: uri)', root: 'createKnowledgeSource body',
    make: (v) => setAt(v, ['url'], 'https://example.test/a b'), zod: 'reject', ajv: 'reject' },
  { id: 'S6', what: 'C-2: getWorkspace response without timezone is rejected', root: 'getWorkspace response 200',
    make: (v) => delAt(v, ['timezone']), zod: 'reject', ajv: 'reject' },
  { id: 'S7', what: 'format V3: uuid with version nibble 0 in a path parameter (zod stricter than RFC 4122)', root: 'getWorkspace path',
    make: (v) => setAt(v, ['workspaceId'], '00000000-0000-0000-0000-000000000001'), zod: 'reject', ajv: 'accept' },
  { id: 'S8', what: 'format V9: date-time with a space separator in createPause.until (Ajv looser than RFC 3339)', root: 'createPause body',
    make: (v) => setAt(v, ['until'], '2026-12-14 10:00:00Z'), zod: 'reject', ajv: 'accept' },
  { id: 'S9', what: 'format V6: email synthetic@localhost on startOtp (both stricter than RFC 5321)', root: 'startOtp body',
    make: (v) => setAt(v, ['email'], 'synthetic@localhost'), zod: 'reject', ajv: 'reject' },
];
let bad = 0;
for (const c of CASES) {
  const { r, v } = validFor(c.root);
  const okValid = r.zod.safeParse(v).success && r.ajv(v);
  const inst = c.make(structuredClone(v));
  const z = r.zod.safeParse(inst);
  const zod = z.success ? 'accept' : 'reject';
  const ajv = r.ajv(inst) ? 'accept' : 'reject';
  const kept = c.check ? (z.success && c.check(z.data)) : undefined;
  const pass = okValid && zod === c.zod && ajv === c.ajv && kept !== false;
  if (!pass) bad++;
  console.log(`${c.id} ${pass ? 'PASS' : 'FAIL'}  zod=${zod} (expected ${c.zod})  ajv=${ajv} (expected ${c.ajv})${kept === undefined ? '' : `  kept=${kept}`}  base-valid=${okValid}  ${c.what}`);
}
console.log(`${CASES.length - bad}/${CASES.length} as expected`);
process.exit(bad ? 1 : 0);
