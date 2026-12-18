// Static repository ACs: AC-10 (pins), AC-38 (CI job), AC-47 (docs), AC-48 (no application API), AC-49 (dependencies),
// AC-58 (toolchain job exists), AC-59 (TS6 proofs present), AC-62 (ownership map vs CLAUDE.md §3), AC-63 (QA first).
// These read committed files only; mutations of them run in drift.test.ts on a scratch clone.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { GENERATED, REPO } from './support/repo';
import { sh } from './support/run';
import { bindingViolations, handlersOf } from './support/ac48';
import type { J } from './support/contract';

const read = (p: string) => readFileSync(join(REPO, p), 'utf8');
const json = (p: string): J => JSON.parse(read(p));
const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const PINS: Record<string, string> = {
  orval: '8.53.0',
  'openapi-typescript': '7.13.0',
  'openapi-fetch': '0.17.0',
  zod: '4.6.7',
  '@redocly/cli': '2.91.0',
  prettier: '3.10.2',
};

describe('AC-10 versions are pinned', () => {
  it('AC-10: every generator, formatter and runtime package of §2.2 has an exact pin in packages/contracts/package.json (prettier may be at the root)', () => {
    const pkg = json('packages/contracts/package.json');
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    const root = json('package.json');
    for (const [name, v] of Object.entries(PINS)) {
      const found =
        all[name] ?? (name === 'prettier' ? { ...root.devDependencies }[name] : undefined);
      expect(found, `${name} is declared`).toBeDefined();
      expect(found, `${name} is an exact version (no ^ ~ * range, tag or URL)`).toMatch(EXACT);
      expect(found, `${name} pinned at the spec's version`).toBe(v);
    }
  });

  it('AC-10: the MANIFEST lists the same name@version pairs as the pins', () => {
    const text = readFileSync(join(GENERATED, 'MANIFEST.json'), 'utf8');
    for (const [name, v] of Object.entries(PINS)) {
      if (['openapi-fetch', 'zod'].includes(name)) continue; // runtime packages are not generators
      expect(text, `${name}@${v}`).toMatch(
        new RegExp(`${name.replace('/', '\\/')}[^\\n]{0,8}${v.replace(/\./g, '\\.')}`),
      );
    }
  });

  it('AC-49: production dependencies: zod and openapi-fetch are the only new runtime packages; no generator is a production dependency', () => {
    const pkg = json('packages/contracts/package.json');
    expect(Object.keys(pkg.dependencies ?? {}).sort()).toEqual(['openapi-fetch', 'zod']);
    for (const p of [
      'package.json',
      'apps/api/package.json',
      'apps/web/package.json',
      'apps/worker/package.json',
      'packages/contracts/package.json',
    ]) {
      const deps = Object.keys(json(p).dependencies ?? {});
      for (const bad of [
        'orval',
        'openapi-typescript',
        '@redocly/cli',
        'ajv',
        'ajv-formats',
        'recheck',
        'yaml',
      ])
        expect(deps.includes(bad), `${bad} must not be a production dependency of ${p}`).toBe(
          false,
        );
    }
  });
});

