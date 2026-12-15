// contracts:generate, contracts:check and contracts:drift (spec §2.1), the unsupported-construct check part 2
// (AC-69), and fidelity to the configuration and output the owner locked under D-3. All on scratch copies.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import YAML from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTRACT,
  DEFAULT_GENERATED_DIR,
  REPO_ROOT,
  readYaml,
  sha256,
} from '../scripts/lib/common.ts';
import { readRegister, unsupportedOrval, type Register } from '../scripts/lib/unsupported.ts';
import { check } from '../scripts/check.ts';
import { ROUND5, node, scratch } from './helpers.ts';

const tmp = (p: string): string => mkdtempSync(join(tmpdir(), `bp-contracts-${p}-`));
const PKG = join(REPO_ROOT, 'packages/contracts');

/**
 * Runs a pipeline script as the commands do: plain Node with type stripping. Vitest transforms TypeScript, which
 * rewrites function source text; orval serialises the refinement callables with toString(), so in-process runs
 * under Vitest would not be the real pipeline.
 */
function cli(script: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) {
  const r = spawnSync(process.execPath, [join(PKG, 'scripts', script), ...args], {
    cwd: opts.cwd ?? PKG,
    env: opts.env ?? process.env,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

/** Evaluates an ES module snippet under plain Node and returns its stdout. */
function nodeEval(code: string): string {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: PKG,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
}
const S = '#/components/schemas';
const register = (): Register => {
  const r = readRegister(
    readYaml(join(REPO_ROOT, 'packages/contracts/unsupported-constructs.yaml')),
    'register',
  );
  if (!r.register) throw new Error(JSON.stringify(r.findings));
  return r.register;
};

describe('D-3 lock fidelity', () => {
  it('orval.config.ts is exactly the round-2 candidate configuration, refinement source text included', () => {
    const candidate = join(
      REPO_ROOT,
      'docs/03-build-pack/evidence/arc-001-b0-round2/orval.config.candidate.mjs',
    );
    const norm = `(v) => JSON.stringify(v, (_k, x) => (typeof x === 'function' ? 'fn:' + x.toString() : x))`;
    const out = nodeEval(`
      process.env.B0_INPUT = '/SYNTHETIC/in.yaml'; process.env.B0_OUT = '/SYNTHETIC/out';
      const { orvalOptions } = await import(${JSON.stringify(pathToFileURL(join(PKG, 'orval.config.ts')).href)});
      const cand = (await import(${JSON.stringify(pathToFileURL(candidate).href)})).default;
      const norm = ${norm};
      console.log(JSON.stringify([norm(orvalOptions('/SYNTHETIC/in.yaml', '/SYNTHETIC/out')), norm(cand.b0)]));`);
    const [ours, theirs] = JSON.parse(out) as [string, string];
    expect(ours).toBe(theirs);
    // The serialised callables (orval emits Function.prototype.toString()) are the candidate's, byte for byte.
    expect(ours).toContain('callable: (v) => Object.keys(v).length >= min');
    expect(ours).toContain("callable: (v) => /\\\\/|:/.test(v) && new RegExp(src, 'i').test(v)");
  });

  it("orval's raw output on the C-2 contract is the owner's locked zod.gen.ts (sha256 c8f39bcc…626f)", () => {
    const contractSha = sha256(readFileSync(DEFAULT_CONTRACT));
    // The locked hash is for this contract; after a contract change this check has nothing to compare with.
    if (contractSha !== '749d4cd1dd5ea11d4083eee696b4882bf40f7a65defc2f989afc82f44908341d') return;
    const out = tmp('raw');
    nodeEval(`
      const { runOrval } = await import(${JSON.stringify(pathToFileURL(join(PKG, 'scripts/lib/generators.ts')).href)});
      await runOrval(${JSON.stringify(DEFAULT_CONTRACT)}, ${JSON.stringify(out)});`);
    expect(sha256(readFileSync(join(out, 'zod.gen.ts')))).toBe(
      'c8f39bcc6d46a87c27b1da91b61abc5fc13fd5d6af9d920b1fe237bc6c26626f',
    );
  });
});

describe('AC-69 part 2: unsupported-orval', () => {
  it('passes on the committed contract with the committed register', async () => {
    expect(await unsupportedOrval(readYaml(DEFAULT_CONTRACT), register())).toEqual([]);
  });

  it('fails on a construct orval reports that the register does not cover (maxProperties)', async () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo`).maxProperties = 5;
    const f = await unsupportedOrval(s.doc, register());
    expect(f.map((x) => `${x.check} ${x.where}`)).toEqual([`unsupported-orval ${S}/PageInfo`]);
    expect(f[0]?.message).toContain('`maxProperties` is not validated.');
  });

  it('fails on a registered construct at a new pointer (minProperties on another PATCH body)', async () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo`).minProperties = 1;
    const f = await unsupportedOrval(s.doc, register());
    expect(f.map((x) => `${x.check} ${x.where}`)).toEqual([`unsupported-orval ${S}/PageInfo`]);
  });

  it('fails when a register pointer no longer carries its construct (stale entry)', async () => {
    const s = scratch();
    delete node(s.doc, `${S}/TenantUpdate`).minProperties;
    const f = await unsupportedOrval(s.doc, register());
    expect(f.map((x) => `${x.check} ${x.where}`)).toEqual([`unsupported-orval ${S}/TenantUpdate`]);
    expect(f[0]?.message).toContain('stale register entry O-1');
  });

  it('lists every unregistered construct, not only the first', async () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo`).maxProperties = 5;
    node(s.doc, `${S}/Job`).maxProperties = 9;
    const f = await unsupportedOrval(s.doc, register());
    expect(f.map((x) => x.where).sort()).toEqual([`${S}/Job`, `${S}/PageInfo`]);
  });
});

describe('contracts:generate', () => {
  it('AC-2, AC-69: an invalid contract or an unregistered construct writes nothing (exit 1)', () => {
    const s = scratch();
    // An operation without an operationId (AC-1's first mutation).
    delete node(s.doc, '#/paths/~1health/get').operationId;
    s.save();
    const out = join(tmp('gen-invalid'), 'out');
    const r = cli('generate.ts', ['--input', s.input, '--out', out, '--base', 'HEAD']);
    expect(r.code).toBe(1);
    expect(existsSync(out)).toBe(false);

    // Unregistered orval construct: passes the lint gate (register copy lists the keyword) but fails part 2.
    const t = scratch();
    node(t.doc, `${S}/PageInfo`).minProperties = 1;
    t.save();
    const out2 = join(tmp('gen-unsupported'), 'out');
    const r2 = cli('generate.ts', ['--input', t.input, '--out', out2, '--base', 'HEAD']);
    expect(r2.code).toBe(1);
    expect(r2.out).toContain(`FAIL [unsupported-orval] ${S}/PageInfo`);
    expect(existsSync(out2)).toBe(false);
  });

  it('AC-64(1): the gate finishes before generation starts', () => {
    const out = join(tmp('gen-order'), 'out');
    const r = cli('generate.ts', ['--input', scratch().input, '--out', out, '--base', 'HEAD']);
    expect(r.code).toBe(0);
    const lines = r.out.split('\n');
    const i = (s: string): number => lines.findIndex((l) => l.includes(s));
    expect(i('lint gate passed')).toBeGreaterThanOrEqual(0);
    expect(i('lint gate passed')).toBeLessThan(i('unsupported-construct check passed'));
    expect(i('unsupported-construct check passed')).toBeLessThan(i('generating'));
  });

  it('AC-7: two runs give identical bytes, equal to the committed directory; stale files are deleted', () => {
    const base = tmp('gen-twice');
    cpSync(DEFAULT_GENERATED_DIR, join(base, 'a'), { recursive: true });
    writeFileSync(join(base, 'a', 'stale.ts'), 'SYNTHETIC');
    const input = scratch().input; // the committed contract, byte for byte
    for (const d of ['a', 'b'])
      expect(
        cli('generate.ts', ['--input', input, '--out', join(base, d), '--base', 'HEAD']).code,
      ).toBe(0);
    expect(readdirSync(join(base, 'a')).sort()).toEqual(readdirSync(DEFAULT_GENERATED_DIR).sort());
    for (const f of readdirSync(DEFAULT_GENERATED_DIR)) {
      const committed = readFileSync(join(DEFAULT_GENERATED_DIR, f));
      expect(readFileSync(join(base, 'a', f)).equals(committed), f).toBe(true);
      expect(readFileSync(join(base, 'b', f)).equals(committed), f).toBe(true);
    }
  });

  it('AC-8: TZ, locale and working directory do not leak into the output', () => {
    const out = join(tmp('gen-env'), 'out');
    const r = cli('generate.ts', ['--input', scratch().input, '--out', out, '--base', 'HEAD'], {
      cwd: tmpdir(),
      env: { ...process.env, TZ: 'Asia/Kolkata', LC_ALL: 'tr_TR.UTF-8', LANG: 'tr_TR.UTF-8' },
    });
    expect(r.code, r.out).toBe(0);
    for (const f of readdirSync(DEFAULT_GENERATED_DIR))
      expect(
        readFileSync(join(out, f)).equals(readFileSync(join(DEFAULT_GENERATED_DIR, f))),
        f,
      ).toBe(true);
  });

  it('AC-6: a description-only change changes the contract hash; no machine path or time in the output', () => {
    const s = scratch();
    node(s.doc, `${S}/PageInfo`).description = 'SYNTHETIC description change.';
    s.save();
    const out = join(tmp('gen-desc'), 'out');
    expect(cli('generate.ts', ['--input', s.input, '--out', out, '--base', 'HEAD']).code).toBe(0);
    const m = JSON.parse(readFileSync(join(out, 'MANIFEST.json'), 'utf8')) as {
      contract: { sha256: string };
    };
    expect(m.contract.sha256).toBe(sha256(readFileSync(s.input)));
    const text = readFileSync(join(out, 'zod.gen.ts'), 'utf8');
    expect(text).not.toMatch(/\/(private|tmp|Users|home)\//);
    expect(text).not.toMatch(/\b20\d\d-\d\d-\d\dT\d\d:/);
  });
});

describe('contracts:check and contracts:drift (AC-33 to AC-36, AC-10)', () => {
  let dir: string;
  beforeAll(() => {
    dir = tmp('check');
  });
  const copy = (name: string): string => {
    const d = join(dir, name);
    cpSync(DEFAULT_GENERATED_DIR, d, { recursive: true });
    return d;
  };

  it('the committed directory is consistent', () => {
    expect(check([])).toEqual([]);
  });

  it('AC-33: a hand-edited zod.gen.ts fails check and drift, naming the file', () => {
    const d = copy('edit');
    const f = join(d, 'zod.gen.ts');
    const text = readFileSync(f, 'utf8');
    const edited = text.replace(/\.max\((\w+)\)/, '.max($1 + 1)');
    expect(edited).not.toBe(text);
    writeFileSync(f, edited);
    expect(check(['--dir', d]).join('\n')).toContain('zod.gen.ts: sha256 differs');
    const r = cli('drift.ts', ['--input', scratch().input, '--dir', d, '--base', 'HEAD']);
    expect(r.code).toBe(1);
    expect(r.out).toContain('zod.gen.ts: bytes differ');
  });

  it('AC-34: a hand edit plus a forged manifest passes check but fails drift', () => {
    const d = copy('forged');
    const f = join(d, 'zod.gen.ts');
    const edited = readFileSync(f, 'utf8').replace(/\.max\((\w+)\)/, '.max($1 + 1)');
    writeFileSync(f, edited);
    const mPath = join(d, 'MANIFEST.json');
    const m = JSON.parse(readFileSync(mPath, 'utf8')) as { files: Record<string, string> };
    m.files['zod.gen.ts'] = sha256(edited);
    writeFileSync(mPath, JSON.stringify(m));
    expect(check(['--dir', d])).toEqual([]);
    const r = cli('drift.ts', ['--input', scratch().input, '--dir', d, '--base', 'HEAD']);
    expect(r.code).toBe(1);
    expect(r.out).toContain('zod.gen.ts: bytes differ');
  });

  it('AC-35: a deleted or an extra file fails, naming it', () => {
    const d = copy('deleted');
    spawnSync('rm', [join(d, 'operations.gen.ts')]);
    expect(check(['--dir', d]).join('\n')).toContain('operations.gen.ts: missing');
    const e = copy('extra');
    writeFileSync(join(e, 'extra.ts'), 'export {};\n');
    expect(check(['--dir', e]).join('\n')).toContain('extra.ts: extra file');
  });

  it('AC-36: a removed banner fails', () => {
    const d = copy('banner');
    const f = join(d, 'types.gen.ts');
    writeFileSync(f, readFileSync(f, 'utf8').split('\n').slice(2).join('\n'));
    expect(check(['--dir', d]).join('\n')).toContain('types.gen.ts: banner missing');
  });

  it('AC-10 and AC-39: a manifest naming another generator version, or another contract, fails check', () => {
    const d = copy('pins');
    const mPath = join(d, 'MANIFEST.json');
    const m = JSON.parse(readFileSync(mPath, 'utf8')) as { generators: string[] };
    m.generators = m.generators.map((g) => (g.startsWith('orval@') ? 'orval@8.52.0' : g));
    writeFileSync(mPath, JSON.stringify(m));
    expect(check(['--dir', d]).join('\n')).toContain('orval@8.52.0');

    const s = scratch();
    const job = node(s.doc, `${S}/Job/properties`);
    job.zextra = { type: 'string', maxLength: 10 };
    s.save();
    expect(check(['--input', s.input]).join('\n')).toContain('contract sha256');
  });

  it('the scratch contract helper never touches the working tree', () => {
    const before = sha256(readFileSync(DEFAULT_CONTRACT));
    const s = scratch();
    s.doc.info = { title: 'SYNTHETIC', version: '0' };
    s.save();
    expect(sha256(readFileSync(DEFAULT_CONTRACT))).toBe(before);
    expect(YAML.parse(readFileSync(s.input, 'utf8')).info.title).toBe('SYNTHETIC');
  });
});

describe('round 4 B-1 through contracts:generate', () => {
  it('a non-JSON request body with a $ref schema stops generation before anything is written', () => {
    const s = scratch();
    node(s.doc, '#/paths/~1auth~1otp~1start/post/requestBody/content')['text/plain'] = {
      schema: { $ref: '#/components/schemas/Error' },
    };
    s.save();
    const out = join(tmp('gen-b1'), 'out');
    const r = cli('generate.ts', ['--input', s.input, '--out', out, '--base', 'HEAD']);
    expect(r.code).toBe(1);
    expect(r.out).toContain(
      'FAIL [unsupported-static] #/paths/~1auth~1otp~1start/post/requestBody/content/text~1plain/schema',
    );
    expect(existsSync(out)).toBe(false);
  });
});

describe('round 4 nits', () => {
  it('N-1: drift says what it compares (the working-tree directory), not "the committed directory"', () => {
    const r = cli('drift.ts', ['--base', 'HEAD']);
    expect(r.code).toBe(0);
    expect(r.out).toContain(
      'contracts:drift: OK (two runs identical, identical to the generated directory in the working tree, which has no untracked or git-ignored files)',
    );
    expect(r.out).not.toContain('committed directory');
  });

  it('N-2: every test file orval.config.ts cites exists', () => {
    const text = readFileSync(join(PKG, 'orval.config.ts'), 'utf8');
    const cited = [...text.matchAll(/\btest\/[\w.-]+\.ts\b/g)].map((m) => m[0]);
    expect(cited.length).toBeGreaterThan(0);
    for (const f of cited) expect(existsSync(join(PKG, f)), f).toBe(true);
  });
});

describe('round 5 through contracts:generate: nothing is written', () => {
  it.each(['callback', 'webhook', 'pathItem', 'extensionBody', 'headerBorrow'])(
    'the reviewer repro "%s" stops generation at the gate',
    (k) => {
      const s = scratch();
      ROUND5[k]!(s.doc as Parameters<(typeof ROUND5)[string]>[0]);
      s.save();
      const out = join(tmp(`gen-r5-${k}`), 'out');
      const r = cli('generate.ts', ['--input', s.input, '--out', out, '--base', 'HEAD']);
      expect(r.code, r.out).toBe(1);
      expect(r.out).toContain('FAIL [unsupported-static]');
      expect(r.out).not.toContain('wrote 5 files');
      expect(existsSync(out)).toBe(false);
    },
  );
});

describe('final review area 1 through contracts:generate: nothing is written', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a scratch OpenAPI document, mutated freely
  const CASES: Record<string, (d: Record<string, any>) => void> = {
    a21: (d) => {
      d.components.schemas.Error['x-evil'] = { type: 'string', maxLength: 3 };
      d.components.schemas.Error.properties['x-zz'] = { $ref: `${S}/Error/x-evil` };
    },
    a15: (d) => {
      d.components.schemas.Error['x-evil'] = { type: 'string', not: { const: 'a' } };
      d.components.schemas.Error.properties['x-zz'] = { $ref: `${S}/Error/x-evil` };
    },
    a19c: (d) => {
      d.components.schemas.Error['x-r'] = {
        description: 'SYNTHETIC',
        content: { 'text/csv': { schema: { type: 'string', not: { const: 'a' } } } },
      };
      d.paths['/events'].get.responses.default = { $ref: `${S}/Error/x-r` };
    },
    propNamedEnum: (d) => {
      d['x-defs'] = { Evil: { type: 'string', not: { const: 'a' } } };
      d.components.schemas.Error.properties.enum = { $ref: '#/x-defs/Evil' };
    },
  };
  it.each(Object.keys(CASES))('the reviewer repro "%s" stops generation at the gate', (k) => {
    const s = scratch();
    CASES[k]!(s.doc);
    s.save();
    const out = join(tmp(`gen-area1-${k}`), 'out');
    const r = cli('generate.ts', ['--input', s.input, '--out', out, '--base', 'HEAD']);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('FAIL [unsupported-static]');
    expect(existsSync(out)).toBe(false);
  });
});
