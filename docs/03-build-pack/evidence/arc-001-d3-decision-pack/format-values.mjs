#!/usr/bin/env node
// ARC-001 D-3 decision pack: the 12 format values the owner asked to see one by one (evidence tooling; not CI).
// The 12 = the 8 values where zod differs from the RFC reading and the 4 further values where only the Ajv oracle
// differs (round 2 T6, `results/t6-cand.json`: 8 zod_differs + 7 ajv_differs, of which 3 email values are in both).
// Each value is put at every contract site with that format (corpus.mjs from arc-001-b0-round2) and judged by the
// generated zod and by Ajv 2020-12 + ajv-formats 3.0.1. Output: per value, the zod and Ajv results, the instance
// counts, and every field (site pointer) using the format, split into request and response use.
//   node format-values.mjs --contract <openapi.yaml> --zod <zod.gen.ts> --out <json>
import { writeFileSync } from 'node:fs';
import { load, roots, synth, setAt, getPtr } from '../arc-001-b0-round2/corpus.mjs';

export const VALUES = [
  // id, format, value, expected under the RFC, RFC rule
  ['V1', 'date-time', '2016-12-31T23:59:60Z', 'accept', 'RFC 3339 §5.6 time-second = 2DIGIT ; 00-58, 00-59, 00-60 (leap second)'],
  ['V2', 'date-time', '2026-12-14t10:00:00z', 'accept', 'RFC 3339 §5.6 NOTE: "T" and "Z" may alternatively be lower case'],
  ['V3', 'uuid', '00000000-0000-0000-0000-000000000001', 'accept', 'RFC 4122 §3 ABNF (UUID = 8hexOctet-4-4-4-12; any hex digit)'],
  ['V4', 'uuid', '6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f', 'accept', 'RFC 4122 §3 ABNF (version nibble 9 is still hexDigit)'],
  ['V5', 'uuid', '6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f', 'accept', 'RFC 4122 §3 ABNF (variant nibble 0 is still hexDigit)'],
  ['V6', 'email', 'synthetic@localhost', 'accept', 'RFC 5321 §4.1.2 Domain = sub-domain *("." sub-domain) (one label allowed)'],
  ['V7', 'email', '"quoted local"@example.test', 'accept', 'RFC 5321 §4.1.2 Local-part = Dot-string / Quoted-string'],
  ['V8', 'email', 'synthetic@[192.0.2.1]', 'accept', 'RFC 5321 §4.1.2 Mailbox = Local-part "@" ( Domain / address-literal ); §4.1.3'],
  ['V9', 'date-time', '2026-12-14 10:00:00Z', 'reject', 'RFC 3339 §5.6 ABNF date-time = full-date "T" full-time (the space is only a NOTE for readability, not the ABNF)'],
  ['V10', 'date-time', '2026-12-14T10:00:00+0530', 'reject', 'RFC 3339 §5.6 time-numoffset = ("+" / "-") time-hour ":" time-minute'],
  ['V11', 'date-time', '2026-12-14T10:00:00+05', 'reject', 'RFC 3339 §5.6 time-numoffset requires ":" time-minute'],
  ['V12', 'uuid', 'urn:uuid:6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f', 'reject', 'RFC 4122 §3: the string representation is the ABNF UUID; "urn:uuid:" is the URN namespace form (JSON Schema 2020-12 §7.3.5 asks for the string representation)'],
];

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const ctx = await load(a.contract, a.zod);
const sites = new Map(); // format -> Map(sitePtr -> { request:Set(op part), response:Set, schemaOnly })
const inst = [];
for (const r of roots(ctx)) {
  if (r.missing) continue;
  const visits = [];
  const valid = synth(ctx.doc, r.synthSchema ?? getPtr(ctx.doc, r.ptr), r.ptr ?? `(${r.part})`, [], visits);
  const seen = new Set();
  for (const v of visits) {
    if (!v.schema.format) continue;
    const k = `${v.ptr}|${v.path.join('/')}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const f = v.schema.format;
    if (!sites.has(f)) sites.set(f, new Map());
    const site = v.ptr === `(${r.part})` ? `${r.op} ${r.part} param ${v.path[0]}` : v.ptr;
    const s = sites.get(f).get(site) ?? { request: new Set(), response: new Set() };
    if (r.request) s.request.add(`${r.op} ${r.part}`);
    if (r.part === 'response') s.response.add(r.op);
    sites.get(f).set(site, s);
    inst.push({ r, path: v.path, valid, format: f, site });
  }
}
const out = [];
for (const [id, format, value, expected, rule] of VALUES) {
  const res = { id, format, value, expected_rfc: expected, rfc_rule: rule, zod: new Set(), ajv: new Set(), instances: 0, request_instances: 0 };
  for (const x of inst.filter((i) => i.format === format)) {
    const d = setAt(x.valid, x.path, value);
    res.zod.add(x.r.zod.safeParse(d).success ? 'accept' : 'reject');
    res.ajv.add(x.r.ajv(d) ? 'accept' : 'reject');
    res.instances++;
    if (x.r.request) res.request_instances++;
  }
  out.push({ ...res, zod: [...res.zod].join('/'), ajv: [...res.ajv].join('/') });
}
const fields = Object.fromEntries([...sites].map(([f, m]) => [f, [...m].map(([site, s]) => ({ site, request: [...s.request].sort(), response_ops: s.response.size }))]));
const fieldSummary = Object.fromEntries(Object.entries(fields).map(([f, list]) => [f, { sites: list.length, request_sites: list.filter((x) => x.request.length).length, response_only_sites: list.filter((x) => !x.request.length).length }]));
writeFileSync(a.out, JSON.stringify({ values: out, field_summary: fieldSummary, fields }, null, 1));
for (const v of out) console.log(`${v.id.padEnd(4)} ${v.format.padEnd(10)} ${JSON.stringify(v.value).padEnd(50)} rfc=${v.expected_rfc} zod=${v.zod} ajv=${v.ajv} n=${v.instances} req=${v.request_instances}`);
console.log(JSON.stringify(fieldSummary));
