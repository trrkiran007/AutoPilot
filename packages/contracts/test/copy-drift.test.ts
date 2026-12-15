// AC-68 negative and positive tests for the copy-drift validator. Each negative changes ONE side only and must
// fail naming both pointers; each of the last five changes made on BOTH sides must pass the validator.
import { describe, expect, it } from 'vitest';
import { copyDriftValidator, firstSchemaDiff } from '../scripts/lib/copy-drift.ts';
import type { Obj } from '../scripts/lib/common.ts';
import { checks, node, scratch } from './helpers.ts';

const S = '#/components/schemas';
const AE = `${S}/AuditEvent`;
const AED = `${S}/AuditEventDetail`;
const AS = `${S}/AutonomySettings`;
const ASW = `${S}/AutonomySettingsWrite`;

type Mut = (doc: Obj, side: string) => void;

const MUTATIONS: Record<string, { sides: [string, string]; mut: Mut; expect: string }> = {
  'summary maxLength 500': {
    sides: [AE, AED],
    mut: (d, side) => {
      node(d, `${side}/properties/summary`).maxLength = 500;
    },
    expect: 'properties/summary',
  },
  'a twelfth property source': {
    sides: [AE, AED],
    mut: (d, side) => {
      // Inserted as AuditEvent's twelfth property (AuditEventDetail: after the eleven shared ones).
      const s = node(d, side);
      const props = s.properties as Obj;
      const names = Object.keys(props);
      const at = side === AE ? names.length : 11;
      s.properties = Object.fromEntries([
        ...names.slice(0, at).map((n) => [n, props[n]]),
        ['source', { type: 'string' }],
        ...names.slice(at).map((n) => [n, props[n]]),
      ]);
    },
    expect: '/properties',
  },
  'swap entity_type and entity_id': {
    sides: [AE, AED],
    mut: (d, side) => {
      const s = node(d, side);
      const props = s.properties as Obj;
      const names = Object.keys(props);
      const i = names.indexOf('entity_type');
      const j = names.indexOf('entity_id');
      [names[i], names[j]] = [names[j] ?? '', names[i] ?? ''];
      s.properties = Object.fromEntries(names.map((n) => [n, props[n]]));
    },
    expect: '/properties',
  },
  'summary required': {
    sides: [AE, AED],
    mut: (d, side) => {
      (node(d, side).required as string[]).push('summary');
    },
    expect: '/required',
  },
  'quiet_hours start pattern': {
    sides: [AS, ASW],
    mut: (d, side) => {
      node(d, `${side}/properties/quiet_hours/properties/start`).pattern =
        '^([01][0-9]|2[0-4]):[0-5][0-9]$';
    },
    expect: 'quiet_hours',
  },
  'overrides action enum gains regenerate_text': {
    sides: [AS, ASW],
    mut: (d, side) => {
      (node(d, `${side}/properties/overrides/items/properties/action`).enum as string[]).push(
        'regenerate_text',
      );
    },
    expect: 'overrides/items',
  },
  'frequency max_posts_per_channel_per_day maximum 12': {
    sides: [AS, ASW],
    mut: (d, side) => {
      node(d, `${side}/properties/frequency/properties/max_posts_per_channel_per_day`).maximum = 12;
    },
    expect: 'frequency',
  },
};

const fresh = (): Obj => structuredClone(scratch().doc);

describe('AC-68 copy drift', () => {
  it('the committed contract has no drift', () => {
    expect(copyDriftValidator(fresh())).toEqual([]);
  });

  // The nine one-side-only negatives listed in AC-68.
  const negatives: Array<[string, 0 | 1]> = [
    ['summary maxLength 500', 0],
    ['summary maxLength 500', 1],
    ['a twelfth property source', 0],
    ['swap entity_type and entity_id', 1],
    ['summary required', 0],
    ['quiet_hours start pattern', 0],
    ['quiet_hours start pattern', 1],
    ['overrides action enum gains regenerate_text', 0],
    ['frequency max_posts_per_channel_per_day maximum 12', 1],
  ];
  for (const [name, sideIdx] of negatives) {
    const m = MUTATIONS[name];
    if (!m) throw new Error(name);
    const side = m.sides[sideIdx];
    it(`(neg) ${name}, on ${side.split('/').pop()} only, fails naming both pointers`, () => {
      const doc = fresh();
      m.mut(doc, side);
      const f = copyDriftValidator(doc);
      expect(f.length).toBeGreaterThan(0);
      expect(f[0]?.check).toBe('copy-drift');
      expect(f.some((x) => x.where.includes(m.sides[0]) && x.where.includes(m.sides[1]))).toBe(
        true,
      );
      expect(f.some((x) => `${x.where} ${x.message}`.includes(m.expect))).toBe(true);
    });
  }

  // The positives: each of the last five changes on both sides passes.
  for (const name of [
    'summary required',
    'quiet_hours start pattern',
    'overrides action enum gains regenerate_text',
    'frequency max_posts_per_channel_per_day maximum 12',
    'swap entity_type and entity_id',
  ]) {
    it(`(pos) ${name}, on both sides, passes`, () => {
      const m = MUTATIONS[name];
      if (!m) throw new Error(name);
      const doc = fresh();
      m.mut(doc, m.sides[0]);
      m.mut(doc, m.sides[1]);
      expect(copyDriftValidator(doc)).toEqual([]);
    });
  }

  it('is a mandatory step of contracts:lint (one-side change fails the command)', () => {
    const s = scratch();
    node(s.doc, `${AE}/properties/summary`).maxLength = 500;
    s.save();
    const r = s.lint();
    expect(r.ok).toBe(false);
    expect(checks(r)).toContain(`copy-drift ${AE}/properties/summary vs ${AED}/properties/summary`);
  });

  it('ignores keyword order but not property order, and names the first differing keyword', () => {
    const a = {
      type: 'object',
      properties: { x: { type: 'string', description: 'd' }, y: { type: 'integer' } },
    };
    const reordered = {
      properties: { x: { description: 'd', type: 'string' }, y: { type: 'integer' } },
      type: 'object',
    };
    expect(firstSchemaDiff(a, reordered)).toBeNull();
    expect(
      firstSchemaDiff(a, {
        type: 'object',
        properties: { y: { type: 'integer' }, x: { type: 'string', description: 'd' } },
      }),
    ).toMatch(/^\/properties \(order differs/);
    expect(
      firstSchemaDiff(a, {
        type: 'object',
        properties: { x: { type: 'string', description: 'e' }, y: { type: 'integer' } },
      }),
    ).toBe('/properties/x/description');
  });
});
