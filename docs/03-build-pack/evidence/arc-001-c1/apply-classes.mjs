// ARC-001-C1 evidence tooling (never run in CI). Text-level edit of openapi.yaml that applies the APPROVED D-4
// classification (docs/03-build-pack/evidence/arc-001-b0/d4-inventory.json, approved 2026-12-14) without
// re-serialising the file, so formatting and comments are kept.
//
//   node apply-classes.mjs --input <openapi.yaml> --inventory <d4-inventory.json> --out <openapi.yaml>
//
// For every inventory row except the hand-edited ones (below), it adds to the object node:
//   - `additionalProperties: false` when the approved classification is `closed` and the node declares no value;
//   - `x-bp-object-class: <classification>` always.
// Rows already carrying `additionalProperties` keep their value. Block maps get two lines after the `type:` line
// (or before the first key if there is no `type:`); flow maps `{ ... }` get the fields before the closing brace.
// Hand-edited, and skipped here (spec §2.10 item 3): AuditEventDetail (flattened) and everything under it, and the
// four Appendix B flags (B16-B18, B21), which first take their read-side twin's shape.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.cwd(), 'noop.js'));
const YAML = require('yaml');

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const text = readFileSync(a.input, 'utf8');
const rows = JSON.parse(readFileSync(a.inventory, 'utf8'));
const HAND = [
  '#/components/schemas/AuditEventDetail',
  '#/components/schemas/AutonomySettingsWrite/properties/overrides/items',
  '#/components/schemas/AutonomySettingsWrite/properties/quiet_hours',
  '#/components/schemas/AutonomySettingsWrite/properties/frequency',
  '#/components/schemas/ApprovalRequest/properties/quality_verdicts/items',
];
const isHand = (p) => HAND.some((h) => p === h || p.startsWith(h + '/'));

const doc = YAML.parseDocument(text);
const nodeAt = (ptr) => doc.getIn(ptr.replace(/^#\//, '').split('/').map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~')), true);

const edits = [];
let applied = 0;
const skipped = [];
for (const r of rows) {
  if (r.group === 'composition' || r.group === 'folded') { skipped.push(`${r.pointer} (${r.group})`); continue; }
  if (isHand(r.pointer)) { skipped.push(`${r.pointer} (hand-edited)`); continue; }
  const n = nodeAt(r.pointer);
  if (!YAML.isMap(n)) throw new Error(`not a map: ${r.pointer}`);
  if (n.has('x-bp-object-class')) throw new Error(`already classified: ${r.pointer}`);
  const fields = [];
  if (r.classification === 'closed' && !n.has('additionalProperties')) fields.push(['additionalProperties', 'false']);
  if (r.classification === 'closed' && n.has('additionalProperties') && n.get('additionalProperties') !== false) throw new Error(`closed but open value: ${r.pointer}`);
  fields.push(['x-bp-object-class', r.classification]);
  if (n.flow) {
    let end = n.range[1];
    while (text[end - 1] !== '}') end--;
    let at = end - 1;
    while (text[at - 1] === ' ') at--;
    edits.push([at, fields.map(([k, v]) => `, ${k}: ${v}`).join('')]);
  } else {
    const typePair = n.items.find((p) => p.key?.value === 'type');
    const anchorPair = typePair ?? n.items[0];
    const keyStart = anchorPair.key.range[0];
    const lineStart = text.lastIndexOf('\n', keyStart) + 1;
    const indent = ' '.repeat(keyStart - lineStart);
    const add = fields.map(([k, v]) => `${indent}${k}: ${v}\n`).join('');
    if (typePair) {
      const eol = text.indexOf('\n', typePair.value.range[1]);
      edits.push([eol + 1, add]);
    } else {
      edits.push([lineStart, add]);
    }
  }
  applied++;
}
edits.sort((x, y) => y[0] - x[0]);
let out = text;
for (const [at, s] of edits) out = out.slice(0, at) + s + out.slice(at);
writeFileSync(a.out, out);
console.log(JSON.stringify({ rows: rows.length, applied, skipped }, null, 2));
