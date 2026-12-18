// C-I3s QA: a way to prove that C-I3s changed ONLY what owner ruling I3-D18 (+ I3-W0-3/4/5) and bp-architect's seven
// idempotency rulings (PR #43, shipped by BE-007) name, and nothing else. The baseline is `main` 209df60. There is no stored
// fixture: the test recomputes it from `git show 209df60:<contract>` on every run, so nothing can be edited to hide a change.
// This replaces `i3-baseline.ts` (C-I3p's b09fa6c baseline, retired with C-I3p's scope check; see ci3s.test.ts).
// SCOPE: this is C-I3s's check against a FROZEN baseline, not a permanent guard. The next contract PR's QA part must retire
// it or move BASELINE_SHA forward (a stated bp-qa change per SPRINT-PLAYBOOK 2.1 step 4).
import YAML from 'yaml';
import type { J } from './contract';

export const BASELINE_SHA = '209df60';
export const CONTRACT_REL = 'docs/03-build-pack/contracts/openapi.yaml';
export const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
export const REPLAYED = 'idempotent-replayed';

export const parseSpec = (text: string): J => YAML.parse(text);

/** Drops documentation only: any `description` whose value is a STRING (a schema property that is itself named
 * `description` has an object value and is kept). Everything else, including `summary`, stays: a summary is not in scope. */
export const stripDescriptions = (v: J): J =>
  Array.isArray(v)
    ? v.map(stripDescriptions)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries<J>(v)
            .filter(([k, x]) => !(k === 'description' && typeof x === 'string'))
            .map(([k, x]) => [k, stripDescriptions(x)]),
        )
      : v;

export const is2xx = (code: string): boolean => /^2/.test(code);

/** The operation with the changes C-I3s is ALLOWED to make taken out: the `Idempotent-Replayed` header on its 2xx responses
 * (whatever the header is called in letter case, whether inline or a `$ref`), and every `description`.
 * `extraResponseCodes` are response codes the op may gain (createExternalApprovalLink: 403). A normalised baseline op and a
 * normalised current op must be identical. */
export function normaliseOp(op: J, extraResponseCodes: string[] = []): J {
  const o = stripDescriptions(op);
  const responses: J = {};
  for (const [code, r] of Object.entries<J>(o.responses ?? {})) {
    if (extraResponseCodes.includes(code)) continue;
    if (is2xx(code) && r && typeof r === 'object' && r.headers) {
      const copy: J = { ...r };
      copy.headers = Object.fromEntries(
        Object.entries<J>(r.headers).filter(([h]) => h.toLowerCase() !== REPLAYED),
      );
      if (Object.keys(copy.headers).length === 0) delete copy.headers;
      responses[code] = copy;
    } else responses[code] = r;
  }
  return { ...o, responses };
}

/** Every location of the contract, normalised, keyed. Used for base-versus-now comparison. */
export function locations(doc: J): Record<string, J> {
  const out: Record<string, J> = {};
  for (const [k, v] of Object.entries<J>(doc)) {
    if (k === 'paths' || k === 'components') continue;
    // `info` may change its description and version only (a convention bullet; a version bump).
    if (k === 'info') {
      const info: J = { ...v };
      delete info.version;
      out[`top/${k}`] = stripDescriptions(info);
    } else out[`top/${k}`] = v;
  }
  for (const [p, item] of Object.entries<J>(doc.paths ?? {})) {
    const nonOps = Object.fromEntries(
      Object.entries<J>(item).filter(([k]) => !METHODS.includes(k)),
    );
    out[`paths/${p}#item`] = stripDescriptions(nonOps);
    for (const m of METHODS)
      if (item[m]) {
        const extra =
          item[m].operationId === 'createExternalApprovalLink' ? ['403'] : ([] as string[]);
        out[`paths/${p}/${m}`] = normaliseOp(item[m], extra);
      }
  }
  for (const [sec, map] of Object.entries<J>(doc.components ?? {}))
    for (const [n, v] of Object.entries<J>(map ?? {}))
      out[`components/${sec}/${n}`] = stripDescriptions(v);
  return out;
}
