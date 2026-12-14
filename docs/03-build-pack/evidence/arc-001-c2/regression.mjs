#!/usr/bin/env node
// ARC-001-C2 regression evidence (architect-run; not pipeline code; never run in CI).
// C2 removes two response-side `default`s (Workspace.timezone, PublishJob.max_attempts). Both fields stay required.
// Judged on orval zod output generated with the round-2 candidate configuration (PR #9 at de837d9).
//
// EXPECTED (stated before the first run):
//   on the C2 output (--expect c2): every assertion holds, exit 0:
//     R1  a valid Workspace and each Workspace-carrying response export parses;
//     R2  the same with `timezone` removed is REJECTED by zod (and by Ajv);
//     R3  a valid PublishJob and each PublishJob-carrying response export parses;
//     R4  the same with `max_attempts` removed is REJECTED by zod (and by Ajv);
//     R5  CreateWorkspaceBody / WorkspaceCreate without `timezone` parses and zod's output has timezone "Asia/Kolkata".
//   negative control, on the C-1 output (--expect c1): R2 and R4 do NOT hold (zod fills the default and accepts), so
//     the script reports those failures and exits 1; R1, R3 and R5 still hold.
// Usage (from a project where yaml, ajv, ajv-formats and zod resolve):
//   node regression.mjs --corpus <arc-001-b0-round2/corpus.mjs> --contract <openapi.yaml> --zod <zod.gen.ts> --out <json>
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const { load, synth, getPtr, delAt, clone } = await import(pathToFileURL(resolve(a.corpus)).href);
const ctx = await load(a.contract, a.zod);
const { doc, Z, ajv } = ctx;
const v = (ptr) => ajv.getSchema(`urn:bp:c${ptr}`);
const mk = (name) => synth(doc, getPtr(doc, `#/components/schemas/${name}`), `#/components/schemas/${name}`, [], []);
const respPtr = (path, method, code) => `#/paths/${path.replace(/~/g, '~0').replace(/\//g, '~1')}/${method}/responses/${code}/content/application~1json/schema`;
const opOf = (id) => {
  for (const [p, item] of Object.entries(doc.paths)) for (const [m, op] of Object.entries(item)) if (op?.operationId === id) {
    const code = Object.keys(op.responses).find((c) => /^2/.test(c));
    return { ptr: respPtr(p, m, code), schema: getPtr(doc, respPtr(p, m, code)) };
  }
  throw new Error(`no operation ${id}`);
};
const results = [];
const check = (id, rule, zodSchema, ajvFn, inst, wantOk, extra) => {
  const z = zodSchema.safeParse(inst);
  const aj = ajvFn(inst);
  let ok = z.success === wantOk && aj === wantOk;
  let note = '';
  if (ok && extra) { const e = extra(z.data); ok = e.ok; note = e.note; }
  results.push({ rule, id, want: wantOk ? 'accept' : 'reject', zod: z.success ? 'accept' : 'reject', ajv: aj ? 'accept' : 'reject', holds: ok, note });
};
const cases = [
  { schema: 'Workspace', field: 'timezone', rules: ['R1', 'R2'], ops: ['getWorkspace', 'createWorkspace', 'updateWorkspace', 'listWorkspaces'] },
  { schema: 'PublishJob', field: 'max_attempts', rules: ['R3', 'R4'], ops: ['getPublishJob', 'cancelPublishJob', 'resolveUnknownOutcome', 'listPublishJobs'] },
];
for (const c of cases) {
  const item = mk(c.schema);
  check(`schema ${c.schema}`, c.rules[0], Z[c.schema], v(`#/components/schemas/${c.schema}`), item, true);
  check(`schema ${c.schema} -${c.field}`, c.rules[1], Z[c.schema], v(`#/components/schemas/${c.schema}`), delAt(item, [c.field]), false);
  for (const op of c.ops) {
    const { ptr, schema } = opOf(op);
    const zs = Z[`${op.charAt(0).toUpperCase()}${op.slice(1)}Response`];
    const list = !schema.$ref && (schema.properties?.data || getPtr(doc, schema.$ref ?? '#')?.properties?.data);
    const valid = synth(doc, schema, ptr, [], []);
    const path = list ? ['data', 0, c.field] : [c.field];
    if (list) valid.data = [clone(item)];
    check(`${op} response`, c.rules[0], zs, v(ptr), valid, true);
    check(`${op} response -${c.field}`, c.rules[1], zs, v(ptr), delAt(valid, path), false);
  }
}
const body = { name: 'Synthetic workspace', slug: 'synthetic-ws' };
for (const [id, zs, ptr] of [['schema WorkspaceCreate', Z.WorkspaceCreate, '#/components/schemas/WorkspaceCreate'], ['createWorkspace body', Z.CreateWorkspaceBody, '#/components/schemas/WorkspaceCreate']]) {
  check(`${id} without timezone`, 'R5', zs, v(ptr), clone(body), true, (d) => ({ ok: d.timezone === 'Asia/Kolkata', note: `output timezone = ${JSON.stringify(d.timezone)}` }));
}
const failed = results.filter((r) => !r.holds);
const byRule = {};
for (const r of results) { byRule[r.rule] ??= { cases: 0, hold: 0 }; byRule[r.rule].cases++; if (r.holds) byRule[r.rule].hold++; }
const summary = { cases: results.length, hold: results.length - failed.length, failed: failed.length, by_rule: byRule };
writeFileSync(a.out, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary));
for (const r of failed) console.log(`FAIL ${r.rule} ${r.id}: want ${r.want}, zod ${r.zod}, ajv ${r.ajv} ${r.note}`);
process.exit(failed.length ? 1 : 0);
