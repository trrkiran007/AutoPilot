// AC-68: copied schemas cannot drift apart. A mandatory step of `contracts:lint`.
// Owner (DECISIONS.md B0R2-CD2): "Their duplication is accepted, but schema drift is not."
// Comparison: parsed JSON values, deep equality including annotations (`description`, `example`). Keyword order
// inside a schema object is ignored; the order of `properties` entries is not. A failure names both pointers and
// the first differing keyword.
import { canonicalJson, getPtr, isObj, type Finding } from './common.ts';

export const COPY_DRIFT_CHECK = 'copy-drift';

const ORDERED_MAPS = new Set(['properties']);
const SCHEMA_MAPS = new Set(['properties', 'patternProperties', 'dependentSchemas', '$defs']);
const SCHEMA_ONE = new Set([
  'items',
  'additionalProperties',
  'unevaluatedProperties',
  'unevaluatedItems',
  'not',
  'contains',
  'propertyNames',
  'if',
  'then',
  'else',
  'contentSchema',
]);
const SCHEMA_LISTS = new Set(['allOf', 'anyOf', 'oneOf', 'prefixItems']);

/** The first difference between two schemas, as a relative path ending in the differing keyword; or null. */
export function firstSchemaDiff(a: unknown, b: unknown, path = ''): string | null {
  if (!isObj(a) || !isObj(b))
    return canonicalJson(a) === canonicalJson(b) ? null : path || '(value)';
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  for (const k of keys) {
    const p = `${path}/${k}`;
    if (!Object.hasOwn(a, k) || !Object.hasOwn(b, k)) return p;
    const va = a[k];
    const vb = b[k];
    if (SCHEMA_MAPS.has(k) && isObj(va) && isObj(vb)) {
      const ka = Object.keys(va);
      const kb = Object.keys(vb);
      const sameSet = ka.length === kb.length && ka.every((x) => kb.includes(x));
      if (!sameSet) return `${p} (names differ: ${JSON.stringify(ka)} vs ${JSON.stringify(kb)})`;
      if (ORDERED_MAPS.has(k) && ka.join('\0') !== kb.join('\0'))
        return `${p} (order differs: ${JSON.stringify(ka)} vs ${JSON.stringify(kb)})`;
      for (const n of ka) {
        const d = firstSchemaDiff(va[n], vb[n], `${p}/${n}`);
        if (d) return d;
      }
    } else if (SCHEMA_ONE.has(k) && isObj(va) && isObj(vb)) {
      const d = firstSchemaDiff(va, vb, p);
      if (d) return d;
    } else if (SCHEMA_LISTS.has(k) && Array.isArray(va) && Array.isArray(vb)) {
      if (va.length !== vb.length) return `${p} (length ${va.length} vs ${vb.length})`;
      for (let i = 0; i < va.length; i++) {
        const d = firstSchemaDiff(va[i], vb[i], `${p}/${i}`);
        if (d) return d;
      }
    } else if (canonicalJson(va) !== canonicalJson(vb)) return p;
  }
  return null;
}

const AE = '#/components/schemas/AuditEvent';
const AED = '#/components/schemas/AuditEventDetail';
const AS = '#/components/schemas/AutonomySettings';
const ASW = '#/components/schemas/AutonomySettingsWrite';
const AUTONOMY_COPIES = [
  '/properties/overrides/items',
  '/properties/quiet_hours',
  '/properties/frequency',
];

export function copyDriftValidator(doc: unknown): Finding[] {
  const out: Finding[] = [];
  const fail = (left: string, right: string, message: string): void => {
    out.push({ check: COPY_DRIFT_CHECK, where: `${left} vs ${right}`, message });
  };

  // (a) AuditEventDetail keeps AuditEvent's properties, in order, as deep-equal copies.
  const ae = getPtr(doc, AE);
  const aed = getPtr(doc, AED);
  if (!isObj(ae) || !isObj(ae.properties) || !isObj(aed) || !isObj(aed.properties)) {
    fail(AE, AED, 'both schemas must exist and declare properties');
  } else {
    const aeNames = Object.keys(ae.properties);
    const aedNames = Object.keys(aed.properties);
    // AuditEvent has 11 properties today. If it gains or loses one, this fails until AuditEventDetail matches.
    const head = aedNames.slice(0, aeNames.length);
    if (head.join('\0') !== aeNames.join('\0')) {
      const i = aeNames.findIndex((n, j) => head[j] !== n);
      fail(
        `${AE}/properties`,
        `${AED}/properties`,
        `property ${i} differs: AuditEvent has ${JSON.stringify(aeNames[i])}, AuditEventDetail has ${JSON.stringify(head[i])} (the first ${aeNames.length} AuditEventDetail properties must be AuditEvent's, in order)`,
      );
    } else {
      for (const n of aeNames) {
        const d = firstSchemaDiff(ae.properties[n], aed.properties[n]);
        if (d)
          fail(`${AE}/properties/${n}`, `${AED}/properties/${n}`, `first differing keyword: ${d}`);
      }
    }
    const req = (s: Record<string, unknown>): string[] =>
      Array.isArray(s.required) ? s.required.filter((x): x is string => typeof x === 'string') : [];
    const aeReq = [...req(ae)].sort();
    const aedReq = req(aed)
      .filter((x) => aeNames.includes(x))
      .sort();
    if (aeReq.join('\0') !== aedReq.join('\0'))
      fail(
        `${AE}/required`,
        `${AED}/required`,
        `the AuditEvent property names required by AuditEventDetail (${JSON.stringify(aedReq)}) differ from AuditEvent.required (${JSON.stringify(aeReq)})`,
      );
  }

  // (b) AutonomySettingsWrite's three copies equal the read-side definitions.
  for (const sub of AUTONOMY_COPIES) {
    const left = `${AS}${sub}`;
    const right = `${ASW}${sub}`;
    const l = getPtr(doc, left);
    const r = getPtr(doc, right);
    if (l === undefined || r === undefined) {
      fail(left, right, `${l === undefined ? left : right} does not exist`);
      continue;
    }
    const d = firstSchemaDiff(l, r);
    if (d) fail(left, right, `first differing keyword: ${d}`);
  }
  return out;
}
