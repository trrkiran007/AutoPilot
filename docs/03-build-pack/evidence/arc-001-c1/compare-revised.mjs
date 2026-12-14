// ARC-001-C1 evidence tooling (never run in CI). Compares the hand-edited C-1 contract with the D-4-only contract
// that `inventory.mjs --revised` writes from the approved inventory, for the D-4 portion only.
//   node compare-revised.mjs --c1 <C-1 openapi.yaml> --revised <openapi.d4-revised.yaml>
// The non-D-4 C-1 items are removed from the C-1 side first (spec §2.10 items 1, 2 and 4): the /health path and
// its Health tag, components.schemas.ValidationFailedDetails, and `maxLength` on every string schema that has a
// `pattern` (none had one before C-1). Then the two parsed documents are compared as data (key order ignored).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.cwd(), 'noop.js'));
const YAML = require('yaml');
const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const c1 = YAML.parse(readFileSync(a.c1, 'utf8'));
const rev = YAML.parse(readFileSync(a.revised, 'utf8'));

delete c1.paths['/health'];
c1.tags = c1.tags.filter((t) => t.name !== 'Health');
delete c1.components.schemas.ValidationFailedDetails;
let stripped = 0;
(function strip(o) {
  if (Array.isArray(o)) return o.forEach(strip);
  if (o && typeof o === 'object') {
    if (typeof o.pattern === 'string' && 'maxLength' in o) { delete o.maxLength; stripped++; }
    Object.values(o).forEach(strip);
  }
})(c1);

const esc = (s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1');
const diffs = [];
(function cmp(x, y, p) {
  if (JSON.stringify(x) === JSON.stringify(y)) return;
  const ox = x && typeof x === 'object', oy = y && typeof y === 'object';
  if (ox && oy && Array.isArray(x) === Array.isArray(y)) {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (!(k in x)) diffs.push({ pointer: `${p}/${esc(k)}`, c1: '(absent)', revised: y[k] });
      else if (!(k in y)) diffs.push({ pointer: `${p}/${esc(k)}`, c1: x[k], revised: '(absent)' });
      else cmp(x[k], y[k], `${p}/${esc(k)}`);
    }
    return;
  }
  diffs.push({ pointer: p, c1: x, revised: y });
})(c1, rev, '#');
console.log(JSON.stringify({ maxLength_removed_for_comparison: stripped, differences: diffs.length, diffs }, null, 2));