describe('AC-38 CI contract job exists and is required', () => {
  const wf = YAML.parse(read('.github/workflows/ci.yml'));
  it('AC-38: runs on pull_request and push to main', () => {
    const on = wf.on ?? (wf as J)['true'];
    expect(Object.keys(on)).toEqual(expect.arrayContaining(['pull_request', 'push']));
    expect(on.push.branches).toContain('main');
  });
  it('AC-38: the `contracts` job runs install, contracts:lint, contracts:check, contracts:drift, in that order, with no continue-on-error', () => {
    const job = wf.jobs.contracts;
    expect(job, 'job `contracts`').toBeDefined();
    const runs: string[] = (job.steps as J[]).map((s) => (s.run ?? '') as string);
    const idx = (needle: string, from = 0) =>
      runs.findIndex((r, i) => i >= from && r.includes(needle));
    const a = idx('pnpm install --frozen-lockfile');
    const b = idx('contracts:lint', a + 1);
    const c = idx('contracts:check', b + 1);
    const d = idx('contracts:drift', c + 1);
    expect(
      [a, b, c, d].every((x) => x >= 0),
      `order ${[a, b, c, d]}`,
    ).toBe(true);
    for (const s of job.steps as J[]) expect(s['continue-on-error']).not.toBe(true);
    expect(job['continue-on-error']).not.toBe(true);
  });
  it('AC-38: every action in the workflow is pinned to a full commit SHA', () => {
    const uses: string[] = [];
    for (const job of Object.values<J>(wf.jobs))
      for (const s of job.steps ?? []) if (s.uses) uses.push(s.uses);
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(u, u).toMatch(/@[0-9a-f]{40}$/);
  });
  it('AC-51 (static; assumption A-9): the contracts job compares two generations and the committed directory byte for byte', () => {
    if (!wf.jobs?.contracts)
      throw new Error('MISSING OUTPUT: the CI workflow has no `contracts` job yet');
    const text = JSON.stringify(wf.jobs.contracts);
    const generates = (text.match(/contracts:generate/g) ?? []).length;
    expect(
      generates >= 2 || /diff -r|cmp /.test(text),
      'two generate runs or a byte comparison step',
    ).toBe(true);
  });
  it('AC-58 (static): a `toolchain` job exists and the other jobs need it; scripts/verify-toolchain.mjs exists', () => {
    expect(wf.jobs.toolchain, 'job `toolchain`').toBeDefined();
    for (const [name, job] of Object.entries<J>(wf.jobs))
      if (name !== 'toolchain')
        expect([job.needs].flat(), `${name} needs toolchain`).toContain('toolchain');
    expect(existsSync(join(REPO, 'scripts/verify-toolchain.mjs'))).toBe(true);
  });
});

describe('AC-47 documented', () => {
  const cmds = ['contracts:lint', 'contracts:generate', 'contracts:check', 'contracts:drift'];
  it('AC-47: packages/contracts/README.md lists the four commands', () => {
    const t = read('packages/contracts/README.md');
    for (const c of cmds) expect(t, c).toContain(c);
    expect(t).not.toMatch(/Empty on purpose/);
  });
  it('AC-47: the root package.json has the four scripts, each delegating to packages/contracts', () => {
    const s = json('package.json').scripts;
    for (const c of cmds) expect(s[c], c).toBeTruthy();
    for (const c of cmds) expect(s[c]).toMatch(/contracts/);
  });
  it('AC-47: CLAUDE.md §6 lists the four commands (the PR proposes the lines; the delivery lead applies them)', () => {
    const t = read('CLAUDE.md');
    const sec6 = t.slice(t.indexOf('## 6. Commands'), t.indexOf('## 7.'));
    for (const c of cmds) expect(sec6, `CLAUDE.md §6 mentions ${c}`).toContain(c);
  });
});

describe('AC-48 no application API', () => {
  // Amended by bp-qa for BE-004 (SPRINT-PLAYBOOK §2.1 step 4). The original asserted that apps/api/src has no controller other
  // than health and no modules/ directory. Its intent (spec §3.8, risk CP-R11): the contract-pipeline PRs (ARC-001) smuggle in
  // no application code, and the boundary layer does not grow into an application framework. That is a sequencing rule that
  // ended when feature stories began; an absence check can never pass again. The guarantee that remains meaningful is
  // structural, and is asserted here: (1) every controller route is bound to a real contract operation through B3's
  // @ContractOperation, and (2) apps/api/src/modules contains only the module directories CLAUDE.md §3 assigns to a seat.
  const apiSrc = join(REPO, 'apps/api/src');
  const walk = (d: string): string[] =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
    );
  it('AC-48 (a)(b): every route handler under apps/api/src is bound by exactly one @ContractOperation to a contract operationId, and no operationId is bound twice anywhere (QA-I3o: repo-wide, comments stripped, any file name, per handler)', () => {
    const operationIds = new Set(
      [
        ...read('docs/03-build-pack/contracts/openapi.yaml').matchAll(
          /^\s*operationId:\s*(\S+)\s*$/gm,
        ),
      ].map((m) => m[1]!),
    );
    expect(operationIds.size).toBeGreaterThan(100);
    const files = walk(apiSrc)
      .filter((f) => /\.ts$/.test(f) && !/\.(spec|test)\.ts$/.test(f) && !/\.d\.ts$/.test(f))
      .map((f) => ({ path: f.slice(REPO.length + 1), src: readFileSync(f, 'utf8') }));
    expect(
      files.flatMap((f) => handlersOf(f.src)).length,
      'health is a route handler, so at least one exists',
    ).toBeGreaterThan(0);
    expect(bindingViolations(files, operationIds)).toEqual([]);
  });
  it('AC-48: apps/api/src/modules holds only the module directories that CLAUDE.md §3 assigns to a seat', () => {
    const allowed = new Set<string>();
    for (const m of read('CLAUDE.md').matchAll(/apps\/api\/src\/modules\/\{([^}]+)\}/g))
      for (const n of m[1]!.split(',')) allowed.add(n.trim());
    expect(allowed.size, 'CLAUDE.md §3 names the module directories').toBeGreaterThan(10);
    const dir = join(apiSrc, 'modules');
    const present = existsSync(dir)
      ? readdirSync(dir, { withFileTypes: true }).map((e) =>
          e.isDirectory() ? e.name : `${e.name} (a file)`,
        )
      : [];
    expect(present.filter((n) => !allowed.has(n))).toEqual([]);
  });
  it('AC-48: apps/web/src gains no feature or screen', () => {
    const web = join(REPO, 'apps/web/src');
    expect(existsSync(join(web, 'features'))).toBe(false);
    expect(existsSync(join(web, 'screens'))).toBe(false);
    expect(existsSync(join(web, 'pages'))).toBe(false);
  });
});

