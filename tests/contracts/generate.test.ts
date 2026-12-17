// R2 determinism and R5 generated-output ACs that need only `contracts:generate` and `contracts:check` with --out/--dir
// on scratch directories: AC-6, AC-7, AC-8, AC-9, AC-10, AC-12, AC-32, AC-52. (Drift and hand-edit mutations that need a
// scratch clone are in drift.test.ts.)
// NOTE (round 3): A-4 is resolved: operations.gen.ts exports `contractOperations`, a table keyed by operationId with { method, path, ... }
//   (spec §2.4: "operationId -> { method, path, parameters, requestBody media type, response statuses }"), and
//   `contracts:generate --out` writes the five files of §2.4 directly into <out>.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir, hostname, userInfo } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONTRACT, GENERATED_FILES, PKG, REPO } from './support/repo';
import {
  loadDoc,
  operations,
  operationParams,
  jsonBodySchemaPtr,
  twoxxJson,
  Pascal,
  type J,
} from './support/contract';
import {
  expectGenuineFailure,
  expectSuccess,
  generateTo,
  makeTmp,
  pnpm,
  rmTmp,
  scratchContract,
  sh,
} from './support/run';
import { buildCases, runCases } from './support/differential';
import { roots } from './support/synth';
import { loadGeneratedZod, pickZod } from './support/zodload';
import { oracleFor } from './support/oracle.cjs';
import {
  MUST_BE_IDENTICAL,
  TS_FILES,
  byCondition,
  checkAc6,
  normaliseBanner,
  parseBanner,
  sha256,
  type Result,
  type Scenario,
} from './support/ac6';

