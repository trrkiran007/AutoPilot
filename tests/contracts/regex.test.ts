// AC-55 pathological regex input is bounded. (a) ReDoS analyser, (b) generated zod timing, (mut) a catastrophic pattern.
// (c) the HTTP half is in apps/api/test/contract/boundary-regex.spec.ts.
import { describe, expect, it } from 'vitest';
import { check as recheck } from 'recheck';
import { CONTRACT } from './support/repo';
import { esc, getPtr, loadDoc, type J } from './support/contract';
import { loadGeneratedZod, pickZod } from './support/zodload';
import { findPlacements, setAt } from './support/differential';
import { roots } from './support/synth';
import { oracleFor } from './support/oracle.cjs';

interface PatternSite {
  pattern: string;
  maxLength?: number;
  ptr: string;
  sitePtr: string;
}
function patternSites(doc: J): PatternSite[] {
  const out: PatternSite[] = [];
  (function w(n: J, p: string) {
    if (Array.isArray(n)) return n.forEach((x, i) => w(x, `${p}/${i}`));
    if (n && typeof n === 'object') {
      if (typeof n.pattern === 'string' && n.type !== 'object')
        out.push({ pattern: n.pattern, maxLength: n.maxLength, ptr: p, sitePtr: p });
      for (const [k, v] of Object.entries(n)) w(v, `${p}/${esc(k)}`);
    }
  })(doc, '#');
  return out;
}

const doc = loadDoc();
const sites = patternSites(doc).filter((s) => !/\/(example|examples|enum)\b/.test(s.ptr));

// F3 (round 2): the complete inventory, pinned. The spec says "14 patterns" (§2.10 item 4, AC-55, T6, CP-R6): that is the
// count BEFORE C-1 (commit 1baccb5 has exactly sites 1-10, 11-12 and 15-16 below, none with a maxLength). C-1 (59fc319) added
// maxLength to those 14 AND introduced two new pattern sites by typing AutonomySettingsWrite.quiet_hours (sites 13-14).
const EXPECTED_SITES: [string, string, number][] = [
  ['#/paths/~1usage/get/parameters/1/schema', '^\\d{4}-\\d{2}$', 7],
  ['#/paths/~1jobs~1{jobId}/parameters/0/schema', '^job_[0-9A-Za-z]+$', 64],
  ['#/paths/~1jobs~1{jobId}/get/parameters/0/schema', '^wait=([0-9]|10)$', 7],
  ['#/components/parameters/RuleKey/schema', '^[a-z][a-z0-9_.-]{1,63}$', 64],
  ['#/components/schemas/Job/properties/id', '^job_[0-9A-Za-z]+$', 64],
  ['#/components/schemas/OtpVerifyRequest/properties/code', '^[0-9]{6}$', 6],
  [
    '#/components/schemas/Tenant/properties/gstin',
    '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$',
    15,
  ],
  ['#/components/schemas/Workspace/properties/slug', '^[a-z0-9-]{3,48}$', 48],
  ['#/components/schemas/WorkspaceCreate/properties/slug', '^[a-z0-9-]{3,48}$', 48],
  ['#/components/schemas/PolicyRuleWrite/properties/rule_key', '^[a-z][a-z0-9_.-]{1,63}$', 64],
  [
    '#/components/schemas/AutonomySettings/properties/quiet_hours/properties/start',
    '^([01][0-9]|2[0-3]):[0-5][0-9]$',
    5,
  ],
  [
    '#/components/schemas/AutonomySettings/properties/quiet_hours/properties/end',
    '^([01][0-9]|2[0-3]):[0-5][0-9]$',
    5,
  ],
  [
    '#/components/schemas/AutonomySettingsWrite/properties/quiet_hours/properties/start',
    '^([01][0-9]|2[0-3]):[0-5][0-9]$',
    5,
  ],
  [
    '#/components/schemas/AutonomySettingsWrite/properties/quiet_hours/properties/end',
    '^([01][0-9]|2[0-3]):[0-5][0-9]$',
    5,
  ],
  ['#/components/schemas/Asset/properties/sha256', '^[a-f0-9]{64}$', 64],
  ['#/components/schemas/AssetUploadCreate/properties/sha256', '^[a-f0-9]{64}$', 64],
];

