// ARC-001-C1 evidence tooling (never run in CI). Per-row diff of the C-1 inventory against the APPROVED inventory.
//   node classification-diff.mjs --approved <approved d4-inventory.json> --c1 <C-1 d4-inventory.json> [--out <file.tsv>]
// Every row gets exactly one explanation; any row that fits none is UNEXPLAINED and the exit code is 1.
import { readFileSync, writeFileSync } from 'node:fs';

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const approved = JSON.parse(readFileSync(a.approved, 'utf8'));
const c1 = JSON.parse(readFileSync(a.c1, 'utf8'));

const TARGET = '#/components/schemas/AuditEventDetail';
const FOLDED = `${TARGET}/allOf/1`;
const moved = (p) => (p.startsWith(`${FOLDED}/properties/`) ? `${TARGET}/properties/${p.slice(`${FOLDED}/properties/`.length)}` : p);
// The three object nodes spec §2.10 items 1 and 2 add (closed, `false`).
const ADDED = new Set([
  '#/paths/~1health/get/responses/200/content/application~1json/schema',
  '#/components/schemas/ValidationFailedDetails',
  '#/components/schemas/ValidationFailedDetails/properties/field_errors/items',
]);
const byPtr = new Map(c1.map((r) => [r.pointer, r]));
const used = new Set();
const out = [];
const add = (approvedPtr, c1Ptr, before, after, why) => out.push({ approvedPtr, c1Ptr, before, after, why });
const expectAfter = (r) => (r.classification === 'closed' || r.classification === 'flatten-to-closed' ? 'false' : r.current);

for (const r of approved) {
  const ptr = moved(r.pointer);
  const n = byPtr.get(ptr);
  const before = `${r.kind}/${r.current}/${r.classification}`;
  if (r.group === 'folded') {
    add(r.pointer, '', before, '(removed)', n ? 'UNEXPLAINED: folded branch still present' : 'A.2: folded into the flat AuditEventDetail (removed)');
    continue;
  }
  if (!n) { add(r.pointer, ptr, before, '(missing)', 'UNEXPLAINED: approved node missing'); continue; }
  used.add(ptr);
  const after = `${n.kind}/${n.current}/${n.classification}`;
  let why;
  if (r.pointer === TARGET) {
    why = n.kind === 'object' && n.current === 'false' && n.classification === 'closed' ? 'D2: allOf flattened into one closed object' : 'UNEXPLAINED';
  } else if (r.group === 'composition') {
    why = n.kind === r.kind && n.current === r.current && n.group === 'composition' ? 'D1: wrapper unchanged, no keywords' : 'UNEXPLAINED';
  } else if (n.kind !== r.kind || n.classification !== r.classification || n.current !== expectAfter(r)) {
    why = 'UNEXPLAINED';
  } else if (r.group === 'A') why = 'A.1: absent -> false (closed)';
  else if (r.group === 'E') why = 'E: already false, unchanged';
  else if (r.group === 'B' && r.classification === 'closed') why = `${r.review}: took twin shape, true -> false (closed)`;
  else if (r.group === 'B') why = `${r.review}: ${r.classification}, value kept (${r.current})${ptr !== r.pointer ? ', pointer moved by the flattening' : ''}`;
  else why = 'UNEXPLAINED';
  add(r.pointer, ptr, before, after, why);
}
for (const n of c1) {
  if (used.has(n.pointer)) continue;
  const after = `${n.kind}/${n.current}/${n.classification}`;
  add('', n.pointer, '(new)', after, ADDED.has(n.pointer) && n.current === 'false' && n.classification === 'closed' ? 'Added by spec §2.10 item 1 or 2 (closed)' : 'UNEXPLAINED: new node');
}
const tally = {};
for (const o of out) { const k = o.why.replace(/^(B\d+)[^:]*:/, 'B:').replace(/\(true\)|\(schema\)/, '(…)'); tally[k] = (tally[k] ?? 0) + 1; }
const unexplained = out.filter((o) => o.why.startsWith('UNEXPLAINED'));
if (a.out) writeFileSync(a.out, ['approved_pointer\tc1_pointer\tbefore(kind/current/class)\tafter(kind/current/class)\texplanation', ...out.map((o) => [o.approvedPtr, o.c1Ptr, o.before, o.after, o.why].join('\t'))].join('\n') + '\n');
console.log(JSON.stringify({ approved_rows: approved.length, c1_rows: c1.length, diff_rows: out.length, tally, unexplained: unexplained.length }, null, 2));
for (const u of unexplained) console.log(u);
process.exit(unexplained.length ? 1 : 0);