describe('AC-59 TypeScript 6 compatibility proof is in the repo (static)', () => {
  it('AC-59: the three proofs of §2.12 exist', () => {
    const files = sh('git', ['ls-files', 'packages/contracts', 'tests'], {
      cwd: REPO,
    }).stdout.split('\n');
    // Round 3: the TS5 proof is identified by what it IS, not by a filename pattern: a tracked script in
    // packages/contracts/scripts that names TypeScript 5.9.3, and a tracked isolated install (own package.json pinning
    // typescript exactly 5.9.3 and its own lockfile) that is not a workspace package.
    const script = files.find((f) => /^packages\/contracts\/scripts\/proof-ts5\.ts$/.test(f));
    expect(script, 'packages/contracts/scripts/proof-ts5.ts is tracked').toBeTruthy();
    expect(readFileSync(join(REPO, script!), 'utf8')).toContain('5.9.3');
    const iso = files.filter((f) =>
      /^packages\/contracts\/proofs\/ts5\/(package\.json|pnpm-lock\.yaml)$/.test(f),
    );
    expect(iso.sort(), 'the isolated TypeScript 5 install and its own lockfile').toEqual([
      'packages/contracts/proofs/ts5/package.json',
      'packages/contracts/proofs/ts5/pnpm-lock.yaml',
    ]);
    const isoPkg = JSON.parse(
      readFileSync(join(REPO, 'packages/contracts/proofs/ts5/package.json'), 'utf8'),
    );
    expect(isoPkg.dependencies.typescript, 'pinned exactly').toBe('5.9.3');
    expect(
      readFileSync(join(REPO, 'packages/contracts/proofs/ts5/pnpm-lock.yaml'), 'utf8'),
    ).toContain('5.9.3');
    const ws = readFileSync(join(REPO, 'pnpm-workspace.yaml'), 'utf8');
    expect(ws, 'the isolated install is not matched by a workspace glob').not.toMatch(/proofs/);
    expect(
      files.some((f) => /\.test-d\.ts$/.test(f) && /packages\/contracts/.test(f)),
      'expectTypeOf tests in packages/contracts',
    ).toBe(true);
    expect(
      files.some((f) => /client.*\.test\.ts$/.test(f) && /packages\/contracts/.test(f)),
      'runtime client tests against a mocked fetch',
    ).toBe(true);
  });
});

describe('AC-59 (behaviour) the TypeScript 5 proof runs and reports byte-identical output', () => {
  it('AC-59: running the proof script exits 0, reports TypeScript 5.9.3 and 6.0.3, and says the outputs are byte-identical (needs the registry or a warm pnpm store)', () => {
    const r = sh('node', ['scripts/proof-ts5.ts'], { cwd: join(REPO, 'packages/contracts') });
    const out = `${r.stdout}${r.stderr}`;
    expect(r.status, out.slice(0, 600)).toBe(0);
    expect(out).toContain('5.9.3');
    expect(out).toContain('6.0.3');
    expect(out).toMatch(/byte-identical/);
  }, 240_000);
});

