// Regression tests for the defects QA-1 found in round 1 of ARC-001-B1 (AC-10, AC-42, AC-43, AC-64(5), AC-64(6)).
// Each reproduces the defect's mutation on a scratch copy and asserts the pipeline now catches it.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONTRACTS_DIR,
  DEFAULT_CONTRACT,
  DEFAULT_GENERATED_DIR,
  PACKAGE_ROOT,
  REPO_ROOT,
  binOf,
} from '../scripts/lib/common.ts';
import { gitStatus } from '../scripts/drift.ts';
import { node, scratch } from './helpers.ts';

const tmp = (p: string): string => mkdtempSync(join(tmpdir(), `bp-contracts-${p}-`));
const run = (cmd: string, args: string[], cwd: string) =>
  spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 });

describe('AC-42: a zod.gen.ts from another contract fails typecheck in type-conformance.gen.ts', () => {
  /** A scratch package: the committed src/ (optionally with a replaced zod.gen.ts), typechecked with tsc. */
  function typecheck(zod?: string): { code: number | null; out: string } {
    const dir = tmp('ac42');
    cpSync(join(PACKAGE_ROOT, 'src'), join(dir, 'src'), { recursive: true });
    symlinkSync(join(PACKAGE_ROOT, 'node_modules'), join(dir, 'node_modules'));
    if (zod) writeFileSync(join(dir, 'src/generated/zod.gen.ts'), zod);
    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify({
        extends: join(REPO_ROOT, 'tsconfig.base.json'),
        compilerOptions: { noEmit: true, exactOptionalPropertyTypes: true, types: [] },
        include: ['src'],
      }),
    );
    const r = run(process.execPath, [binOf('typescript', 'tsc'), '-p', 'tsconfig.json'], dir);
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  }

  it('control: the committed output typechecks', () => {
    const r = typecheck();
    expect(r.out).toBe('');
    expect(r.code).toBe(0);
  });

  it('an extra optional property on Job (mutually assignable, not identical) fails at the Job rows', () => {
    const s = scratch();
    node(s.doc, '#/components/schemas/Job/properties').z_extra = { type: 'string', maxLength: 16 };
    s.save();
    const out = join(tmp('ac42-gen'), 'out');
    const g = run(
      process.execPath,
      [
        join(PACKAGE_ROOT, 'scripts/generate.ts'),
        '--input',
        s.input,
        '--out',
        out,
        '--base',
        'HEAD',
      ],
      PACKAGE_ROOT,
    );
    expect(g.status, g.stdout + g.stderr).toBe(0);
    const r = typecheck(readFileSync(join(out, 'zod.gen.ts'), 'utf8'));
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('src/generated/type-conformance.gen.ts');
    const tc = readFileSync(join(DEFAULT_GENERATED_DIR, 'type-conformance.gen.ts'), 'utf8').split(
      '\n',
    );
    const lines = [...r.out.matchAll(/type-conformance\.gen\.ts\((\d+),/g)].map((m) =>
      Number(m[1]),
    );
    const labels = lines.map((l) => {
      let i = l - 1;
      while (i > 0 && !/^ {2}'.*': /.test(tc[i] ?? '')) i--;
      return /^ {2}'(.*)': /.exec(tc[i] ?? '')?.[1];
    });
    expect(labels).toContain('schema Job');
    expect(labels).toContain('getJob response 200');
  });
});

describe('AC-43: git status on the generated directory', () => {
  it('an untracked, a modified and an ignored generated file each fail; a clean directory passes', () => {
    const repo = tmp('ac43');
    const gen = join(repo, 'gen');
    cpSync(DEFAULT_GENERATED_DIR, gen, { recursive: true });
    const git = (...a: string[]) => run('git', a, repo);
    git('init', '-q');
    git('-c', 'user.email=synthetic@example.test', '-c', 'user.name=SYNTHETIC', 'add', '.');
    git(
      '-c',
      'user.email=synthetic@example.test',
      '-c',
      'user.name=SYNTHETIC',
      'commit',
      '-qm',
      'synthetic',
    );
    expect(gitStatus(gen)).toEqual([]);
    git('rm', '--cached', '-q', 'gen/type-conformance.gen.ts');
    expect(gitStatus(gen)?.join('\n')).toMatch(
      /type-conformance\.gen\.ts: (untracked|not committed)/,
    );
    git('add', 'gen/type-conformance.gen.ts');
    writeFileSync(join(gen, 'zod.gen.ts'), `${readFileSync(join(gen, 'zod.gen.ts'), 'utf8')}\n`);
    expect(gitStatus(gen)?.join('\n')).toContain('zod.gen.ts: not committed');
    git('checkout', '-q', '--', 'gen/zod.gen.ts');
    writeFileSync(join(repo, '.gitignore'), 'gen/extra.gen.ts\n');
    writeFileSync(join(gen, 'extra.gen.ts'), 'export {};\n');
    expect(gitStatus(gen)?.join('\n')).toContain('extra.gen.ts: ignored by git');
  });

  it('a directory outside any git work tree is skipped (null), not passed silently as clean', () => {
    expect(gitStatus(tmp('ac43-nogit'))).toBeNull();
  });
});

describe('AC-10: MANIFEST.json lists the gate, generators and formatter with their pins', () => {
  it('every §2.2 tool other than the runtime packages, at its package.json pin', () => {
    const pkg = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8')) as {
      devDependencies: Record<string, string>;
    };
    const m = JSON.parse(readFileSync(join(DEFAULT_GENERATED_DIR, 'MANIFEST.json'), 'utf8')) as {
      generators: string[];
    };
    expect(m.generators).toEqual(
      ['@redocly/cli', 'openapi-typescript', 'orval', 'prettier'].map(
        (n) => `${n}@${pkg.devDependencies[n]}`,
      ),
    );
    expect(m.generators).toContain('@redocly/cli@2.91.0');
  });
});

describe('AC-64 (5) and (6): openapi-typescript and the two Redocly configurations', () => {
  const ots = (args: string[], cwd: string) =>
    run(process.execPath, [binOf('openapi-typescript', 'openapi-typescript'), ...args], cwd);

  it('(5) output with redocly.generate.yaml is byte-identical to output with no configuration', () => {
    const dir = tmp('ac64-5'); // no redocly.yaml here, so "no configuration" really is none
    const a = ots(
      [DEFAULT_CONTRACT, '--redocly', join(CONTRACTS_DIR, 'redocly.generate.yaml'), '-o', 'a.ts'],
      dir,
    );
    const b = ots([DEFAULT_CONTRACT, '-o', 'b.ts'], dir);
    expect(a.status, a.stderr).toBe(0);
    expect(b.status, b.stderr).toBe(0);
    expect(readFileSync(join(dir, 'a.ts')).equals(readFileSync(join(dir, 'b.ts')))).toBe(true);
  });

  it('(6) canary: the strict redocly.yaml still makes openapi-typescript exit 1 on oauthCallback', () => {
    const dir = tmp('ac64-6');
    const r = ots(
      [DEFAULT_CONTRACT, '--redocly', join(CONTRACTS_DIR, 'redocly.yaml'), '-o', 'c.ts'],
      dir,
    );
    expect(r.status).toBe(1);
    expect(`${r.stdout}${r.stderr}`).toMatch(/operation-2xx-response|oauth/);
  });
});