describe('AC-55 inventory: all 16 pattern sites, by JSON pointer', () => {
  it('AC-55: the sites, their patterns and their maxLength are exactly the pinned list (a new or changed pattern must be reviewed)', () => {
    expect(sites.map((s) => [s.ptr, s.pattern, s.maxLength])).toEqual(EXPECTED_SITES);
  });
  it('AC-55: 14 of the 16 sites are the pre-C-1 sites the spec counts; the other two are AutonomySettingsWrite.quiet_hours.start and .end', () => {
    const added = EXPECTED_SITES.filter(([p]) => p.includes('AutonomySettingsWrite'));
    expect(added).toHaveLength(2);
    expect(EXPECTED_SITES.length - added.length).toBe(14);
  });
});

describe('AC-55 (a) static ReDoS analysis of the contract patterns', () => {
  it('AC-55: the contract has 16 pattern sites (14 pre-C-1 sites given a maxLength by C-1, spec §2.10 item 4, plus 2 new quiet_hours sites C-1 introduced with one) and every site has a maxLength', () => {
    expect(sites).toHaveLength(16);
    for (const s of sites) expect(s.maxLength, `${s.ptr} maxLength`).toBeGreaterThan(0);
  });

  it('AC-55 (a): recheck reports every distinct contract pattern safe', async () => {
    const distinct = [...new Set(sites.map((s) => s.pattern))];
    expect(distinct.length).toBeGreaterThan(5);
    const bad: string[] = [];
    for (const p of distinct) {
      const r = await recheck(p, '', { timeout: 20_000 });
      if (r.status === 'vulnerable') bad.push(`${p}: vulnerable (${r.complexity?.type})`);
      else if (r.status !== 'safe')
        bad.push(`${p}: ${r.status} (analyser could not prove it safe)`);
    }
    expect(bad).toEqual([]);
  }, 300_000);

  it('AC-55 (mut): the analyser flags a scratch pattern ^(a+)+$ as vulnerable (so the check above can fail)', async () => {
    const r = await recheck('^(a+)+$', '', { timeout: 20_000 });
    expect(r.status).toBe('vulnerable');
  }, 60_000);
});

describe('AC-55 (b) the generated zod schemas are bounded on adversarial strings (fails until B1)', () => {
  const o = oracleFor(CONTRACT);
  const R = roots(o.doc);

  it('AC-55 (b): every patterned site is reached by a root; near-miss strings at maxLength, 10 x maxLength and 1 MB are rejected within 5 ms each', async () => {
    const Z = await loadGeneratedZod();
    const wanted = sites.map((s) => ({ ptr: s.ptr, node: getPtr(o.doc, s.ptr) }));
    const found = findPlacements(o.doc, R, wanted);
    const unreached = wanted.filter((w) => !found.has(w.ptr)).map((w) => w.ptr);
    // a pattern site that sits behind a $ref'd component schema is reached through that component's own root
    expect(unreached, 'every pattern site is placed in an instance').toEqual([]);
    const slow: string[] = [];
    const accepted: string[] = [];
    let n = 0;
    for (const s of sites) {
      const pl = found.get(s.ptr)!;
      const zs = pickZod(Z, pl.root.zodNames);
      expect(zs, `${pl.root.id} has a zod export`).toBeDefined();
      const max = s.maxLength!;
      for (const len of [max, max * 10, 1_000_000]) {
        const probe = `${'a'.repeat(Math.max(0, len - 1))}!`;
        const inst = setAt(pl.valid, pl.path, probe);
        zs!.safeParse(inst); // one warm-up per exact probe input (owner ruling 2026-12-15), then ONE measured execution below
        const t0 = performance.now();
        const r = zs!.safeParse(inst);
        const ms = performance.now() - t0;
        n++;
        if (r.success) accepted.push(`${s.ptr} len ${len}`);
        if (ms >= 5) slow.push(`${s.ptr} len ${len}: ${ms.toFixed(1)} ms`);
      }
    }

    console.log(`AC-55 (b): ${n} adversarial probes over ${sites.length} pattern sites`);
    expect(accepted).toEqual([]);
    expect(slow).toEqual([]);
  });
});
