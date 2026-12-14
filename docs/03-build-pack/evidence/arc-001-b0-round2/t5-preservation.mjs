#!/usr/bin/env node
// ARC-001 B0 round 2, T5 preservation (gap G1, added 2026-12-14 after PR #9's first push).
// The owner's criterion: "including rejection of unknown fields on closed objects and preservation of provider and
// extensible fields". t5-conformance.mjs compares accept/reject only; a generator that ACCEPTS an unknown key and then
// STRIPS it from its output (zod's plain `object`) passes that and still loses the data. This script checks the output.
//
// For every row of the C-1 D-4 inventory (d4-inventory.json), at every place it is reached from a root (component
// schema, operation body/parameters/2xx response; see corpus.mjs):
//   closed (155 objects)            : valid instance + key `zz_extra` -> Ajv rejects AND zod rejects.
//   extensible / provider, `true`   : valid instance + key `zz_extra` with a nested SYNTHETIC value -> Ajv accepts,
//     (17 objects)                    zod accepts, `.data` at that node has `zz_extra` deep-equal to what was sent,
//                                     and the whole node in `.data` is deep-equal to the node sent.
//   extensible / provider maps (7)  : valid instance + entry `zz_extra` = a copy of the map's existing good value ->
//                                     the same three assertions.
// EXPECTED (stated before the run): every closed object rejects; every one of the 24 open nodes (17 objects + 7 maps,
// which make up the 21 extensible + 3 provider rows) is accepted AND preserved, under both configurations, because
// orval emits `looseObject`/`record(string, unknown)` for `true` and `record` for typed maps. Any open node not
// preserved is a T5 failure that cannot be listed as an exception.
//   node t5-preservation.mjs --contract <yaml> --inventory <d4-inventory.json> --zod <zod.gen.ts> --out <json>
// Exit 1 if any assertion fails (the negative control in run-round2.sh must exit 1).
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { load, roots, synth, setAt, getAt, getPtr, clone } from './corpus.mjs';

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const ctx = await load(a.contract, a.zod);
const inv = JSON.parse(readFileSync(a.inventory, 'utf8')).filter((r) => r.kind === 'object' || r.kind === 'map');
const want = new Map(inv.map((r) => [r.pointer, r]));
const EXTRA = { nested: ['SYNTHETIC', 1, null, { deep: true }], note: 'SYNTHETIC' };

const occ = new Map(); // pointer -> [{ root, path, valid }]
for (const r of roots(ctx)) {
  if (r.missing) continue;
  const visits = [];
  const valid = synth(ctx.doc, r.synthSchema ?? getPtr(ctx.doc, r.ptr), r.ptr ?? `(${r.part})`, [], visits);
  const seen = new Set();
  for (const v of visits) {
    if (!want.has(v.ptr)) continue;
    const k = `${v.ptr}|${v.path.join('/')}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (!occ.has(v.ptr)) occ.set(v.ptr, []);
    occ.get(v.ptr).push({ r, path: v.path, valid });
  }
}

// A `oneOf` branch below a typed map (the D1 node) is reached only through branch 0 above; reach the other branches
// by putting a synthesised branch value into the map's existing entry `k1`.
for (const row of inv) {
  const m = row.pointer.match(/^(.*)\/additionalProperties\/oneOf\/(\d+)$/);
  if (!m || occ.has(row.pointer)) continue;
  for (const o of occ.get(m[1]) ?? []) {
    const branch = synth(ctx.doc, getPtr(ctx.doc, row.pointer), row.pointer, [], []);
    if (!occ.has(row.pointer)) occ.set(row.pointer, []);
    occ.get(row.pointer).push({ r: o.r, path: [...o.path, 'k1'], valid: setAt(o.valid, [...o.path, 'k1'], branch) });
  }
}

const rows = [];
for (const row of inv) {
  const cls = row.classification;
  const list = occ.get(row.pointer) ?? [];
  const res = { pointer: row.pointer, kind: row.kind, classification: cls, occurrences: list.length, request_occurrences: list.filter((o) => o.r.request).length, ajv_as_expected: 0, zod_as_expected: 0, key_preserved: 0, node_preserved: 0, failures: [] };
  for (const { r, path, valid } of list) {
    const node = getAt(valid, path);
    if (!node || typeof node !== 'object' || Array.isArray(node)) { res.failures.push(`${r.id}: node not an object in the synthetic instance`); continue; }
    const extra = row.kind === 'map' ? clone(node.k1) : clone(EXTRA);
    const inst = setAt(valid, [...path, 'zz_extra'], extra);
    const ajvOk = r.ajv(inst);
    const z = r.zod.safeParse(inst);
    if (cls === 'closed') {
      if (!ajvOk === true) res.ajv_as_expected++; else res.failures.push(`${r.id} @/${path.join('/')}: Ajv accepted`);
      if (!z.success) res.zod_as_expected++; else res.failures.push(`${r.id} @/${path.join('/')}: zod ACCEPTED an unknown key on a closed object`);
    } else {
      if (ajvOk) res.ajv_as_expected++; else res.failures.push(`${r.id} @/${path.join('/')}: Ajv rejected`);
      if (z.success) {
        res.zod_as_expected++;
        const outNode = getAt(z.data, path);
        if (outNode && Object.hasOwn(outNode, 'zz_extra') && isDeepStrictEqual(outNode.zz_extra, extra)) res.key_preserved++;
        else res.failures.push(`${r.id} @/${path.join('/')}: zod output DROPPED or changed zz_extra`);
        if (isDeepStrictEqual(outNode, getAt(inst, path))) res.node_preserved++;
        else res.failures.push(`${r.id} @/${path.join('/')}: zod output node differs from input node`);
      } else res.failures.push(`${r.id} @/${path.join('/')}: zod REJECTED an open node`);
    }
  }
  rows.push(res);
}
const by = (f) => rows.filter(f);
const open = by((x) => x.classification !== 'closed');
const closed = by((x) => x.classification === 'closed');
const summary = {
  inventory_rows: inv.length,
  closed: { objects: closed.length, reached: closed.filter((x) => x.occurrences).length, instances: closed.reduce((n, x) => n + x.occurrences, 0), zod_rejected: closed.reduce((n, x) => n + x.zod_as_expected, 0), ajv_rejected: closed.reduce((n, x) => n + x.ajv_as_expected, 0), objects_all_rejected: closed.filter((x) => x.occurrences && x.zod_as_expected === x.occurrences).length },
  open: Object.fromEntries(['extensible', 'provider'].flatMap((c) => ['object', 'map'].map((k) => {
    const g = open.filter((x) => x.classification === c && x.kind === k);
    return [`${c} ${k}`, { nodes: g.length, reached: g.filter((x) => x.occurrences).length, instances: g.reduce((n, x) => n + x.occurrences, 0), zod_accepted: g.reduce((n, x) => n + x.zod_as_expected, 0), key_preserved: g.reduce((n, x) => n + x.key_preserved, 0), node_preserved: g.reduce((n, x) => n + x.node_preserved, 0), nodes_fully_preserved: g.filter((x) => x.occurrences && x.key_preserved === x.occurrences && x.node_preserved === x.occurrences).length }];
  }))),
  unreached: rows.filter((x) => !x.occurrences).map((x) => x.pointer),
  failures: rows.reduce((n, x) => n + x.failures.length, 0),
};
writeFileSync(a.out, JSON.stringify({ summary, open_nodes: open, closed_failures: closed.filter((x) => x.failures.length) }, null, 1));
console.log(JSON.stringify(summary, null, 2));
process.exit(summary.failures ? 1 : 0);
