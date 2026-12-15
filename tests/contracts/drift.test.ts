// R5 and R6: hand edits and stale outputs are detected. AC-33, 34, 35, 36, 39, 40, 41, 42, 43, and AC-11 (local half).
// All mutations run in a scratch CLONE of the repo (spec §4: never the working tree); `contracts:drift` takes no
// arguments in §2.1, so it must run on a tree whose generated directory is the thing being changed.
// CI-level mutations (AC-39 and AC-41 "CI red") are demonstrated in throwaway PRs, not here (spec §4).
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import YAML from 'yaml';
import {
  expectGenuineFailure,
  expectSuccess,
  generateTo,
  makeTmp,
  pnpm,
  rmTmp,
  sh,
} from './support/run';
import {
  editFile,
  getScratchRepo,
  resetScratch,
  sha256,
  type ScratchRepo,
} from './support/scratchrepo';
import { scratchContract } from './support/run';
import type { J } from './support/contract';
import { generatorDependencies, generatorsInBuild } from './support/generators';
import { effectiveEmailMax, raiseEmailMax } from './support/emailmax';

let S: ScratchRepo;
beforeAll(() => {
  S = getScratchRepo();
}, 400_000);
afterAll(() => S?.cleanup());
beforeEach(() => {
  if (S) resetScratch(S);
});

const check = (extra: string[] = []) => pnpm(['contracts:check', ...extra], { cwd: S.dir });
const drift = () => pnpm(['contracts:drift'], { cwd: S.dir });
const gf = (name: string) => {
  if (!existsSync(S.gen))
    throw new Error(`MISSING OUTPUT: ${S.gen} does not exist in the scratch clone`);
  return join(S.gen, name);
};

describe('baseline: the committed tree is consistent', () => {
  it('AC-11/AC-40 (control): contracts:check and contracts:drift exit 0 on the committed state (a fresh clone)', () => {
    expectSuccess(check(), 'contracts:check on a fresh clone');
    expectSuccess(drift(), 'contracts:drift on a fresh clone');
  });
});

describe('AC-33 a hand-edited generated file fails', () => {
  it('AC-33 (mut): the effective email maximum 254 -> 255 in zod.gen.ts: check exits 1 naming zod.gen.ts; drift exits 1', async () => {
    expect(await effectiveEmailMax(S.gen), 'control: effective maximum before the edit').toBe(254);
    editFile(gf('zod.gen.ts'), raiseEmailMax);
    expect(await effectiveEmailMax(S.gen), 'the edit really changed the effective maximum').toBe(
      255,
    );
    const c = check();
    expectGenuineFailure(c, 'check after hand edit');
    expect(c.out).toContain('zod.gen.ts');
    const d = drift();
    expectGenuineFailure(d, 'drift after hand edit');
    expect(d.out).toContain('zod.gen.ts');
  });
});

describe('AC-34 hand edit plus forged manifest still fails', () => {
  it('AC-34 (mut): the manifest hash is updated too: check passes, drift exits 1', async () => {
    expect(await effectiveEmailMax(S.gen), 'control: effective maximum before the edit').toBe(254);
    const { before, after } = editFile(gf('zod.gen.ts'), raiseEmailMax);
    expect(await effectiveEmailMax(S.gen), 'the edit really changed the effective maximum').toBe(
      255,
    );
    editFile(gf('MANIFEST.json'), (m) => {
      const old = sha256(before);
      if (!m.includes(old))
        throw new Error(
          'MANIFEST.json does not contain the file sha256 as plain hex (assumption A-8: sha256 of each file listed)',
        );
      return m.replace(old, sha256(after));
    });
    expectSuccess(check(), 'check with forged manifest');
    const d = drift();
    expectGenuineFailure(d, 'drift with forged manifest');
    expect(d.out).toContain('zod.gen.ts');
  });
});