// ---------------------------------------------------------------------------------------------------------------
// AC-62: ownership.yaml must agree with CLAUDE.md §3. ASSUMPTION A-10: ownership.yaml is either a mapping glob -> owner
// or a list of { glob | path | pattern, owner | agent } entries (§2.14 does not fix the schema).
// ---------------------------------------------------------------------------------------------------------------
// AC-62 (extended, owner ruling): EVERY §3 row is read, whatever its owner (`bp-*`, `owner` or `delivery-lead`). A row counts
// when its first cell holds at least one backticked path (text before it, as in "Root configuration: `package.json`", is
// fine); a row with no backticked path in its first cell ("Cross-area writes") is skipped. Backticked text inside a
// parenthetical remark in the first cell is a comment, not a path (for example "(except `STATUS.md`, above)"). The owner
// is the FIRST backticked token of the owner cell that is an owner name, so "whoever changes a `package.json` they own ...
// otherwise `bp-devops`" is `bp-devops`. A path row with no owner name gets the owner NO_OWNER and is reported.
export const NO_OWNER = '<no owner name in the owner cell>';
const OWNER_NAME = /^(bp-[a-z-]+|owner|delivery-lead)$/;
export function parseClaudeSection3(md: string): { glob: string; owner: string }[] {
  const start = md.indexOf('## 3.');
  const sec = md.slice(start, md.indexOf('## 4.', start));
  const rows: { glob: string; owner: string }[] = [];
  const expand = (s: string): string[] => {
    const m = /^(.*)\{([^{}]+)\}(.*)$/.exec(s);
    return m ? m[2]!.split(',').flatMap((x) => expand(`${m[1]}${x.trim()}${m[3]}`)) : [s];
  };
  for (const line of sec.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 4) continue;
    const pathCell = (cells[1] ?? '').replace(/\([^()]*\)/g, ' ');
    const globs = [...pathCell.matchAll(/`([^`]+)`/g)]
      .map((m) => m[1]!)
      .filter((g) => /[/.]/.test(g));
    if (globs.length === 0) continue; // not a path row (header, separator, "Cross-area writes")
    const owner =
      [...(cells[2] ?? '').matchAll(/`([^`]+)`/g)]
        .map((m) => m[1]!)
        .find((t) => OWNER_NAME.test(t)) ?? NO_OWNER;
    for (const g of globs)
      for (const e of expand(g))
        rows.push({ glob: e.replace(/\/\*\*?$/, '').replace(/\/$/, ''), owner });
  }
  return rows;
}
export function readOwnership(y: unknown): { glob: string; owner: string }[] {
  const norm = (g: string) => g.replace(/\/\*\*?$/, '').replace(/\/$/, '');
  if (Array.isArray(y))
    return (y as J[]).map((e) => ({
      glob: norm(String(e.glob ?? e.path ?? e.pattern)),
      owner: String(e.owner ?? e.agent),
    }));
  const m = ((y as J)?.ownership ?? (y as J)?.paths ?? y) as J;
  if (Array.isArray(m)) return readOwnership(m);
  return Object.entries(m ?? {}).map(([k, v]) => ({
    glob: norm(k),
    owner: String(typeof v === 'object' && v ? ((v as J).owner ?? (v as J).agent) : v),
  }));
}
export function ownershipDisagreements(md: string, y: unknown): string[] {
  const claude = parseClaudeSection3(md);
  const own = readOwnership(y);
  const out: string[] = [];
  for (const r of claude) {
    const prior = claude.find((c) => c.glob === r.glob);
    if (prior && prior.owner !== r.owner)
      out.push(`${r.glob}: CLAUDE.md §3 names two owners (${prior.owner}, ${r.owner})`);
    const m = own.find((o) => o.glob === r.glob);
    if (!m) out.push(`${r.glob}: in CLAUDE.md §3 (${r.owner}) but not in ownership.yaml`);
    else if (m.owner !== r.owner)
      out.push(`${r.glob}: CLAUDE.md says ${r.owner}, ownership.yaml says ${m.owner}`);
  }
  // the other direction: a key in ownership.yaml that no §3 row gives
  for (const o of own)
    if (!claude.some((c) => c.glob === o.glob))
      out.push(`${o.glob}: in ownership.yaml (${o.owner}) but no CLAUDE.md §3 row`);
  return out;
}