function schemaKeysOfTypesGen(file: string): string[] {
  const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const keys: string[] = [];
  src.forEachChild((n) => {
    if (!ts.isInterfaceDeclaration(n) || n.name.text !== 'components') return;
    for (const m of n.members) {
      if (!ts.isPropertySignature(m) || m.name.getText() !== 'schemas' || !m.type) continue;
      if (!ts.isTypeLiteralNode(m.type)) continue;
      for (const sm of m.type.members)
        if (sm.name) keys.push(sm.name.getText().replace(/^['"]|['"]$/g, ''));
    }
  });
  return keys;
}

const tmps: string[] = [];
const tmp = () => {
  const d = makeTmp();
  tmps.push(d);
  return d;
};
afterAll(() => tmps.forEach(rmTmp));

function tree(dir: string): Record<string, { sha: string; mode: number }> {
  const out: Record<string, { sha: string; mode: number }> = {};
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else
        out[relative(dir, p)] = {
          sha: createHash('sha256').update(readFileSync(p)).digest('hex'),
          mode: statSync(p).mode & 0o777,
        };
    }
  };
  walk(dir);
  return out;
}

let A: string; // reference generation of the unmodified contract
beforeAll(() => {
  A = join(tmp(), 'A');
  expectSuccess(generateTo(A), 'contracts:generate (reference run)');
}, 300_000);

describe('AC-7 two runs, identical bytes', () => {
  it('AC-7: generate --out A then --out B from the same checkout: identical file names, bytes and modes', () => {
    const B = join(tmp(), 'B');
    expectSuccess(generateTo(B), 'contracts:generate (second run)');
    expect(Object.keys(tree(A)).sort()).toEqual([...GENERATED_FILES].sort());
    expect(tree(B)).toEqual(tree(A));
  });

  it('AC-7: the output of an --out run equals the committed generated directory (no stale commit)', () => {
    const committed = join(PKG, 'src/generated');
    expect(existsSync(committed), 'packages/contracts/src/generated exists').toBe(true);
    expect(tree(committed)).toEqual(tree(A));
  });
});

describe('AC-8 the environment does not leak in', () => {
  const variants: [string, Record<string, string>][] = [
    ['TZ=UTC', { TZ: 'UTC' }],
    ['TZ=Asia/Kolkata', { TZ: 'Asia/Kolkata' }],
    ['LC_ALL=C', { LC_ALL: 'C' }],
    ['LC_ALL=tr_TR.UTF-8', { LC_ALL: 'tr_TR.UTF-8' }],
    [
      'TZ=Pacific/Kiritimati and LANG=ja_JP.UTF-8',
      { TZ: 'Pacific/Kiritimati', LANG: 'ja_JP.UTF-8' },
    ],
  ];
  for (const [name, env] of variants) {
    it(`AC-8: ${name} gives identical bytes`, () => {
      const out = join(tmp(), 'o');
      expectSuccess(generateTo(out, undefined, env), `generate ${name}`);
      expect(tree(out)).toEqual(tree(A));
    });
  }

  it('AC-8: invoked from packages/contracts/ (a different working directory) gives identical bytes', () => {
    const out = join(tmp(), 'o');
    expectSuccess(
      pnpm(['contracts:generate', '--out', out], { cwd: PKG }),
      'generate from packages/contracts',
    );
    expect(tree(out)).toEqual(tree(A));
  });

  it('AC-8: a checkout at a different absolute path gives identical bytes', () => {
    const base = tmp();
    const copy = join(base, 'a-very-different-checkout-path');
    const cp = sh('git', ['clone', '--quiet', '--no-hardlinks', REPO, copy], { timeout: 120_000 });
    expect(cp.status, cp.out.slice(0, 300)).toBe(0);
    const inst = pnpm(['install', '--frozen-lockfile', '--prefer-offline'], {
      cwd: copy,
      timeout: 280_000,
    });
    expect(inst.status, inst.out.slice(0, 300)).toBe(0);
    const out = join(base, 'o');
    expectSuccess(
      pnpm(['contracts:generate', '--out', out], { cwd: copy }),
      'generate in a different checkout',
    );
    expect(tree(out)).toEqual(tree(A));
  });
});

describe('AC-6 generated files are derived only from the contract', () => {
  // Owner's amended AC-6 (2026-12-15): the contract's sha256 stays in every generated file's first banner line; a
  // description-only change may move that sha256 and the matching MANIFEST.json hashes and nothing else, apart from the
  // places that embed the changed description.
  interface Run {
    out: string;
    sc: Scenario;
    res: Result;
  }
  const runs: Record<'health' | 'control' | 'maxLength', Run> = {} as never;

  const generateScenario = (
    name: keyof typeof runs,
    edit: (d: J) => void,
    marker: string,
    anchor: () => string,
  ): void => {
    const s = scratchContract(edit);
    const out = join(tmp(), `o-${name}`);
    expectSuccess(generateTo(out, s.input), `generate AC-6 scenario ${name}`);
    const newSha = sha256(readFileSync(s.input));
    s.cleanup();
    const oldSha = sha256(readFileSync(CONTRACT));
    expect(newSha, 'the scenario changes the contract').not.toBe(oldSha);
    const sc: Scenario = { oldSha, newSha, marker, anchor: anchor() };
    runs[name] = { out, sc, res: checkAc6(A, out, sc) };
  };

  beforeAll(() => {
    // Scenario 1: the owner's example, a description of an operation gets one more sentence (multi-line embedding).
    generateScenario(
      'health',
      (d) => {
        d.paths['/health'].get.description =
          `${d.paths['/health'].get.description}\nSYNTHETIC extra sentence.`;
      },
      'SYNTHETIC extra sentence.',
      () => 'Added by ARC-001 C-1 (spec §2.10 item 1).',
    );
    // Scenario 2 (control): an unrelated description elsewhere, a schema property's, extended on the same line.
    let ctrlOriginal = '';
    generateScenario(
      'control',
      (d) => {
        const all: string[] = [];
        const walk = (x: unknown) => {
          if (Array.isArray(x)) x.forEach(walk);
          else if (x && typeof x === 'object')
            for (const [k, val] of Object.entries(x)) {
              if (k === 'description' && typeof val === 'string') all.push(val);
              else walk(val);
            }
        };
        walk(d);
        for (const [sn, sch] of Object.entries<J>(d.components.schemas))
          for (const [pn, p] of Object.entries<J>(sch.properties ?? {})) {
            const t = p?.description;
            if (
              typeof t === 'string' &&
              t.length >= 20 &&
              t.length <= 60 &&
              /^[A-Za-z0-9 ,.-]+$/.test(t) &&
              all.filter((x) => x === t).length === 1 &&
              ctrlOriginal === ''
            ) {
              ctrlOriginal = t;
              d.components.schemas[sn].properties[pn].description = `${t} SYNTHETIC-CTRL marker.`;
            }
          }
        expect(ctrlOriginal, 'a unique short property description exists to mutate').not.toBe('');
      },
      'SYNTHETIC-CTRL marker.',
      () => ctrlOriginal,
    );
    // Scenario 3 (negative): NOT a description change. A maxLength moves by one.
    generateScenario(
      'maxLength',
      (d) => {
        let done = false;
        for (const sch of Object.values<J>(d.components.schemas))
          for (const p of Object.values<J>(sch.properties ?? {}))
            if (!done && typeof p?.maxLength === 'number') {
              p.maxLength += 1;
              done = true;
            }
        expect(done, 'a maxLength exists to mutate').toBe(true);
      },
      'SYNTHETIC-NO-DESCRIPTION-CHANGE',
      () => '',
    );
  }, 600_000);

  const positive = ['health', 'control'] as const;

  it.each(positive)(
    "AC-6 (%s): the contract sha256 stays in line 1 of every generated .ts file, changes to the changed contract's, and line 1 differs in nothing else",
    (n) => {
      const { out, sc, res } = runs[n];
      expect(byCondition(res, 'BANNER')).toEqual([]);
      for (const f of TS_FILES) {
        const a = parseBanner(readFileSync(join(A, f), 'utf8'))!;
        const b = parseBanner(readFileSync(join(out, f), 'utf8'))!;
        expect(a.sha, `${f} reference banner`).toBe(sc.oldSha);
        expect(b.sha, `${f} banner is neither removed nor frozen`).toBe(sc.newSha);
        expect([b.prefix, b.suffix]).toEqual([a.prefix, a.suffix]);
        // normalising only the sha value makes line 1 equal
        const l1 = (d: string) => normaliseBanner(readFileSync(join(d, f), 'utf8')).split('\n')[0];
        expect(l1(out)).toBe(l1(A));
      }
    },
  );

  it.each(positive)(
    'AC-6 (%s): operations.gen.ts and type-conformance.gen.ts are byte-identical after normalising only the line 1 sha256',
    (n) => {
      const { out, res } = runs[n];
      expect(byCondition(res, 'IDENTICAL')).toEqual([]);
      for (const f of MUST_BE_IDENTICAL) {
        const a = Buffer.from(normaliseBanner(readFileSync(join(A, f), 'utf8')));
        const b = Buffer.from(normaliseBanner(readFileSync(join(out, f), 'utf8')));
        expect(b.equals(a), `${f} bytes`).toBe(true);
        expect(
          readFileSync(join(A, f)).equals(readFileSync(join(out, f))),
          `${f} raw bytes do differ (the banner moved)`,
        ).toBe(false);
      }
    },
  );

  it.each(positive)(
    'AC-6 (%s): types.gen.ts and zod.gen.ts change only where they embed the changed description (every changed line carries it, line counts agree)',
    (n) => {
      const { res, sc } = runs[n];
      expect(byCondition(res, 'DESC')).toEqual([]);
      const bearing = (['types.gen.ts', 'zod.gen.ts'] as const).filter(
        (f) => res.files[f]!.anchorOccurrences > 0,
      );
      expect(
        bearing.length,
        'at least one description-bearing output embeds the changed description',
      ).toBeGreaterThan(0);
      for (const f of bearing) {
        const d = res.files[f]!;
        expect(d.hunks, `${f} changed`).toBeGreaterThan(0);
        expect(d.markerOccurrences, `${f} embeds the new text once per old embedding`).toBe(
          d.anchorOccurrences,
        );
        expect(d.lineDelta).toBe(d.added - d.removed);
      }
      if (n === 'health') {
        // a pure sentence addition: no line removed, and each embedding grows by a blank separator plus the sentence
        for (const f of bearing) {
          expect(res.files[f]!.removed, `${f} removes no line`).toBe(0);
          expect(
            res.files[f]!.added,
            `${f} adds the sentence and at most one separator per embedding`,
          ).toBeLessThanOrEqual(2 * res.files[f]!.anchorOccurrences);
          expect(res.files[f]!.added).toBeGreaterThanOrEqual(res.files[f]!.markerOccurrences);
        }
      }
      // the other outputs carry no trace of it
      for (const f of MUST_BE_IDENTICAL) expect(res.files[f]!.markerOccurrences, f).toBe(0);
      expect(sc.marker.length).toBeGreaterThan(0);
    },
  );

  it.each(positive)(
    'AC-6 (%s): MANIFEST.json changes only in the contract hash and the per-file hashes; generators, inputs, paths and file list are identical, each new per-file hash is the sha256 of the new file',
    (n) => {
      const { out, sc, res } = runs[n];
      expect(byCondition(res, 'MANIFEST')).toEqual([]);
      const ma = JSON.parse(readFileSync(join(A, 'MANIFEST.json'), 'utf8'));
      const mb = JSON.parse(readFileSync(join(out, 'MANIFEST.json'), 'utf8'));
      expect(mb.contract.sha256).toBe(sc.newSha);
      expect(mb.contract.path).toBe(ma.contract.path);
      expect(mb.generators).toEqual(ma.generators);
      expect(mb.inputs).toEqual(ma.inputs);
      expect(Object.keys(mb.files)).toEqual(Object.keys(ma.files));
      for (const f of TS_FILES)
        expect(mb.files[f], `${f} manifest hash`).toBe(sha256(readFileSync(join(out, f))));
      const strip = (m: J) => {
        const c = structuredClone(m);
        c.contract.sha256 = '-';
        for (const f of Object.keys(c.files)) c.files[f] = '-';
        return c;
      };
      expect(strip(mb)).toEqual(strip(ma));
    },
  );

  // Each check must be able to fail. Same checker, deliberately broken outputs.
  describe('AC-6 negative: the checks reject what the amended AC-6 forbids', () => {
    const broken = (edit: (dir: string) => void): Result => {
      const d = join(tmp(), 'broken');
      cpSync(runs.health.out, d, { recursive: true });
      edit(d);
      return checkAc6(A, d, runs.health.sc);
    };
    const rewrite = (dir: string, f: string, fn: (t: string) => string) =>
      writeFileSync(join(dir, f), fn(readFileSync(join(dir, f), 'utf8')));
    const rewriteManifest = (dir: string, fn: (m: J) => void) => {
      const m = JSON.parse(readFileSync(join(dir, 'MANIFEST.json'), 'utf8'));
      fn(m);
      writeFileSync(join(dir, 'MANIFEST.json'), `${JSON.stringify(m, null, 2)}\n`);
    };

    it('AC-6 (neg): a non-description change (maxLength) is reported as more than a banner/description change', () => {
      const { res } = runs.maxLength;
      const changedFiles = TS_FILES.filter((f) => res.files[f]!.hunks > 0);
      expect(changedFiles.length, 'a maxLength edit changes generated code').toBeGreaterThan(0);
      expect(
        byCondition(res, 'DESC').length,
        'changed lines without description text are reported',
      ).toBeGreaterThan(0);
      expect(byCondition(res, 'DESC').join('\n')).toMatch(
        /do not contain the changed description|appears 0x|embeds the description/,
      );
      // and the banner and manifest checks, which the maxLength edit does not break, stay quiet
      expect(byCondition(res, 'BANNER')).toEqual([]);
    });

    it('AC-6 (neg): a banner whose sha256 is frozen at the old value is rejected', () => {
      const r = broken((d) =>
        rewrite(d, 'types.gen.ts', (t) => t.replace(runs.health.sc.newSha, runs.health.sc.oldSha)),
      );
      expect(byCondition(r, 'BANNER').join('\n')).toMatch(/types\.gen\.ts: banner sha256/);
    });

    it('AC-6 (neg): a banner with the sha256 removed (moved to the manifest only) is rejected', () => {
      const r = broken((d) =>
        rewrite(d, 'zod.gen.ts', (t) => t.replace(/ \(sha256 [0-9a-f]{64}\)/, '')),
      );
      expect(byCondition(r, 'BANNER').join('\n')).toMatch(
        /zod\.gen\.ts: line 1 is not the provenance banner/,
      );
    });

    it('AC-6 (neg): a banner that changes outside the sha256 value is rejected', () => {
      const r = broken((d) =>
        rewrite(d, 'operations.gen.ts', (t) => t.replace('DO NOT EDIT.', 'DO NOT EDIT!')),
      );
      expect(byCondition(r, 'BANNER').length).toBeGreaterThan(0);
    });

    it('AC-6 (neg): a one-character change in operations.gen.ts body is rejected', () => {
      const r = broken((d) =>
        rewrite(d, 'operations.gen.ts', (t) => t.replace('getHealth', 'getHealtH')),
      );
      expect(byCondition(r, 'IDENTICAL').join('\n')).toMatch(
        /operations\.gen\.ts differs after normalising/,
      );
    });

    it('AC-6 (neg): a change to type-conformance.gen.ts that is not the banner is rejected', () => {
      const r = broken((d) => rewrite(d, 'type-conformance.gen.ts', (t) => `${t}// extra\n`));
      expect(byCondition(r, 'IDENTICAL').join('\n')).toMatch(/type-conformance\.gen\.ts differs/);
    });

    it('AC-6 (neg): an unrelated line changed in types.gen.ts is rejected', () => {
      const r = broken((d) =>
        rewrite(d, 'types.gen.ts', (t) => t.replace('export interface', 'export  interface')),
      );
      expect(byCondition(r, 'DESC').join('\n')).toMatch(/do not contain the changed description/);
    });

    it('AC-6 (neg): the description updated in only one of two embeddings, or an extra copy elsewhere, is rejected', () => {
      const r = broken((d) =>
        rewrite(d, 'zod.gen.ts', (t) => t.replace(/ \*\n \* SYNTHETIC extra sentence\.\n/, '')),
      );
      expect(byCondition(r, 'DESC').join('\n')).toMatch(/zod\.gen\.ts/);
    });

    it('AC-6 (neg): a changed generator version in the manifest is rejected', () => {
      const r = broken((d) => rewriteManifest(d, (m) => (m.generators[2] = 'orval@8.53.1')));
      expect(byCondition(r, 'MANIFEST').join('\n')).toMatch(
        /something other than|generators changed/,
      );
    });

    it('AC-6 (neg): a changed config (inputs) hash in the manifest is rejected', () => {
      const r = broken((d) =>
        rewriteManifest(d, (m) => {
          const k = Object.keys(m.inputs)[0]!;
          m.inputs[k] = '0'.repeat(64);
        }),
      );
      expect(byCondition(r, 'MANIFEST').join('\n')).toMatch(/inputs changed/);
    });

    it('AC-6 (neg): a per-file manifest hash that is not the sha256 of the new file is rejected', () => {
      const r = broken((d) => rewriteManifest(d, (m) => (m.files['zod.gen.ts'] = '0'.repeat(64))));
      expect(byCondition(r, 'MANIFEST').join('\n')).toMatch(
        /files\[zod\.gen\.ts\] is not the sha256/,
      );
    });

    it('AC-6 (neg): a manifest whose contract hash is not updated, or with a file dropped from the list, is rejected', () => {
      const r1 = broken((d) =>
        rewriteManifest(d, (m) => (m.contract.sha256 = runs.health.sc.oldSha)),
      );
      expect(byCondition(r1, 'MANIFEST').join('\n')).toMatch(/contract\.sha256/);
      const r2 = broken((d) => rewriteManifest(d, (m) => delete m.files['operations.gen.ts']));
      expect(byCondition(r2, 'MANIFEST').length).toBeGreaterThan(0);
    });
  });

  it('AC-6: no generated file contains a host, a path, a user name or a time', () => {
    const forbidden = [
      REPO,
      homedir(),
      userInfo().username,
      hostname(),
      '/private/',
      '/tmp/',
      '/var/folders',
    ].filter((x) => x.length > 3);
    for (const f of GENERATED_FILES) {
      const text = readFileSync(join(A, f), 'utf8');
      for (const bad of forbidden)
        expect(text.includes(bad), `${f} must not contain ${bad}`).toBe(false);
      expect(text, `${f} has no "generated at" style stamp`).not.toMatch(
        /generated (at|on)\b|\bDate\.now|\btimestamp\b.*\d{4}-\d{2}-\d{2}T/i,
      );
    }
  });
});

describe('AC-9 order of input does not matter where the contract says it does not', () => {
  it('AC-9 (mut): reordering two keys of components/schemas still generates, and zod and Ajv still agree on the whole corpus', async () => {
    const s = scratchContract((d) => {
      const e = Object.entries<J>(d.components.schemas);
      const i = e.findIndex(([k]) => k === 'Job');
      const j = e.findIndex(([k]) => k === 'Session');
      [e[i], e[j]] = [e[j]!, e[i]!];
      d.components.schemas = Object.fromEntries(e);
    });
    const out = join(tmp(), 'o');
    expectSuccess(generateTo(out, s.input), 'generate reordered');
    const Z = await loadGeneratedZod(out);
    const o = oracleFor(s.input);
    const R = roots(o.doc);
    const { cases } = buildCases(o.doc, R);
    const ajvFor = (r: (typeof R)[number]) => {
      const v = r.synthSchema ? o.compileLocal(r.synthSchema) : o.validatorAt(r.ptr);
      return (x: unknown) => v(x) === true;
    };
    const { results, missing } = runCases(cases, (r) => pickZod(Z, r.zodNames), ajvFor);
    expect(missing).toEqual([]);
    const unexplained = results.filter(
      (x) => x.zod !== x.ajv && !(x.c.kind === 'format-value' && !x.zod && x.ajv),
    );
    expect(unexplained.map((x) => `${x.c.root.id} ${x.c.kind}`).slice(0, 10)).toEqual([]);
    s.cleanup();
  });
});

describe('AC-10 versions are pinned', () => {
  it('AC-10 (mut): changing a generator version in MANIFEST.json (a pin changed without regenerating) makes contracts:check fail, naming the generator', () => {
    // ASSUMPTION A-6: contracts:check compares MANIFEST.json's generator list with package.json's pins. The pin itself cannot be
    // edited in the working tree, so the manifest side is edited in a copy of the generated directory.
    const dir = join(tmp(), 'g');
    cpSync(A, dir, { recursive: true });
    const f = join(dir, 'MANIFEST.json');
    const text = readFileSync(f, 'utf8');
    expect(text).toContain('orval');
    writeFileSync(
      f,
      text.replace(/orval(@|"?[:,]?\s*"?)8\.53\.0/, (m) => m.replace('8.53.0', '8.53.1')),
    );
    expect(readFileSync(f, 'utf8')).not.toBe(text);
    const r = pnpm(['contracts:check', '--dir', dir]);
    expectGenuineFailure(r, 'check with a changed generator pin');
    expect(r.out).toMatch(/orval/);
  });
});

describe('AC-12 every operation has types and schemas; AC-52 every component schema has a type and a zod schema', () => {
  const doc = loadDoc();
  let Z: Record<string, unknown>;
  beforeAll(async () => {
    Z = await loadGeneratedZod(A);
  });

  it('AC-12: operations.gen.ts has an entry with the contract method and path for each of the 119 operation IDs', async () => {
    const ops = operations(doc);
    expect(ops).toHaveLength(119);
    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(join(A, 'operations.gen.ts')).href
    )) as Record<string, J>;
    // Round 3: the actual public export is `contractOperations` (packages/contracts/src/index.ts re-exports it).
    const table = mod.contractOperations;
    expect(table, 'operations.gen.ts exports `contractOperations`').toBeTruthy();
    const bad: string[] = [];
    for (const o of ops) {
      const e = table[o.id];
      if (!e) {
        bad.push(`${o.id}: missing`);
        continue;
      }
      if (String(e.method).toLowerCase() !== o.method)
        bad.push(`${o.id}: method ${e.method} != ${o.method}`);
      if (e.path !== o.path) bad.push(`${o.id}: path ${e.path} != ${o.path}`);
    }
    expect(bad).toEqual([]);
    expect(Object.keys(table).sort()).toEqual(ops.map((o) => o.id).sort());
  });

  it('AC-12: zod.gen.ts exports the schemas each operation needs (body, params, query, header, one response per 2xx JSON)', () => {
    const miss: string[] = [];
    for (const o of operations(doc)) {
      const P = Pascal(o.id);
      const need: string[] = [];
      if (jsonBodySchemaPtr(doc, o)) need.push(`${P}Body`);
      const ps = operationParams(doc, o);
      if (ps.some((p) => p.in === 'path')) need.push(`${P}Params`);
      if (ps.some((p) => p.in === 'query')) need.push(`${P}QueryParams`);
      if (ps.some((p) => p.in === 'header')) need.push(`${P}Header`);
      if (twoxxJson(doc, o).length) need.push(`${P}Response`);
      for (const n of need) if (!Z[n]) miss.push(`${o.id}: ${n}`);
    }
    expect(miss).toEqual([]);
  });

  it('AC-52: every component schema has a zod schema of the same name and a type of the same name in types.gen.ts', () => {
    const names = Object.keys(doc.components.schemas);
    expect(names.length).toBeGreaterThan(100);
    const miss = names.filter((n) => !Z[n]);
    expect(miss).toEqual([]);
    // Round 3: no assumed indentation. The keys of `components['schemas']` are read from types.gen.ts with the TypeScript
    // parser (Prettier writes 4 spaces; the test does not care), and must be exactly the contract's component schemas:
    // ARC-001 102, plus 2 added by C-I3p (QA change, SPRINT-PLAYBOOK 2.1 step 4): BrandProfileContent, BrandProfileFieldProvenance.
    expect(names).toHaveLength(102 + 2);
    expect(names).toEqual(
      expect.arrayContaining(['BrandProfileContent', 'BrandProfileFieldProvenance']),
    );
    const typed = schemaKeysOfTypesGen(join(A, 'types.gen.ts'));
    expect(
      typed.length,
      'types.gen.ts `components.schemas` was found and has members',
    ).toBeGreaterThan(0);
    const typeMiss = names.filter((n) => !typed.includes(n));
    expect(
      typed.filter((n) => !names.includes(n)),
      'no extra schema types',
    ).toEqual([]);
    expect(typeMiss).toEqual([]);
  });

  it('AC-52 (mut): adding a component schema to a scratch contract without regenerating fails contracts:check', () => {
    const s = scratchContract((d) => {
      d.components.schemas.ZNew = {
        type: 'object',
        additionalProperties: false,
        'x-bp-object-class': 'closed',
        properties: {},
      };
      d.components.schemas.PageInfo.properties.z_new = { $ref: '#/components/schemas/ZNew' };
    });
    const r = pnpm(['contracts:check', '--input', s.input]);
    s.cleanup();
    expectGenuineFailure(r, 'check after adding a schema');
    expect(r.out).toMatch(/hash|contract|MANIFEST/i);
  });
});

describe('AC-32 banner', () => {
  it('AC-32: every generated file except MANIFEST.json starts with the banner, with the contract sha256 and pinned versions', () => {
    const contractSha = createHash('sha256').update(readFileSync(CONTRACT)).digest('hex');
    for (const f of GENERATED_FILES.filter((x) => x !== 'MANIFEST.json')) {
      const lines = readFileSync(join(A, f), 'utf8').split('\n');
      expect(lines[0], `${f} line 1`).toBe(
        `// GENERATED FILE. DO NOT EDIT. Source: docs/03-build-pack/contracts/openapi.yaml (sha256 ${contractSha}).`,
      );
      expect(lines[1], `${f} line 2`).toMatch(
        /^\/\/ Generators: .*orval@8\.53\.0.*Regenerate with: pnpm contracts:generate/s,
      );
      expect(lines[1]).toContain('openapi-typescript@7.13.0');
    }
    expect(readFileSync(join(A, 'MANIFEST.json'), 'utf8').startsWith('//')).toBe(false);
  });
});
