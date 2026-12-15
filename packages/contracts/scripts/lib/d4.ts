// The D-4 structural validators (spec §2.3.2, AC-54, AC-65). Each is a mandatory step of `contracts:lint`; a
// finding from any of them fails the command. They walk the whole document with the AC-54 walker, independently
// of Redocly's configurable rules (which C1 evidence §5 showed miss all four AC-65 conditions).
import { getPtr, isObj, type Finding, type Obj } from './common.ts';
import {
  compositionKeys,
  isCompositionNode,
  isObjectNode,
  typesOf,
  walkDocument,
} from './walker.ts';

export const D4_CHECKS = {
  coverage: 'd4-walker-coverage',
  keywords: 'd4-object-keywords',
  a: 'd4-a-properties-without-type',
  b: 'd4-b-wrapper-additional-properties',
  c: 'd4-c-wrapper-class-and-agreement',
  d: 'd4-d-allof-closed-branch',
} as const;

const CLASSES = new Set(['closed', 'extensible', 'provider']);
const CLASS = 'x-bp-object-class';
const AP = 'additionalProperties';

/** Is this schema (inline, or the local `$ref` target of a reference) a closed object? */
function isClosedBranch(doc: unknown, branch: unknown): boolean {
  let s = branch;
  const seen = new Set<string>();
  while (isObj(s) && typeof s.$ref === 'string' && !isObjectNode(s) && !seen.has(s.$ref)) {
    seen.add(s.$ref);
    s = getPtr(doc, s.$ref);
  }
  if (!isObj(s)) return false;
  return s[CLASS] === 'closed' || s[AP] === false;
}

export function d4Validators(doc: unknown): Finding[] {
  const out: Finding[] = [];
  const nodes: Array<[Obj, string]> = [];
  const untraversed = walkDocument(doc, (s, ptr) => nodes.push([s, ptr]));
  for (const u of untraversed)
    out.push({
      check: D4_CHECKS.coverage,
      where: u.replace(/ \(.*$/, ''),
      message: `untraversed location: ${u.replace(/^\S+ \(/, '').replace(/\)$/, '')}`,
    });

  for (const [s, ptr] of nodes) {
    const hasAp = Object.hasOwn(s, AP);
    const hasClass = Object.hasOwn(s, CLASS);
    const types = typesOf(s);
    if (isCompositionNode(s)) {
      // (b) and (c, wrapper half): a composition wrapper takes neither keyword.
      if (hasAp)
        out.push({
          check: D4_CHECKS.b,
          where: ptr,
          message: `composition wrapper (${compositionKeys(s).join('+')}) declares additionalProperties; wrappers take neither D-4 keyword, their branches are classified instead`,
        });
      if (hasClass)
        out.push({
          check: D4_CHECKS.c,
          where: ptr,
          message: `composition wrapper (${compositionKeys(s).join('+')}) declares x-bp-object-class; wrappers take neither D-4 keyword`,
        });
    } else if (isObjectNode(s)) {
      const untyped = isObj(s.properties) && !types.includes('object');
      const missing = [hasAp ? '' : AP, hasClass ? '' : CLASS].filter(Boolean);
      if (missing.length) {
        // (a) is its own validator for the node shape the Redocly rules cannot see: `properties` with no type.
        out.push({
          check: untyped ? D4_CHECKS.a : D4_CHECKS.keywords,
          where: ptr,
          message: untyped
            ? `object node with properties but no \`type: object\` must declare ${missing.join(' and ')}`
            : `object node must declare ${missing.join(' and ')}`,
        });
      }
      // (c, agreement half)
      if (hasClass) {
        const cls = s[CLASS];
        const ap = s[AP];
        if (typeof cls !== 'string' || !CLASSES.has(cls))
          out.push({
            check: D4_CHECKS.c,
            where: ptr,
            message: `x-bp-object-class is ${JSON.stringify(cls)}; it must be closed, extensible or provider`,
          });
        else if (cls === 'closed' && hasAp && ap !== false)
          out.push({
            check: D4_CHECKS.c,
            where: ptr,
            message: `x-bp-object-class closed requires additionalProperties: false, found ${JSON.stringify(ap)}`,
          });
        else if (cls !== 'closed' && hasAp && ap !== true && !isObj(ap))
          out.push({
            check: D4_CHECKS.c,
            where: ptr,
            message: `x-bp-object-class ${cls} requires additionalProperties true or a schema, found ${JSON.stringify(ap)}`,
          });
      }
    } else if (hasClass) {
      out.push({
        check: D4_CHECKS.c,
        where: ptr,
        message:
          'x-bp-object-class on a node that is neither an object node nor a composition wrapper',
      });
    }
    // (d) an allOf must not combine a closed object branch (direct or through $ref) with another branch.
    if (Array.isArray(s.allOf) && s.allOf.length > 1) {
      const closed = s.allOf.flatMap((b, i) => (isClosedBranch(doc, b) ? [i] : []));
      if (closed.length)
        out.push({
          check: D4_CHECKS.d,
          where: ptr,
          message: `allOf combines closed branch ${closed.map((i) => `allOf/${i}`).join(', ')} with another branch; each closed branch would reject the other's fields (write it as one flat object)`,
        });
    }
  }
  return out;
}
