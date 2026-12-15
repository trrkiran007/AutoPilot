// QA's walker, checked against the machine inventory the architect committed for the C-1/C-2 contract
// (spec AC-53: "QA's walker must find the same pointers, kinds and classes as inventory.mjs").
// This test reads the committed inventory JSON as DATA; it does not run or import inventory.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EVIDENCE } from './support/repo';
import { loadDoc, objectClassOf, objectNodes, operations, walkSchemas } from './support/contract';

const inv: { pointer: string; kind: string; classification?: string; group: string }[] = JSON.parse(
  readFileSync(join(EVIDENCE, 'arc-001-c1/d4-inventory.json'), 'utf8'),
);
const summary = JSON.parse(readFileSync(join(EVIDENCE, 'arc-001-c1/d4-summary.json'), 'utf8'));

describe('QA walker vs the committed D-4 inventory (AC-53 precondition)', () => {
  const doc = loadDoc();
  const objs = objectNodes(doc);
  const all = walkSchemas(doc);

  it('AC-53: finds 179 object nodes and 1 composition node (spec §2.10 item 3)', () => {
    expect(objs.length).toBe(179);
    expect(all.length - objs.length).toBe(1);
    expect(summary.totals).toMatchObject({ object_nodes: 179, composition_nodes: 1 });
  });

  it('AC-53: same pointers and kinds as the inventory', () => {
    const invObj = inv.filter((r) => r.kind === 'object' || r.kind === 'map');
    expect(objs.map((o) => o.ptr).sort()).toEqual(invObj.map((r) => r.pointer).sort());
    const kind = new Map(invObj.map((r) => [r.pointer, r.kind]));
    for (const o of objs) expect(kind.get(o.ptr), o.ptr).toBe(o.kind);
  });

  it('AC-53: same classes as the inventory: 155 closed, 21 extensible, 3 provider; 7 typed maps', () => {
    const cls = new Map(inv.map((r) => [r.pointer, r.classification]));
    const counts: Record<string, number> = {};
    for (const o of objs) {
      expect(objectClassOf(o.node), `${o.ptr} class`).toBe(cls.get(o.ptr));
      counts[objectClassOf(o.node) ?? 'none'] = (counts[objectClassOf(o.node) ?? 'none'] ?? 0) + 1;
    }
    expect(counts).toEqual({ closed: 155, extensible: 21, provider: 3 });
    expect(objs.filter((o) => o.kind === 'map').length).toBe(7);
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
