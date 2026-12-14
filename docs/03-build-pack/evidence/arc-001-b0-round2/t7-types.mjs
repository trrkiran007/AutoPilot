#!/usr/bin/env node
// ARC-001 B0 round 2, T7: z.output of each orval zod export against the openapi-typescript 7.13.0 type (spec §2.7.1,
// §2.11 T7), checked in both directions with TypeScript 6.0.3 under the repo's strict settings.
// Parts: every operation's JSON request body, path/query/header parameter object and 2xx JSON response (the §2.7.1
// list), plus every component schema (extra). Pass column: every mismatch explained and normalisable, or listed.
//
// EXPECTED (written before the run):
//  E1  Optional properties: zod `.optional()` outputs `x?: T | undefined`; openapi-typescript emits `x?: T`. Under
//      exactOptionalPropertyTypes, zod -> ots FAILS wherever a part has an optional property; ots -> zod passes.
//      Normalisable by configuration (orval `override.zod.exactOptional: true` emits `.exactOptional()`).
//  E2  Optional nullable (`.nullish()`): same as E1 (`T | null | undefined` vs `T | null`).
//  E3  Defaults: openapi-typescript `defaultNonNullable` (default true) makes a defaulted property required; zod
//      `.default()` makes it required in z.output. Expected to AGREE.
//  E4  Everything else (enums, consts, typed maps vs index signatures, strict objects, unions, integer -> number,
//      formats -> string, nullable required) expected to agree.
// Usage: node t7-types.mjs --contract <yaml> --zod <zod.gen.ts> --ots <openapi-typescript .ts> --work <dir> --tsc <bin>
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { load, roots } from './corpus.mjs';

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
mkdirSync(a.work, { recursive: true });
copyFileSync(a.zod, join(a.work, 'zod.gen.ts'));
copyFileSync(a.ots, join(a.work, 'ots.ts'));
const ctx = await load(a.contract, a.zod);
const lines = [
  "import * as Z from './zod.gen.ts';",
  "import type { components, operations } from './ots.ts';",
  "import type { output } from 'zod';",
  'type J<T> = T extends { content: { "application/json": infer B } } ? B : never;',
];
const map = new Map();
let n = 0;
for (const r of roots(ctx)) {
  let ots;
  if (r.part === 'schema') ots = `components["schemas"][${JSON.stringify(r.zodName)}]`;
  else if (r.part === 'body') ots = `J<NonNullable<operations[${JSON.stringify(r.op)}]["requestBody"]>>`;
  else if (r.part === 'response') ots = `J<operations[${JSON.stringify(r.op)}]["responses"][${r.id.split(' ').pop()}]>`;
  else ots = `NonNullable<operations[${JSON.stringify(r.op)}]["parameters"][${JSON.stringify(r.part)}]>`;
  const zo = `output<typeof Z.${r.zodName}>`;
  n++;
  lines.push(`export const z2o_${n} = (v: ${zo}): ${ots} => v;`);
  map.set(lines.length, { id: r.id, part: r.part, dir: 'zod->ots' });
  lines.push(`export const o2z_${n} = (v: ${ots}): ${zo} => v;`);
  map.set(lines.length, { id: r.id, part: r.part, dir: 'ots->zod' });
}
writeFileSync(join(a.work, 'check.ts'), `${lines.join('\n')}\n`);
const t = spawnSync(a.tsc, ['--noEmit', '--strict', '--exactOptionalPropertyTypes', '--noUncheckedIndexedAccess', '--target', 'es2023', '--module', 'nodenext', '--moduleResolution', 'nodenext', '--allowImportingTsExtensions', '--skipLibCheck', '--pretty', 'false', 'check.ts'], { cwd: a.work, encoding: 'utf8', maxBuffer: 1 << 28 });
const out = t.stdout + t.stderr;
const errs = [];
// An error is its first line plus the indented lines that follow it (TypeScript's elaboration chain).
for (const l of out.split('\n')) {
  const m = l.match(/^check\.ts\((\d+),\d+\): error (TS\d+): (.*)$/);
  if (m) errs.push({ line: +m[1], code: m[2], msg: m[3] });
  else if (/^\s/.test(l) && errs.length) errs[errs.length - 1].msg += `\n${l}`;
}
const other = out.split('\n').filter((l) => l.trim() && !/^check\.ts\(\d+/.test(l) && !/^\s/.test(l));
const failing = new Map();
for (const e of errs) {
  const k = map.get(e.line);
  if (!k) { other.push(`unmapped line ${e.line}: ${e.msg}`); continue; }
  const key = `${k.id}|${k.dir}`;
  if (!failing.has(key)) failing.set(key, { ...k, msg: e.msg });
}
// Classify by the first difference TypeScript names.
// The innermost line of the chain names the actual difference.
const leaf = (msg) => msg.trim().split('\n').pop().trim();
const cls = (msg) => {
  const l = leaf(msg);
  if (/is optional in type .* but required in type/.test(l)) return 'E3 optional in one, required in the other (default)';
  if (/'undefined' is not assignable/.test(l) || /exactOptionalPropertyTypes/.test(msg)) return 'E1/E2 optional | undefined (exactOptionalPropertyTypes)';
  return 'other';
};
const rows = [...failing.values()].map((f) => ({ ...f, class: cls(f.msg), leaf: leaf(f.msg) }));
const byClass = {};
for (const r of rows) { const k = `${r.class} | ${r.dir} | ${r.part}`; byClass[k] = (byClass[k] ?? 0) + 1; }
const summary = { parts_checked: n, assertions: n * 2, tsc_exit: t.status, failing_assertions: rows.length, parts_with_mismatch: new Set(rows.map((r) => r.id)).size, by_class: byClass, other_tsc_output: other.slice(0, 20) };
// Normalisation (§2.7.1): a non-required property with a `default` is required in z.output and optional in the
// openapi-typescript type. Helper: DefaultsOptional<T, K> = Omit<T, K> & Partial<Pick<T, K>>, K = the part's
// non-required properties (or parameters) that carry a `default` in the contract. Re-check every E3 row with it.
const { getPtr } = await import('./corpus.mjs');
const defaulted = (r) => {
  if (r.synthSchema) return Object.entries(r.synthSchema.properties).filter(([k, v]) => !r.synthSchema.required.includes(k) && getPtr(ctx.doc, v.$ref.replace(/^urn:bp:c/, '')).default !== undefined).map(([k]) => k);
  let sch = getPtr(ctx.doc, r.ptr);
  if (sch.$ref) sch = getPtr(ctx.doc, sch.$ref);
  return Object.entries(sch.properties ?? {}).filter(([k, v]) => !(sch.required ?? []).includes(k) && v.default !== undefined).map(([k]) => k);
};
const e3 = rows.filter((x) => x.class.startsWith('E3'));
const byId = new Map(roots(ctx).map((r) => [r.id, r]));
const nl = [...lines.slice(0, 4), 'type DefaultsOptional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;'];
const nmap = new Map();
for (const [i, x] of e3.entries()) {
  const r = byId.get(x.id);
  const K = defaulted(r);
  const otsLine = lines.find((l) => l.includes(`output<typeof Z.${r.zodName}>`) && l.startsWith('export const o2z_'));
  const ots = otsLine.match(/\(v: (.*)\): output</)[1];
  const zo = `DefaultsOptional<output<typeof Z.${r.zodName}>, ${K.map((k) => JSON.stringify(k)).join(' | ') || 'never'}>`;
  nl.push(`export const nz2o_${i} = (v: ${zo}): ${ots} => v;`); nmap.set(nl.length, `${x.id} zod->ots`);
  nl.push(`export const no2z_${i} = (v: ${ots}): ${zo} => v;`); nmap.set(nl.length, `${x.id} ots->zod`);
  x.normalised_keys = K;
}
writeFileSync(join(a.work, 'normalised.ts'), `${nl.join('\n')}\n`);
const t2 = spawnSync(a.tsc, ['--noEmit', '--strict', '--exactOptionalPropertyTypes', '--noUncheckedIndexedAccess', '--target', 'es2023', '--module', 'nodenext', '--moduleResolution', 'nodenext', '--allowImportingTsExtensions', '--skipLibCheck', '--pretty', 'false', 'normalised.ts'], { cwd: a.work, encoding: 'utf8', maxBuffer: 1 << 28 });
const nerr = new Set();
for (const l of (t2.stdout + t2.stderr).split('\n')) { const m = l.match(/^normalised\.ts\((\d+),/); if (m) nerr.add(nmap.get(+m[1]) ?? `unmapped ${m[1]}`); }
summary.e3_rows = e3.length;
summary.e3_normalised_mutually_assignable = e3.length - new Set([...nerr].map((x) => x.replace(/ (zod->ots|ots->zod)$/, ''))).size;
summary.e3_still_failing_after_normalisation = [...nerr];
summary.normalisation_tsc_exit = t2.status;
summary.residual_unexplained = rows.filter((x) => x.class === 'other').length;
writeFileSync(join(a.work, 'result.json'), JSON.stringify({ summary, rows }, null, 1));
for (const r of rows.filter((x) => !x.class.startsWith('E1/E2'))) console.log(`${r.class.slice(0, 2)} ${r.id} ${r.dir}: ${r.leaf.slice(0, 300)}`);
console.log(JSON.stringify(summary, null, 2));
