// Self-check of QA's own corpus builder against the independent oracle. Passes without the pipeline.
import { describe, expect, it } from 'vitest';
import { CONTRACT } from './support/repo';
import { loadDoc } from './support/contract';
import { roots, synth } from './support/synth';
import { oracleFor } from './support/oracle.cjs';

describe('QA corpus builder (self-test; no pipeline needed)', () => {
  const o = oracleFor(CONTRACT);
  const R = roots(o.doc);

  it('builds roots for every component schema and operation part', () => {
    expect(R.filter((r) => r.part === 'schema')).toHaveLength(
      Object.keys(o.doc.components.schemas).length,
    );
    expect(R.length).toBeGreaterThan(400);
  });

  it('every root gets a valid SYNTHETIC instance that the Ajv oracle accepts', () => {
    const bad: string[] = [];
    for (const r of R) {
      const inst = synth(o.doc, r.baseSchema, r.ptr);
      const v = r.synthSchema ? o.compileLocal(r.synthSchema) : o.validatorAt(r.ptr);
      if (!v(inst)) bad.push(`${r.id}: ${JSON.stringify(v.errors?.[0])}`);
    }
    expect(bad).toEqual([]);
  });

  it('is deterministic', () => {
    const a = JSON.stringify(R.map((r) => synth(o.doc, r.baseSchema, r.ptr)));
    const b = JSON.stringify(roots(loadDoc()).map((r) => synth(o.doc, r.baseSchema, r.ptr)));
    expect(a).toBe(b);
  });
});
