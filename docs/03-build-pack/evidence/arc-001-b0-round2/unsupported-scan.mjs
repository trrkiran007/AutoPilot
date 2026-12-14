#!/usr/bin/env node
// ARC-001 B0 round 2: list every construct orval 8.53.0 validates more loosely than the contract says.
// orval's default (`override.zod.unsupported: 'warn'`) generates such constructs "without a message"; 'error' stops
// at the first one. This loop runs orval with 'error' on a scratch copy, records the reported construct, neutralises
// exactly that construct in the copy (delete the keyword; `oneOf` -> `anyOf`), and repeats until generation succeeds.
// The contract itself is never changed.
//   node unsupported-scan.mjs --contract <openapi.yaml> --work <scratch dir> --orval <path to orval bin> --config <orval.config.mjs>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(join(process.cwd(), 'noop.js'));
const YAML = require('yaml');
const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
mkdirSync(a.work, { recursive: true });
const doc = YAML.parse(readFileSync(a.contract, 'utf8'));
const cfg = join(a.work, 'scan.config.mjs');
writeFileSync(cfg, `import base from ${JSON.stringify(a.config)};\nbase.b0.output.override.zod.unsupported = 'error';\nexport default base;\n`);
const unesc = (s) => decodeURIComponent(s).replace(/~1/g, '/').replace(/~0/g, '~');
const found = [];
for (let n = 0; n < 200; n++) {
  const inp = join(a.work, 'scan.yaml');
  writeFileSync(inp, YAML.stringify(doc, { aliasDuplicateObjects: false }));
  const r = spawnSync(a.orval, ['--config', cfg], { env: { ...process.env, B0_INPUT: inp, B0_OUT: join(a.work, 'out') }, encoding: 'utf8' });
  const text = `${r.stdout}\n${r.stderr}`;
  const m = text.match(/\[orval\/zod\] (.+?) At (#\S*?)\.(?: Set|\s*$)/m);
  if (r.status === 0 && !m) { console.log(JSON.stringify({ iterations: n, final_exit: 0, found }, null, 2)); process.exit(0); }
  if (!m) { console.error(text); process.exit(2); }
  const [, message, ptr] = m;
  const node = ptr.replace(/^#\/?/, '').split('/').filter(Boolean).reduce((o, s) => o?.[unesc(s)], doc);
  if (!node) { console.error(`cannot resolve ${ptr}`); process.exit(2); }
  let action;
  const kw = message.match(/^`([a-zA-Z]+)` is not validated\./);
  const fmt = message.match(/^`format: ([^`]+)` is not validated\./);
  if (/^`oneOf` is validated like `anyOf`/.test(message)) { node.anyOf = node.oneOf; delete node.oneOf; action = 'oneOf -> anyOf'; }
  else if (fmt) { delete node.format; action = 'delete format'; }
  else if (kw && kw[1] in node) { action = `delete ${kw[1]}=${JSON.stringify(node[kw[1]])}`; delete node[kw[1]]; }
  else { console.error(`unhandled: ${message} at ${ptr}`); process.exit(2); }
  found.push({ ptr, message, action });
}
console.error('too many iterations'); process.exit(2);