describe('AC-35 deleted or extra files fail', () => {
  it('AC-35 (mut): deleting operations.gen.ts fails check and drift', () => {
    rmSync(gf('operations.gen.ts'));
    for (const [n, r] of [
      ['check', check()],
      ['drift', drift()],
    ] as const) {
      expectGenuineFailure(r, `${n} after delete`);
      expect(r.out).toContain('operations.gen.ts');
    }
  });
  it('AC-35 (mut): adding src/generated/extra.ts fails check and drift, naming it', () => {
    writeFileSync(gf('extra.ts'), '// SYNTHETIC extra file\nexport const x = 1;\n');
    for (const [n, r] of [
      ['check', check()],
      ['drift', drift()],
    ] as const) {
      expectGenuineFailure(r, `${n} after extra file`);
      expect(r.out).toContain('extra.ts');
    }
  });
});

describe('AC-36 banner removal fails', () => {
  it('AC-36 (mut): removing the banner from types.gen.ts fails check and drift', () => {
    editFile(gf('types.gen.ts'), (t) => t.split('\n').slice(2).join('\n'));
    for (const [n, r] of [
      ['check', check()],
      ['drift', drift()],
    ] as const) {
      expectGenuineFailure(r, `${n} after banner removal`);
      expect(r.out).toContain('types.gen.ts');
    }
  });
});

describe('AC-39/AC-40 contract change without and with regeneration', () => {
  const addProp = (text: string) => {
    const d = YAML.parse(text);
    d.components.schemas.Job.properties.z_extra = { type: 'string', maxLength: 16 };
    return YAML.stringify(d, { lineWidth: 0 });
  };
  it('AC-39 (mut): an optional property added to Job and nothing else: check fails (contract hash) and drift fails', () => {
    editFile(S.contract, addProp);
    const c = check();
    expectGenuineFailure(c, 'check without regeneration');
    expect(c.out).toMatch(/hash|contract|MANIFEST/i);
    expectGenuineFailure(drift(), 'drift without regeneration');
  });
  it('AC-40: the same change plus `pnpm contracts:generate`: check and drift pass, and typecheck passes', () => {
    editFile(S.contract, addProp);
    expectSuccess(pnpm(['contracts:generate'], { cwd: S.dir }), 'contracts:generate');
    expectSuccess(check(), 'check after regeneration');
    expectSuccess(drift(), 'drift after regeneration');
    expectSuccess(pnpm(['typecheck'], { cwd: S.dir }), 'pnpm typecheck after regeneration');
  });
});

describe('AC-41 stale output after a generator upgrade', () => {
  it('AC-41 (mut): the orval pin changed without regenerating: contracts:check fails naming orval (AC-10)', () => {
    editFile(join(S.dir, 'packages/contracts/package.json'), (t) =>
      t.replace(/("orval"\s*:\s*")8\.53\.0(")/, '$18.53.1$2'),
    );
    const c = check();
    expectGenuineFailure(c, 'check after pin change');
    expect(c.out).toMatch(/orval/);
  });
});

describe('AC-42 inconsistent outputs fail', () => {
  it('AC-42 (mut): zod.gen.ts regenerated from a different contract, committed with the real types.gen.ts: check fails and typecheck fails', () => {
    const s = scratchContract((d: J) => {
      d.components.schemas.Job.properties.z_extra = { type: 'string', maxLength: 16 };
    });
    const out = join(makeTmp(), 'o');
    try {
      expectSuccess(generateTo(out, s.input), 'generate from the different contract');
      writeFileSync(gf('zod.gen.ts'), readFileSync(join(out, 'zod.gen.ts')));
      const c = check();
      expectGenuineFailure(c, 'check with a zod file from another contract');
      const t = pnpm(['typecheck'], { cwd: S.dir });
      expectGenuineFailure(t, 'typecheck with a zod file from another contract');
      expect(t.out).toMatch(/type-conformance|Job/);
    } finally {
      s.cleanup();
      rmTmp(out.replace(/\/o$/, ''));
    }
  });
});

describe('AC-43 untracked generated files fail', () => {
  it('AC-43 (mut): a generated file that regeneration creates but git does not track makes drift fail', () => {
    sh(
      'git',
      ['rm', '--cached', '--quiet', 'packages/contracts/src/generated/type-conformance.gen.ts'],
      { cwd: S.dir },
    );
    const d = drift();
    expectGenuineFailure(d, 'drift with an untracked generated file');
    expect(d.out).toMatch(/type-conformance\.gen\.ts|untracked|not committed/i);
  });
});