describe('AC-62 one-writer enforcement: ownership.yaml agrees with CLAUDE.md §3', () => {
  const md = read('CLAUDE.md');
  it('AC-62: the parser reads CLAUDE.md §3 (sanity: known rows)', () => {
    const rows = parseClaudeSection3(md);
    expect(rows).toContainEqual({ glob: 'apps/api/src/modules/tenancy', owner: 'bp-backend' });
    expect(rows).toContainEqual({ glob: 'tests', owner: 'bp-qa' });
    expect(rows).toContainEqual({ glob: 'infra', owner: 'bp-devops' });
  });
  it('AC-62: .github/ownership.yaml exists and has no disagreement with CLAUDE.md §3', () => {
    const f = join(REPO, '.github/ownership.yaml');
    expect(existsSync(f), '.github/ownership.yaml exists').toBe(true);
    expect(ownershipDisagreements(md, YAML.parse(readFileSync(f, 'utf8')))).toEqual([]);
  });
  it('AC-62 (mut): the comparison itself reports an owner change and a missing row', () => {
    const y = { 'apps/api/src/modules/tenancy': 'bp-backend', tests: 'bp-qa' };
    expect(ownershipDisagreements(md, y).length).toBeGreaterThan(0); // many rows missing
    const rows = parseClaudeSection3(md);
    const full = Object.fromEntries(rows.map((r) => [r.glob, r.owner]));
    expect(ownershipDisagreements(md, full)).toEqual([]);
    expect(ownershipDisagreements(md, { ...full, tests: 'bp-backend' })).toEqual([
      expect.stringContaining('tests: CLAUDE.md says bp-qa'),
    ]);
    const { tests: _drop, ...without } = full; // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(ownershipDisagreements(md, without)).toEqual([
      expect.stringContaining('tests: in CLAUDE.md'),
    ]);
  });
  // ---- extended AC-62 (owner ruling): every row, both directions, and the negatives. Synthetic §3, independent of the repo.
  const FIX = [
    '## 3. Repository layout and ownership',
    '| Path | Owner agent |',
    '|---|---|',
    '| `src/a/` (comment with `ignored.ts`) | `bp-backend` |',
    '| `src/{b,c}/`, `d.json` | `bp-qa` writes; `bp-backend` proposes |',
    '| Root configuration: `package.json`, `.nvmrc` | `bp-devops` |',
    '| `pnpm-lock.yaml` | whoever changes a `package.json` they own, in the same PR; otherwise `bp-devops` |',
    '| `docs/STATUS.md` | `delivery-lead` (the main session) |',
    '| `CLAUDE.md`, `.claude/agents/` | `owner` (the human) |',
    '| `x/**/*.spec.{ts,tsx}` (tests beside code) | `bp-qa` |',
    '| Cross-area writes | only with a `Handoff:` line |',
    '## 4. Rules',
  ].join('\n');
  const FIX_YAML = {
    'src/a': 'bp-backend',
    'src/b': 'bp-qa',
    'src/c': 'bp-qa',
    'd.json': 'bp-qa',
    'package.json': 'bp-devops',
    '.nvmrc': 'bp-devops',
    'pnpm-lock.yaml': 'bp-devops',
    'docs/STATUS.md': 'delivery-lead',
    'CLAUDE.md': 'owner',
    '.claude/agents': 'owner',
    'x/**/*.spec.ts': 'bp-qa',
    'x/**/*.spec.tsx': 'bp-qa',
  };
  it('AC-62 (parser): every row is read, whatever its owner; owner is the first owner-name token; comments and non-path rows are skipped', () => {
    const rows = parseClaudeSection3(FIX);
    expect(Object.fromEntries(rows.map((r) => [r.glob, r.owner]))).toEqual(FIX_YAML);
    expect(rows).toContainEqual({ glob: 'pnpm-lock.yaml', owner: 'bp-devops' }); // not `package.json`
    expect(rows).toContainEqual({ glob: 'docs/STATUS.md', owner: 'delivery-lead' });
    expect(rows).toContainEqual({ glob: 'CLAUDE.md', owner: 'owner' });
    expect(rows.map((r) => r.glob)).not.toContain('ignored.ts');
    expect(rows.map((r) => r.glob).join()).not.toMatch(/Cross-area|Handoff/);
    expect(ownershipDisagreements(FIX, FIX_YAML)).toEqual([]);
  });
  it('AC-62 (real §3): rows owned by owner and delivery-lead, if present in CLAUDE.md, are read (not only bp-*)', () => {
    const rows = parseClaudeSection3(md);
    expect(rows.length, 'rows parsed from the real §3').toBeGreaterThan(10);
    expect(rows.filter((r) => r.owner === NO_OWNER).map((r) => r.glob)).toEqual([]);
    const sec = md.slice(md.indexOf('## 3.'), md.indexOf('## 4.'));
    // once the owner's `owner` / `delivery-lead` rows are in §3, the parser must return them
    if (/\|\s*`(owner|delivery-lead)`/.test(sec))
      expect(rows.some((r) => r.owner === 'owner' || r.owner === 'delivery-lead')).toBe(true);
  });
  it('AC-62 (neg): a §3 row missing from the yaml is reported', () => {
    const y: Record<string, string> = { ...FIX_YAML };
    delete y['d.json'];
    expect(ownershipDisagreements(FIX, y)).toEqual([
      'd.json: in CLAUDE.md §3 (bp-qa) but not in ownership.yaml',
    ]);
  });
  it('AC-62 (neg): a different owner is reported', () => {
    expect(ownershipDisagreements(FIX, { ...FIX_YAML, 'src/a': 'bp-qa' })).toEqual([
      'src/a: CLAUDE.md says bp-backend, ownership.yaml says bp-qa',
    ]);
  });
  it('AC-62 (neg): a yaml key with no §3 row is reported', () => {
    expect(ownershipDisagreements(FIX, { ...FIX_YAML, 'extra/dir': 'bp-qa' })).toEqual([
      'extra/dir: in ownership.yaml (bp-qa) but no CLAUDE.md §3 row',
    ]);
  });
  it('AC-62 (neg): rows owned by `owner` and `delivery-lead` are enforced, in both directions', () => {
    expect(ownershipDisagreements(FIX, { ...FIX_YAML, 'CLAUDE.md': 'bp-devops' })).toEqual([
      'CLAUDE.md: CLAUDE.md says owner, ownership.yaml says bp-devops',
    ]);
    expect(ownershipDisagreements(FIX, { ...FIX_YAML, 'docs/STATUS.md': 'owner' })).toEqual([
      'docs/STATUS.md: CLAUDE.md says delivery-lead, ownership.yaml says owner',
    ]);
    const { 'CLAUDE.md': _c, ...noClaude } = FIX_YAML; // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(ownershipDisagreements(FIX, noClaude)).toEqual([
      'CLAUDE.md: in CLAUDE.md §3 (owner) but not in ownership.yaml',
    ]);
    expect(ownershipDisagreements(FIX, { ...FIX_YAML, 'docs/extra.md': 'delivery-lead' })).toEqual([
      'docs/extra.md: in ownership.yaml (delivery-lead) but no CLAUDE.md §3 row',
    ]);
  });
  it('AC-62 (neg): the pnpm-lock.yaml row is bp-devops, so `bp-qa` there is reported', () => {
    expect(ownershipDisagreements(FIX, { ...FIX_YAML, 'pnpm-lock.yaml': 'bp-qa' })).toEqual([
      'pnpm-lock.yaml: CLAUDE.md says bp-devops, ownership.yaml says bp-qa',
    ]);
  });
  it('AC-62: the yaml co-owner form {owner, also} compares its primary owner', () => {
    expect(
      ownershipDisagreements(FIX, {
        ...FIX_YAML,
        'src/a': { owner: 'bp-backend', also: ['bp-qa'] },
      }),
    ).toEqual([]);
    expect(
      ownershipDisagreements(FIX, {
        ...FIX_YAML,
        'src/a': { owner: 'bp-qa', also: ['bp-backend'] },
      }),
    ).toEqual(['src/a: CLAUDE.md says bp-backend, ownership.yaml says bp-qa']);
  });
});

