// C-I3p QA: a fingerprint of the contract as it stood on `main` (b09fa6c), taken per location, so a test can prove that
// C-I3p changed ONLY the locations the owner's rulings I3-D12a and I3-D18 name. There is no stored fixture: the test
// recomputes the baseline from `git show b09fa6c:<contract>` on every run, so nothing can be edited to hide a change.
// SCOPE: this is C-I3p's check against a frozen baseline, not a permanent guard. The next contract PR's QA part (C-I3a)
// must retire it or move BASELINE_SHA forward.
import { createHash } from 'node:crypto';
import YAML from 'yaml';
import type { J } from './contract';

export const BASELINE_SHA = 'b09fa6c';
export const CONTRACT_REL = 'docs/03-build-pack/contracts/openapi.yaml';
const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

const canon = (v: J): J =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, canon(v[k])]),
        )
      : v;
export const fp = (v: J): string =>
  createHash('sha256')
    .update(JSON.stringify(canon(v) ?? null))
    .digest('hex');

const omit = (o: J, keys: string[]): J =>
  Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !keys.includes(k)));

/** Fingerprints keyed by location. `info` is deliberately not fingerprinted (a version bump is allowed). */
export function fingerprints(doc: J): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries<J>(doc)) {
    if (k === 'info' || k === 'paths' || k === 'components') continue;
    out[`top/${k}`] = fp(v);
  }
  for (const [p, item] of Object.entries<J>(doc.paths ?? {})) {
    out[`paths/${p}#item`] = fp(omit(item, METHODS));
    for (const m of METHODS) if (item[m]) out[`paths/${p}/${m}`] = fp(item[m]);
  }
  for (const [sec, map] of Object.entries<J>(doc.components ?? {}))
    for (const [n, v] of Object.entries<J>(map ?? {})) out[`components/${sec}/${n}`] = fp(v);
  // approveRequest is allowed to change in two places only: its description and a new "403" response.
  const op = doc.paths['/approvals/{approvalId}:approve'].post;
  out['approveRequest/without-description-and-responses'] = fp(
    omit(op, ['description', 'responses']),
  );
  out['approveRequest/responses-without-403'] = fp(omit(op.responses, ['403']));
  return out;
}

export const parseSpec = (text: string): J => YAML.parse(text);
