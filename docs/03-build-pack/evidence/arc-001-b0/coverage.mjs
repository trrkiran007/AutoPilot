#!/usr/bin/env node
// ARC-001 B0 evidence tooling (not pipeline code). T3 coverage: every component schema and every operation part
// (JSON body, path, query, header parameters, each 2xx JSON response) has a zod export in the generated file.
// Usage (from the B0 scratch project): node coverage.mjs --contract <yaml> --gen <orval|heyapi> --zod <zod.gen.ts>
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(join(process.cwd(), 'noop.js'));
const YAML = require('yaml');
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const doc = YAML.parse(readFileSync(args.contract, 'utf8'));
const Z = await import(pathToFileURL(resolve(args.zod)).href);
const P = (id) => id.charAt(0).toUpperCase() + id.slice(1);
const names = args.gen === 'heyapi'
  ? { schema: (n) => `z${n}`, body: (o) => `z${P(o)}Body`, path: (o) => `z${P(o)}Path`, query: (o) => `z${P(o)}Query`, header: (o) => `z${P(o)}Headers`, response: (o) => `z${P(o)}Response` }
  : { schema: (n) => n, body: (o) => `${P(o)}Body`, path: (o) => `${P(o)}Params`, query: (o) => `${P(o)}QueryParams`, header: (o) => `${P(o)}Header`, response: (o) => `${P(o)}Response` };
const deref = (x) => (x?.$ref ? x.$ref.replace(/^#\//, '').split('/').reduce((o, s) => o[s], doc) : x);
const expected = [];
for (const n of Object.keys(doc.components.schemas)) expected.push(['schema', n, names.schema(n)]);
let ops = 0;
for (const [p, item] of Object.entries(doc.paths)) {
  for (const [m, op] of Object.entries(item)) {
    if (!op?.operationId) continue;
    ops++;
    const params = [...(item.parameters ?? []), ...(op.parameters ?? [])].map(deref);
    for (const loc of ['path', 'query', 'header']) if (params.some((x) => x.in === loc)) expected.push([loc, op.operationId, names[loc](op.operationId)]);
    if (deref(op.requestBody)?.content?.['application/json']) expected.push(['body', op.operationId, names.body(op.operationId)]);
    if (Object.entries(op.responses ?? {}).some(([c, r]) => /^2/.test(c) && deref(r).content?.['application/json'])) expected.push(['response', op.operationId, names.response(op.operationId)]);
  }
}
const missing = expected.filter(([, , n]) => !Z[n] || typeof Z[n].safeParse !== 'function');
const byKind = {};
for (const [k] of expected) byKind[k] = (byKind[k] ?? 0) + 1;
const zCoerce = (readFileSync(args.zod, 'utf8').match(/\.coerce\./g) ?? []).length;
console.log(JSON.stringify({ operations: ops, expected_exports: expected.length, by_part: byKind, missing: missing.map((m) => m.join(' ')), z_coerce_occurrences: zCoerce }, null, 2));
process.exit(missing.length ? 1 : 0);
