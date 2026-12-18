// QA's walker, checked against the machine inventory the architect committed for the C-1/C-2 contract
// (spec AC-53: "QA's walker must find the same pointers, kinds and classes as inventory.mjs").
// This test reads the committed inventory JSON as DATA; it does not run or import inventory.mjs.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTRACT, EVIDENCE } from './support/repo';
import { loadDoc, objectClassOf, objectNodes, operations, walkSchemas } from './support/contract';

// C-I3p (QA change, SPRINT-PLAYBOOK 2.1 step 4): evidence is new-files-only (CLAUDE.md), so the ARC-001 record
// `arc-001-c1/d4-inventory.json` stays as history and the walker compares against the inventory the latest contract PR adds,
// named here. C-I3s (QA change): moved from `i3-c-i3p` to `i3-c-i3s`, which bp-architect generates (recipe in the C-I3s QA PR).
// The counts below do NOT change: C-I3s adds no object or composition node (a 403 response body is a `$ref` to Error, the
// `Idempotent-Replayed` header schema is a scalar, and the PR adds no schema). Expected delta: 0.
// It is read lazily so a missing file fails the tests that need it, with its path.
const INV_DIR = 'i3-c-i3s';
type InvRow = { pointer: string; kind: string; classification?: string; group: string };
const readInv = (): InvRow[] =>
  JSON.parse(readFileSync(join(EVIDENCE, INV_DIR, 'd4-inventory.json'), 'utf8'));
const readSummary = () =>
  JSON.parse(readFileSync(join(EVIDENCE, INV_DIR, 'd4-summary.json'), 'utf8'));

describe('QA walker vs the committed D-4 inventory (AC-53 precondition)', () => {
  const doc = loadDoc();
  const objs = objectNodes(doc);
  const all = walkSchemas(doc);

  it("AC-53: the C-I3s inventory is the inventory of THIS contract (its input sha256 equals the contract file's)", () => {
    expect(readSummary().input_sha256).toBe(
      createHash('sha256').update(readFileSync(CONTRACT)).digest('hex'),
    );
    expect(readSummary().errors).toEqual([]);
  });

  // 179 (ARC-001) - 4 + 2 added by C-I3p (BrandProfileContent, BrandProfileFieldProvenance) = 177. See differential.test.ts.
  it('AC-53: finds 177 object nodes and 1 composition node (spec §2.10 item 3)', () => {
    expect(objs.length).toBe(179 - 4 + 2);
    expect(all.length - objs.length).toBe(1);
    expect(readSummary().totals).toMatchObject({ object_nodes: 177, composition_nodes: 1 });
  });

  it('AC-53: same pointers and kinds as the inventory', () => {
    const invObj = readInv().filter((r) => r.kind === 'object' || r.kind === 'map');
    expect(objs.map((o) => o.ptr).sort()).toEqual(invObj.map((r) => r.pointer).sort());
    const kind = new Map(invObj.map((r) => [r.pointer, r.kind]));
    for (const o of objs) expect(kind.get(o.ptr), o.ptr).toBe(o.kind);
  });

  it('AC-53: same classes as the inventory: 157 closed (155+2), 17 extensible (21-4), 3 provider; 5 typed maps (7-2)', () => {
    const cls = new Map(readInv().map((r) => [r.pointer, r.classification]));
    const counts: Record<string, number> = {};
    for (const o of objs) {
      expect(objectClassOf(o.node), `${o.ptr} class`).toBe(cls.get(o.ptr));
      counts[objectClassOf(o.node) ?? 'none'] = (counts[objectClassOf(o.node) ?? 'none'] ?? 0) + 1;
    }
    expect(counts).toEqual({ closed: 155 + 2, extensible: 21 - 4, provider: 3 });
    expect(objs.filter((o) => o.kind === 'map').length).toBe(7 - 2);
  });

  it('AC-53: the one composition wrapper is the oneOf of D1 and carries neither keyword', () => {
    const w = all.filter((n) => !n.isObject);
    expect(w).toHaveLength(1);
    expect(w[0]!.kind).toBe('oneOf');
    expect(w[0]!.node.additionalProperties).toBeUndefined();
    expect(w[0]!.node['x-bp-object-class']).toBeUndefined();
    expect(w[0]!.ptr).toMatch(/PostMetricsRow\/properties\/metrics/);
  });

  it('AC-53: the C-1 contract contains no allOf and 119 operations (118 + getHealth)', () => {
    const hasKey = (n: unknown, k: string): boolean =>
      Array.isArray(n)
        ? n.some((x) => hasKey(x, k))
        : n && typeof n === 'object'
          ? Object.entries(n).some(([kk, v]) => kk === k || hasKey(v, k))
          : false;
    expect(hasKey(doc, 'allOf')).toBe(false);
    expect(operations(doc)).toHaveLength(119);
  });

  it('closed objects are exactly the ones whose additionalProperties is false (class and value agree today)', () => {
    for (const o of objs) {
      const ap = o.node.additionalProperties;
      const c = objectClassOf(o.node);
      if (c === 'closed') expect(ap, o.ptr).toBe(false);
      else expect(ap === true || (ap && typeof ap === 'object'), o.ptr).toBe(true);
    }
  });
});