describe('AC-11 same output on macOS and Linux', () => {
  it('AC-11: `contracts:drift` on this host (recorded in the PR)', () => {
    const r = pnpm(['contracts:drift']);
    expectSuccess(r, `contracts:drift on ${process.platform}/${process.arch}`);

    console.log(
      `AC-11: contracts:drift exit ${r.status} on ${process.platform}/${process.arch}, node ${process.version}`,
    );
  });
});

describe('AC-37 consumers import through package exports', () => {
  it('AC-37 (neg): a relative import of src/generated/zod.gen from apps/api/src fails pnpm lint, naming the file', () => {
    writeFileSync(
      join(S.dir, 'apps/api/src/z-import-probe.ts'),
      "import { StartOtpBody } from '../../../packages/contracts/src/generated/zod.gen';\nexport const x = StartOtpBody;\n",
    );
    const r = pnpm(['lint'], { cwd: S.dir });
    expectGenuineFailure(r, 'lint with a relative generated import');
    expect(r.out).toContain('z-import-probe.ts');
    expect(r.out).toMatch(/no-restricted-imports|generated/);
  });
  it('AC-37 (neg): the same from apps/web/src', () => {
    writeFileSync(
      join(S.dir, 'apps/web/src/z-import-probe.ts'),
      "import { StartOtpBody } from '../../../packages/contracts/src/generated/zod.gen';\nexport const x = StartOtpBody;\n",
    );
    const r = pnpm(['lint'], { cwd: S.dir });
    expectGenuineFailure(r, 'lint with a relative generated import (web)');
    expect(r.out).toContain('z-import-probe.ts');
  });
  it('AC-37 (control): importing through the package export is not flagged by the import rule', () => {
    writeFileSync(
      join(S.dir, 'apps/api/src/z-import-probe.ts'),
      "import { StartOtpBody } from '@brandpilot/contracts/zod';\nexport const x = StartOtpBody;\n",
    );
    const r = pnpm(['exec', 'eslint', 'apps/api/src/z-import-probe.ts'], { cwd: S.dir });
    expect(r.out).not.toMatch(/no-restricted-imports/);
  });
});

describe('AC-49 generators are absent from build output', () => {
  it('AC-49: the API build and the web bundle contain no generator package', () => {
    for (const [filter, dir] of [
      ['@brandpilot/api', 'apps/api/dist'],
      ['@brandpilot/web', 'apps/web/dist'],
    ] as const) {
      expectSuccess(pnpm(['--filter', filter, 'build'], { cwd: S.dir }), `${filter} build`);
      expect(generatorsInBuild(join(S.dir, dir)), `${dir} must not import a generator`).toEqual([]);
    }
  });
  it('AC-49: no generator is in `dependencies` of apps/api or apps/web (devDependencies only)', () => {
    for (const pkg of ['apps/api/package.json', 'apps/web/package.json'])
      expect(generatorDependencies(join(S.dir, pkg)), `${pkg} dependencies`).toEqual([]);
  });
  describe('AC-49 detection (planted files in a scratch dist, never the real one)', () => {
    let d: string;
    beforeEach(() => {
      d = makeTmp('bp-qa-ac49-');
    });
    afterEach(() => rmTmp(d));
    const plant = (name: string, body: string) => writeFileSync(join(d, name), body);
    it.each([
      ["require('orval')", "const o = require('orval');\n"],
      ['require of a subpath', 'const o = require("openapi-typescript/dist/index.js");\n'],
      ["import 'openapi-typescript/x'", "import 'openapi-typescript/x';\n"],
      ['import ... from', "import { x } from '@redocly/openapi-core';\n"],
      ['export ... from', "export * from 'ajv-formats';\n"],
      ['dynamic import', 'const m = await import("@redocly/cli");\n'],
      ['code after a string with //', "const u = 'http://x'; require('orval');\n"],
      [
        'a real require between a string "x/*" and "*/"',
        "const a = 'x/*'; const o = require('orval'); const b = '*/';\n",
      ],
      [
        'a real require after a regex literal containing /*',
        "const r = /a\\/*b/; const o = require('openapi-typescript');\n",
      ],
      ['a computed name', "const o = require('orv' + 'al');\n"],
      [
        'a createRequire alias',
        "import { createRequire } from 'node:module';\nconst r = createRequire(import.meta.url);\nconst o = r('orval');\n",
      ],
      [
        'source-map install path',
        '{"sources":["../../node_modules/.pnpm/orval@8.53.0/node_modules/orval/x.js"]}\n',
      ],
    ])('AC-49 (neg): %s is reported', (_n, body) => {
      plant('bundle.js', body);
      expect(generatorsInBuild(d)).not.toEqual([]);
    });
    it('AC-49 (control): a comment-only or word-only mention passes', () => {
      plant(
        'a.js',
        "// generated by orval, see openapi-typescript and @redocly/cli\n/* orval's export name for each part; ajv-formats is a devDependency */\nexport const note = 'orval is a dev tool';\n",
      );
      plant('b.js', "import { z } from 'zod';\nconst fmt = require('ajv');\n");
      expect(generatorsInBuild(d)).toEqual([]);
    });
  });
  it('AC-49: `pnpm audit --prod --audit-level high` stays green', () => {
    const r = pnpm(['audit', '--prod', '--audit-level', 'high'], { cwd: S.dir });
    // network-dependent: an offline failure is reported, not hidden
    if (/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|fetch failed/i.test(r.out))
      throw new Error(`audit could not reach the registry: ${r.out.slice(0, 200)}`);
    expectSuccess(r, 'pnpm audit --prod --audit-level high');
  });
});

