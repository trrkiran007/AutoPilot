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
  it('AC-6: a description-only change alters only description-bearing files and the manifest contract hash', () => {
    const s = scratchContract((d) => {
      d.paths['/health'].get.description =
        `${d.paths['/health'].get.description}\nSYNTHETIC extra sentence.`;
    });
    const out = join(tmp(), 'o');
    expectSuccess(generateTo(out, s.input), 'generate description-only mutation');
    const mutatedSha = createHash('sha256').update(readFileSync(s.input)).digest('hex');
    s.cleanup();
    const a = tree(A);
    const b = tree(out);
    const changed = Object.keys(a)
      .filter((k) => a[k]!.sha !== b[k]?.sha)
      .sort();
    expect(changed).toContain('MANIFEST.json');
    for (const f of changed)
      expect(
        ['MANIFEST.json', 'types.gen.ts', 'zod.gen.ts'],
        `${f} should not depend on a description`,
      ).toContain(f);
    expect(changed).not.toContain('operations.gen.ts');
    expect(changed).not.toContain('type-conformance.gen.ts');
    const mb = readFileSync(join(out, 'MANIFEST.json'), 'utf8');
    expect(mb).toContain(mutatedSha);
    expect(readFileSync(join(A, 'MANIFEST.json'), 'utf8')).not.toContain(mutatedSha);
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
    // parser (Prettier writes 4 spaces; the test does not care), and must be exactly the contract's 102 component schemas.
    expect(names).toHaveLength(102);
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