describe('AC-63 QA independence is visible', () => {
  it('AC-63: the first commit that touches tests/contracts is an ancestor of the first commit that touches packages/contracts/src', () => {
    const first = (p: string) =>
      sh('git', ['log', '--reverse', '--format=%H', '--', p], { cwd: REPO })
        .stdout.split('\n')
        .find(Boolean);
    const qa = first('tests/contracts');
    const impl = first('packages/contracts/src');
    expect(qa, 'a commit touching tests/contracts').toBeTruthy();
    expect(
      impl,
      'a commit touching packages/contracts/src (the implementation) exists',
    ).toBeTruthy();
    const anc = sh('git', ['merge-base', '--is-ancestor', qa!, impl!], { cwd: REPO });
    expect(anc.status, `QA commit ${qa} must precede implementation commit ${impl}`).toBe(0);
  });
});

// QA-I3o item 6: the four known gaps of the static AC-48 check (spec §3.8, "Known limitations"), each proven on synthetic
// sources, independently of the repo. The same four are also proven against the real test in a throwaway worktree (PR body).
describe('AC-48 static check closes its four known gaps (synthetic sources)', () => {
  const IDS = new Set(['getTenant', 'listWorkspaces', 'getHealth']);
  const ctl = (body: string) =>
    `import { Controller, Get, Post } from '@nestjs/common';\n@Controller('x')\nexport class C {\n${body}\n}\n`;
  const check = (files: Record<string, string>) =>
    bindingViolations(
      Object.entries(files).map(([path, src]) => ({ path, src })),
      IDS,
    );

  it('control: a correctly bound handler passes, and a bound handler in another file with another name passes', () => {
    const ok = ctl("@Get()\n@ContractOperation('getTenant')\nasync a() {}");
    expect(check({ 'a.controller.ts': ok })).toEqual([]);
    expect(
      check({ 'a.ts': ok, 'b.ts': ctl("@Get() @ContractOperation('getHealth') b() {}") }),
    ).toEqual([]);
  });
  it('gap 1: the same operationId bound in two different files is refused', () => {
    const one = ctl("@Get()\n@ContractOperation('getTenant')\na() {}");
    const v = check({ 'a.controller.ts': one, 'b.controller.ts': one });
    expect(v).toHaveLength(1);
    expect(v[0]).toMatch(
      /getTenant is bound 2 times: a\.controller\.ts:\d+, b\.controller\.ts:\d+/,
    );
  });
  it('gap 2: a binding inside a line comment, a block comment, a string or a template literal does not count', () => {
    for (const fake of [
      "// @ContractOperation('listWorkspaces')",
      "/* @ContractOperation('listWorkspaces') */",
      "/**\n * @ContractOperation('listWorkspaces')\n */",
      'const s = "@ContractOperation(\'listWorkspaces\')";',
      "const s = '@ContractOperation(\\'listWorkspaces\\')';",
      "const s = `@ContractOperation('listWorkspaces') ${1 + 1}`;",
    ]) {
      const v = check({ 'a.controller.ts': ctl(`${fake}\n@Get()\nunbound() {}`) });
      expect(v, fake).toEqual([
        expect.stringMatching(/a route handler \(@Get\) with no @ContractOperation/),
      ]);
    }
  });
  it('gap 2 (control): a commented-out route decorator is not a route, and a real binding after a comment still counts', () => {
    expect(
      check({
        'a.ts': ctl("// @Post()\n@Get() // the real one\n@ContractOperation('getTenant') a() {}"),
      }),
    ).toEqual([]);
  });
  it('gap 3: a route in a file that is not named *.controller.ts is checked by the repo test (the scan covers every non-spec .ts)', () => {
    const v = check({ 'routes.ts': ctl('@Get()\nunbound() {}') });
    expect(v).toEqual([
      expect.stringMatching(/^routes\.ts:\d+: a route handler \(@Get\) with no @ContractOperation/),
    ]);
  });
  it('gap 4: two @ContractOperation on one handler cannot offset an unbound handler in the same file', () => {
    const src = ctl(
      "@Get()\n@ContractOperation('getTenant')\n@ContractOperation('listWorkspaces')\ndouble() {}\n@Post()\nunbound() {}",
    );
    const v = check({ 'a.controller.ts': src });
    expect(v).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/a route handler with 2 @ContractOperation decorators/),
        expect.stringMatching(/a route handler \(@Post\) with no @ContractOperation/),
      ]),
    );
  });
  it('an id that is not in openapi.yaml, and a binding on a declaration with no route decorator, are refused', () => {
    expect(check({ 'a.ts': ctl("@Get()\n@ContractOperation('nope')\na() {}") })).toEqual([
      expect.stringMatching(/nope is not a contract operationId/),
    ]);
    expect(check({ 'a.ts': ctl("@ContractOperation('getTenant')\na() {}") })).toEqual([
      expect.stringMatching(/no route decorator/),
    ]);
  });
  it('parameter decorators are not handlers', () => {
    expect(
      check({
        'a.ts': ctl(
          "@Get(':id')\n@ContractOperation('getTenant')\na(@Param('id') id: string, @Query() q: Q) {}",
        ),
      }),
    ).toEqual([]);
  });
});
