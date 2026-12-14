#!/usr/bin/env node
// ARC-001 B0 round 2, T6: formats and patterns (spec §2.11 T6), at every site in the contract that orval emits.
// EXPECTED results are written below BEFORE the run, from what the contract means: JSON Schema 2020-12 §7.3 formats
// (date-time and date: RFC 3339 §5.6 ABNF; email: RFC 5321 Mailbox; uri: RFC 3986 URI, scheme required;
// uuid: RFC 4122 §3 ABNF, hex digits in 8-4-4-4-12, no urn prefix) and the ECMA-262 regex of each `pattern`.
// Each value is substituted at each site of a synthesised valid root instance, then judged by Ajv (2020-12 +
// ajv-formats 3.0.1, full mode) and by the orval zod export. Pass column: zod's result equals the expected result,
// or the difference is listed; a zod ACCEPT of an expected REJECT on a request part is the case that cannot be listed.
//   node t6-formats-patterns.mjs --contract <openapi.yaml> --zod <zod.gen.ts> --out <result.json>
import { writeFileSync } from 'node:fs';
import { load, roots, synth, setAt, getPtr } from './corpus.mjs';

const A = 'accept', R = 'reject';
export const FORMATS = {
  'date-time': [
    ['2026-12-14T10:00:00Z', A, 'UTC'], ['2026-12-14T10:00:00+05:30', A, 'IST offset'], ['2026-12-14T10:00:00-08:00', A, 'negative offset'],
    ['2026-12-14T10:00:00.123Z', A, 'fraction'], ['2026-12-14T10:00:00.123456+05:30', A, 'micro fraction + offset'],
    ['2024-02-29T00:00:00Z', A, 'leap day'], ['2016-12-31T23:59:60Z', A, 'leap second (RFC 3339 time-second 60)'],
    ['2026-12-14t10:00:00z', A, 'lower-case t and z (RFC 3339 §5.6 NOTE)'], ['2026-12-14T10:00:00+00:00', A, '+00:00'],
    ['2026-12-14T10:00:00', R, 'no offset'], ['2026-12-14', R, 'date only'], ['2026-12-14T10:00Z', R, 'no seconds'],
    ['2026-12-14 10:00:00Z', R, 'space separator (not in the ABNF)'], ['2026-12-14T10:00:00+0530', R, 'offset without colon'],
    ['2026-12-14T10:00:00+05', R, 'hour-only offset'], ['2026-02-30T10:00:00Z', R, 'Feb 30'], ['2025-02-29T00:00:00Z', R, 'non-leap Feb 29'],
    ['2026-13-01T00:00:00Z', R, 'month 13'], ['2026-12-14T24:00:00Z', R, 'hour 24'], ['2026-12-14T10:00:00.Z', R, 'empty fraction'],
    ['20261214T100000Z', R, 'basic format'], ['', R, 'empty'],
  ],
  date: [
    ['2026-12-14', A, 'date'], ['2024-02-29', A, 'leap day'], ['2025-02-29', R, 'non-leap Feb 29'], ['2026-1-01', R, 'one-digit month'],
    ['2026-12-14T00:00:00Z', R, 'date-time'], ['2026-12-32', R, 'day 32'], ['', R, 'empty'],
  ],
  uuid: [
    ['6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f', A, 'v4'], ['01890A5D-AC96-774B-BCCE-B302099A8057', A, 'v7 upper-case'],
    ['00000000-0000-0000-0000-000000000000', A, 'nil'], ['ffffffff-ffff-ffff-ffff-ffffffffffff', A, 'max'],
    ['00000000-0000-0000-0000-000000000001', A, 'version nibble 0, not nil (RFC 4122 ABNF is hex only)'],
    ['6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f', A, 'version nibble 9 (ABNF hex only)'], ['6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f', A, 'variant nibble 0 (ABNF hex only)'],
    ['urn:uuid:6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f', R, 'urn prefix (not the string representation)'],
    ['6f1c2d3e4b5a4c6d8e7f0a1b2c3d4e5f', R, 'no hyphens'], ['{6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f}', R, 'braces'],
    ['6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5', R, '35 chars'], ['6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5g', R, 'non-hex'], ['', R, 'empty'],
  ],
  email: [
    ['synthetic@example.test', A, 'plain'], ['synthetic+tag@example.test', A, 'plus tag'], ['first.last@sub.example.test', A, 'dots, subdomain'],
    ['synthetic@localhost', A, 'single-label domain (RFC 5321 Domain)'], ['"quoted local"@example.test', A, 'quoted local part (RFC 5321)'],
    ['synthetic@[192.0.2.1]', A, 'address literal (RFC 5321)'], ["o'neil@example.test", A, 'apostrophe atext'],
    ['plainaddress', R, 'no @'], ['@example.test', R, 'no local part'], ['synthetic@', R, 'no domain'], ['a..b@example.test', R, 'consecutive dots'],
    ['.a@example.test', R, 'leading dot'], ['a@example..test', R, 'empty label'], ['a b@example.test', R, 'space'],
    ['ü@example.test', R, 'non-ASCII (that is idn-email)'], ['a@-example.test', R, 'label starts with hyphen'],
  ],
  uri: [
    ['https://example.test/synthetic', A, 'https'], ['https://example.test/a?b=1#c', A, 'query and fragment'], ['mailto:synthetic@example.test', A, 'mailto'],
    ['urn:isbn:0451450523', A, 'urn'], ['https://[2001:db8::1]/x', A, 'IPv6 host'], ['https://example.test/%E2%82%AC', A, 'percent-encoded'],
    ['javascript:void(0)', A, 'any scheme is a URI (the deep_link rule is prose, not schema)'],
    ['/relative/path', R, 'relative reference'], ['example.test/x', R, 'no scheme'], ['https://example.test/a b', R, 'space in path'],
    ['https://exa mple.test/', R, 'space in host'], ['http://[bad/', R, 'broken IP literal'], ['https://example.test/%zz', R, 'bad percent-encoding'],
    ['', R, 'empty'],
  ],
};
export const PATTERNS = {
  '^([01][0-9]|2[0-3]):[0-5][0-9]$': [['00:00', A], ['23:59', A], ['09:30', A], ['24:00', R], ['9:30', R], ['09:60', R], ['09:30:00', R], ['09:30\n', R]],
  '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$': [['29ABCDE1234F1Z5', A], ['27AAPFU0939F1ZV', A], ['29abcde1234f1z5', R], ['29ABCDE1234F0Z5', R], ['29ABCDE1234F1Y5', R], ['29ABCDE1234F1Z', R], ['29ABCDE1234F1Z5\n', R]],
  '^[0-9]{6}$': [['000000', A], ['123456', A], ['12345', R], ['1234567', R], ['12345a', R], ['１２３４５６', R], ['123456\n', R]],
  '^[a-f0-9]{64}$': [['a'.repeat(64), A], ['0123456789abcdef'.repeat(4), A], ['A'.repeat(64), R], ['a'.repeat(63), R], ['a'.repeat(65), R], ['g'.repeat(64), R]],
  '^[a-z0-9-]{3,48}$': [['abc', A], ['a'.repeat(48), A], ['my-slug-1', A], ['ab', R], ['a'.repeat(49), R], ['My-slug', R], ['my_slug', R], ['my slug', R]],
  '^[a-z][a-z0-9_.-]{1,63}$': [['ab', A], ['a'.repeat(64), A], ['brand.tone_v1-x', A], ['a', R], ['1abc', R], ['Abc', R], ['a'.repeat(65), R], ['a b', R]],
  '^\\d{4}-\\d{2}$': [['2026-12', A], ['2026-13', A], ['2026-1', R], ['26-12', R], ['2026-12-01', R], ['٢٠٢٦-١٢', R], ['2026-12\n', R]],
  '^job_[0-9A-Za-z]+$': [['job_A1', A], [`job_${'a'.repeat(60)}`, A], ['job_', R], ['job-1', R], ['JOB_1', R], ['job_a b', R], [`job_${'a'.repeat(61)}`, R]],
  '^wait=([0-9]|10)$': [['wait=0', A], ['wait=10', A], ['wait=11', R], ['wait=01', R], ['wait=-1', R], ['respond-async', R]],
};

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const ctx = await load(a.contract, a.zod);
const rows = [];
const sites = new Map();
for (const r of roots(ctx)) {
  if (r.missing) continue;
  const visits = [];
  const valid = synth(ctx.doc, r.synthSchema ?? getPtr(ctx.doc, r.ptr), r.ptr ?? `(${r.part})`, [], visits);
  const seen = new Set();
  for (const { ptr, path, schema: s } of visits) {
    const key = `${ptr}|${path.join('/')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const tests = [];
    if (s.format && FORMATS[s.format]) for (const [v, e, why] of FORMATS[s.format]) tests.push({ construct: `format ${s.format}`, v, e, why });
    if (s.pattern) {
      if (!PATTERNS[s.pattern]) throw new Error(`no expected values for pattern ${s.pattern}`);
      for (const [v, e] of PATTERNS[s.pattern]) tests.push({ construct: `pattern ${s.pattern}`, v, e, why: '' });
    }
    if (!tests.length) continue;
    sites.set(ptr, (sites.get(ptr) ?? 0) + 1);
    for (const t of tests) {
      // A value the site's maxLength already excludes is expected rejected whatever the format says.
      let e = t.e;
      if (typeof s.maxLength === 'number' && [...t.v].length > s.maxLength) e = R;
      const inst = setAt(valid, path, t.v);
      const ajv = r.ajv(inst) ? A : R;
      const zod = r.zod.safeParse(inst).success ? A : R;
      rows.push({ construct: t.construct, value: t.v, why: t.why, expected: e, ajv, zod, root: r.id, part: r.part, request: r.request, site: ptr, maxLength: s.maxLength });
    }
  }
}
const agg = new Map();
for (const x of rows) {
  const k = `${x.construct}\u0000${x.value}\u0000${x.expected}`;
  const g = agg.get(k) ?? { construct: x.construct, value: x.value, why: x.why, expected: x.expected, ajv: new Set(), zod: new Set(), instances: 0, request_instances: 0, zod_accepts_expected_reject_on_request: 0 };
  g.ajv.add(x.ajv); g.zod.add(x.zod); g.instances++; if (x.request) g.request_instances++;
  if (x.request && x.expected === R && x.zod === A) g.zod_accepts_expected_reject_on_request++;
  agg.set(k, g);
}
const table = [...agg.values()].map((g) => ({ ...g, ajv: [...g.ajv].join('/'), zod: [...g.zod].join('/') }));
const zodDiff = table.filter((g) => g.zod !== g.expected);
const ajvDiff = table.filter((g) => g.ajv !== g.expected);
const summary = {
  sites: sites.size, instances: rows.length, value_cases: table.length,
  zod_matches_expected: table.length - zodDiff.length, zod_differs: zodDiff.length,
  ajv_differs_from_expected: ajvDiff.length,
  zod_accepts_expected_reject_on_request_instances: rows.filter((x) => x.request && x.expected === R && x.zod === A).length,
  zod_accepts_expected_reject_any_instances: rows.filter((x) => x.expected === R && x.zod === A).length,
};
writeFileSync(a.out, JSON.stringify({ summary, table, zod_differs: zodDiff, ajv_differs: ajvDiff }, null, 1));
console.log(JSON.stringify(summary, null, 2));
const fmt = (g) => `${g.construct.padEnd(48)} ${JSON.stringify(g.value).padEnd(50)} exp=${g.expected} ajv=${g.ajv} zod=${g.zod} n=${g.instances} req=${g.request_instances} ${g.why}`;
console.log('\nzod differs from expected:'); zodDiff.forEach((g) => console.log(fmt(g)));
console.log('\nAjv differs from expected:'); ajvDiff.forEach((g) => console.log(fmt(g)));
