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

interface PatternSite { pattern: string; maxLength?: number; ptr: string; sitePtr: string }
function patternSites(doc: J): PatternSite[] {
  const out: PatternSite[] = [];
  (function w(n: J, p: string) {
    if (Array.isArray(n)) return n.forEach((x, i) => w(x, `${p}/${i}`));
    if (n && typeof n === 'object') {
      if (typeof n.pattern === 'string' && n.type !== 'object') out.push({ pattern: n.pattern, maxLength: n.maxLength, ptr: p, sitePtr: p });
      for (const [k, v] of Object.entries(n)) w(v, `${p}/${esc(k)}`);
    }
  })(doc, '#');
  return out;
}

const doc = loadDoc();
const sites = patternSites(doc).filter((s) => !/\/(example|examples|enum)\b/.test(s.ptr));

describe('AC-55 (a) static ReDoS analysis of the contract patterns', () => {
  it('AC-55: the contract has 16 pattern sites (14 given a maxLength by C-1, spec §2.10 item 4, plus 2 that had one) and every site has a maxLength', () => {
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
      else if (r.status !== 'safe') bad.push(`${p}: ${r.status} (analyser could not prove it safe)`);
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
        zs!.safeParse(inst); // warm-up
        const t0 = performance.now();
        const r = zs!.safeParse(inst);
        const ms = performance.now() - t0;
        n++;
        if (r.success) accepted.push(`${s.ptr} len ${len}`);
        if (ms > 5) slow.push(`${s.ptr} len ${len}: ${ms.toFixed(1)} ms`);
      }
    }
    // eslint-disable-next-line no-console
    console.log(`AC-55 (b): ${n} adversarial probes over ${sites.length} pattern sites`);
    expect(accepted).toEqual([]);
    expect(slow).toEqual([]);
  });
});
