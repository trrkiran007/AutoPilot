#!/usr/bin/env node
// ARC-001 B0 evidence tooling (not pipeline code; never run in CI).
//
// Checks CONTRACT-PIPELINE-SPEC.md against the D-4 inventory:
//   - Appendix A.1, A.2, B, D and E list exactly the inventory's pointers for groups A, folded, B, composition and E,
//     each pointer once, and every inventory node appears in exactly one appendix;
//   - Appendix B's classification column matches the inventory's class for each row;
//   - the D-4 totals table in spec section 2.3.2 (between the d4-totals markers) matches d4-summary.json.
// Usage: node verify-appendices.mjs <spec.md> <d4-inventory.json> <d4-summary.json>   (no dependencies)
import { readFileSync } from 'node:fs';

const [specPath, invPath, sumPath] = process.argv.slice(2);
const spec = readFileSync(specPath, 'utf8');
const inv = JSON.parse(readFileSync(invPath, 'utf8'));
const sum = JSON.parse(readFileSync(sumPath, 'utf8'));
const errors = [];

function section(startHeading, endHeading) {
  const s = spec.indexOf(startHeading);
  if (s < 0) { errors.push(`missing heading: ${startHeading}`); return ''; }
  const e = endHeading ? spec.indexOf(endHeading, s + 1) : spec.length;
  return spec.slice(s, e < 0 ? spec.length : e);
}
function rows(text) {
  return text.split('\n').filter((l) => /^\| [A-E]\d+ \| `#\//.test(l)).map((l) => {
    const cells = l.replace(/ \|$/, '').split(' | ');
    return { id: cells[0].slice(2), pointer: cells[1].replace(/`/g, ''), cells };
  });
}

const sections = {
  A: rows(section('### A.1 ', '### A.2 ')),
  folded: rows(section('### A.2 ', '## Appendix B.')),
  B: rows(section('## Appendix B.', '## Appendix C.')),
  composition: rows(section('## Appendix D.', '## Appendix E.')),
  E: rows(section('## Appendix E.', null)),
};

const seen = new Map();
for (const [group, list] of Object.entries(sections)) {
  const expected = inv.filter((r) => r.group === group).map((r) => r.pointer);
  const got = list.map((r) => r.pointer);
  for (const p of expected) if (!got.includes(p)) errors.push(`${group}: missing ${p}`);
  for (const p of got) if (!expected.includes(p)) errors.push(`${group}: not in inventory group: ${p}`);
  for (const r of list) {
    if (seen.has(r.pointer)) errors.push(`listed twice: ${r.pointer} (${seen.get(r.pointer)} and ${r.id})`);
    seen.set(r.pointer, r.id);
  }
  console.log(`${group.padEnd(12)} spec rows ${String(got.length).padStart(3)}  inventory ${String(expected.length).padStart(3)}`);
}
for (const r of inv) if (!seen.has(r.pointer)) errors.push(`inventory node in no appendix: ${r.pointer}`);

const invBy = new Map(inv.map((r) => [r.pointer, r]));
for (const r of sections.B) {
  const want = invBy.get(r.pointer)?.classification;
  const cls = r.cells[3].toLowerCase();
  const got = cls.includes('closed') ? 'closed' : cls.includes('provider') ? 'provider' : cls.includes('extensible') ? 'extensible' : '?';
  if (want !== got) errors.push(`B class mismatch ${r.id}: spec ${got}, inventory ${want}`);
  if (invBy.get(r.pointer)?.review.split(' ')[0] !== r.id) errors.push(`B id mismatch ${r.id} vs ${invBy.get(r.pointer)?.review}`);
}

// D-4 totals table: lines "| <label> | <number> | ..." between <!-- d4-totals:start --> and <!-- d4-totals:end -->.
const t = spec.match(/<!-- d4-totals:start -->([\s\S]*?)<!-- d4-totals:end -->/);
const want = {
  'Schema nodes in scope': sum.totals.all_nodes,
  'Object nodes': sum.totals.object_nodes,
  'Composition nodes': sum.totals.composition_nodes,
  'Objects with no value (Appendix A)': sum.objects_by_current_value.absent,
  'Objects declaring `false` (Appendix E)': sum.objects_by_current_value.false,
  'Objects declaring `true` (Appendix B)': sum.objects_by_current_value.true,
  'Objects declaring a schema (Appendix B)': sum.objects_by_current_value.schema,
  'A.1 retained, proposed closed': sum.groups.appendix_A1_no_value_retained_objects,
  'A.2 folded into AuditEventDetail': sum.groups.appendix_A2_no_value_folded_object_branch,
  'Retained object schemas after C-1': sum.retained_objects_after_d4.total,
  'Closed after C-1': sum.retained_objects_after_d4.closed,
  'Extensible after C-1': sum.retained_objects_after_d4.extensible,
  'Provider after C-1': sum.retained_objects_after_d4.provider,
  'Typed maps after C-1': sum.retained_objects_after_d4.typed_maps,
};
if (!t) errors.push('d4-totals table markers not found');
else {
  const found = {};
  for (const l of t[1].split('\n')) {
    const m = l.match(/^\| (.+?) \| \*{0,2}(\d+)\*{0,2} \|/);
    if (m) found[m[1]] = Number(m[2]);
  }
  for (const [k, v] of Object.entries(want)) {
    if (found[k] !== v) errors.push(`totals: "${k}" spec ${found[k]} inventory ${v}`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('appendices and totals match the inventory');