describe('AC-58 toolchain verification (scripts/verify-toolchain.mjs, §2.13); each mutation alone fails it and names the tool', () => {
  const verify = () => pnpm(['exec', 'node', 'scripts/verify-toolchain.mjs'], { cwd: S.dir });
  it('AC-58 (control): the unmodified clone passes', () => {
    if (!existsSync(join(S.dir, 'scripts/verify-toolchain.mjs')))
      throw new Error(
        'MISSING OUTPUT: scripts/verify-toolchain.mjs does not exist in the scratch clone',
      );
    expectSuccess(verify(), 'verify-toolchain on a fresh clone');
  });
  const muts: [string, () => void, RegExp][] = [
    [
      '.nvmrc set to a different patch version',
      () => {
        writeFileSync(join(S.dir, '.nvmrc'), '24.17.0\n');
      },
      /node|\.nvmrc/i,
    ],
    [
      'a different packageManager version',
      () => {
        editFile(join(S.dir, 'package.json'), (t) => t.replace(/pnpm@11\.20\.0/, 'pnpm@11.19.0'));
      },
      /pnpm|packageManager/i,
    ],
    [
      'one workspace package.json with typescript "~6.0.3"',
      () => {
        editFile(join(S.dir, 'apps/web/package.json'), (t) =>
          t.replace(/"typescript":\s*"[^"]+"/, '"typescript": "~6.0.3"'),
        );
      },
      /typescript/i,
    ],
    [
      'the orval pin changed without the lockfile',
      () => {
        editFile(join(S.dir, 'packages/contracts/package.json'), (t) =>
          t.replace(/("orval"\s*:\s*")8\.53\.0(")/, '$18.53.1$2'),
        );
      },
      /orval/i,
    ],
    [
      'MANIFEST.json naming a different generator version than the installed one',
      () => {
        editFile(gf('MANIFEST.json'), (t) => t.replace(/8\.53\.0/, '8.53.1'));
      },
      /orval|manifest/i,
    ],
  ];
  for (const [name, mutate, mention] of muts) {
    it(`AC-58 (mut): ${name}`, () => {
      if (!existsSync(join(S.dir, 'scripts/verify-toolchain.mjs')))
        throw new Error(
          'MISSING OUTPUT: scripts/verify-toolchain.mjs does not exist in the scratch clone',
        );
      mutate();
      const r = verify();
      expectGenuineFailure(r, name);
      expect(r.out).toMatch(mention);
    });
  }
});
