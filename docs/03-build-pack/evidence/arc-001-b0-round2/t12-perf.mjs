#!/usr/bin/env node
// ARC-001 B0 round 2, T12: generation time and parse time (spec §2.11 T12).
// EXPECTED (before the run): generation well under the 60 s limit (round 1 saw about 1-2 s wall clock);
// safeParse of a 100-item list response p95 well under 5 ms.
// Method: generation = 5 sequential orval runs (wall clock, process spawn included). Parse = for EVERY list response
// (a 2xx JSON response with a top-level `data` array), a SYNTHETIC valid page of 100 items (maximal items: every
// optional property present); 100 warm-up parses, then 1,000 timed safeParse calls; p50/p95/p99/max per list.
// The gate value is the worst p95 across all lists.
//   node t12-perf.mjs --contract <yaml> --zod <zod.gen.ts> --orval <bin> --config <orval config> --work <dir> --out <json>
import { writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import os from 'node:os';
import { load, roots, synth, getPtr, clone } from './corpus.mjs';

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
mkdirSync(a.work, { recursive: true });
const gen = [];
for (let i = 1; i <= 5; i++) {
  const t0 = process.hrtime.bigint();
  const r = spawnSync(a.orval, ['--config', a.config], { env: { ...process.env, B0_INPUT: a.contract, B0_OUT: join(a.work, `gen${i}`) }, encoding: 'utf8' });
  gen.push({ run: i, exit: r.status, ms: Number(process.hrtime.bigint() - t0) / 1e6 });
}
const ctx = await load(a.contract, a.zod);
const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.ceil((p / 100) * xs.length) - 1)];
const lists = [];
for (const r of roots(ctx)) {
  if (r.part !== 'response' || r.missing) continue;
  let s = getPtr(ctx.doc, r.ptr);
  if (s.$ref) s = getPtr(ctx.doc, s.$ref);
  if (s.properties?.data?.type !== 'array') continue;
  const page = synth(ctx.doc, s, r.ptr, [], []);
  page.data = Array.from({ length: 100 }, () => clone(page.data[0]));
  const ok = r.zod.safeParse(page).success && r.ajv(page);
  for (let i = 0; i < 100; i++) r.zod.safeParse(page);
  const ts = [];
  for (let i = 0; i < 1000; i++) {
    const t0 = process.hrtime.bigint();
    r.zod.safeParse(page);
    ts.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  ts.sort((x, y) => x - y);
  lists.push({ id: r.id, bytes: JSON.stringify(page).length, valid_zod_and_ajv: ok, p50_ms: +pct(ts, 50).toFixed(4), p95_ms: +pct(ts, 95).toFixed(4), p99_ms: +pct(ts, 99).toFixed(4), max_ms: +ts[ts.length - 1].toFixed(4) });
}
lists.sort((x, y) => y.p95_ms - x.p95_ms);
const summary = {
  host: { platform: process.platform, arch: process.arch, node: process.version, cpus: os.cpus().length, cpu_model: os.cpus()[0]?.model },
  generation_ms: gen.map((g) => +g.ms.toFixed(0)), generation_exits: gen.map((g) => g.exit), generation_max_ms: +Math.max(...gen.map((g) => g.ms)).toFixed(0),
  lists_timed: lists.length, all_pages_valid: lists.every((l) => l.valid_zod_and_ajv),
  worst_p95_ms: lists[0]?.p95_ms, worst_p95_list: lists[0]?.id, median_of_p95_ms: lists[Math.floor(lists.length / 2)]?.p95_ms,
};
writeFileSync(a.out, JSON.stringify({ summary, lists }, null, 1));
console.log(JSON.stringify({ summary, top5: lists.slice(0, 5) }, null, 2));
