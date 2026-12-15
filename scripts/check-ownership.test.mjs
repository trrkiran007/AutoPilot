// Unit cases for scripts/check-ownership.mjs (Vitest, D-015). Synthetic data only.
import { describe, expect, it } from 'vitest';
import { check, loadOwnership, ownersOf, parseBody, unmatched } from './check-ownership.mjs';

const MAP = loadOwnership(`
'apps/worker': bp-integrations
'apps/*/test': bp-qa
'apps/api/src/platform': bp-backend
'apps/api/src/modules/content': bp-backend
'apps/web/src/features/home': bp-frontend-content
'apps/web/src/App.tsx': bp-frontend-platform
'apps/*/src/**/*.spec.ts': bp-qa
'apps/*/src/**/*.spec.tsx': bp-qa
'apps/api/package.json': bp-backend
'package.json': bp-devops
'pnpm-lock.yaml': bp-devops
'db/tests': {owner: bp-architect, also: [bp-qa]}
'docs/04-delivery/STATUS.md': delivery-lead
`);

describe('specificity', () => {
  it('apps/*/test beats apps/worker for a worker test file (N1)', () => {
    expect(ownersOf(MAP, 'apps/worker/test/a.spec.ts')).toEqual(['bp-qa']);
    expect(ownersOf(MAP, 'apps/worker/src/a.ts')).toEqual(['bp-integrations']);
  });
  it('a file key and a directory key', () => {
    expect(ownersOf(MAP, 'apps/api/package.json')).toEqual(['bp-backend']);
    expect(ownersOf(MAP, 'apps/api/src/platform/x.ts')).toEqual(['bp-backend']);
    expect(ownersOf(MAP, 'apps/api/src/main.ts')).toBeNull();
  });
  it('co-owners', () => expect(ownersOf(MAP, 'db/tests/a.sql')).toEqual(['bp-architect', 'bp-qa']));
});

describe('spec files beat every area row (owner ruling in #23)', () => {
  it.each([
    ['apps/api/src/platform/contract/x.spec.ts', 'bp-qa'],
    ['apps/api/src/modules/content/a/b.spec.ts', 'bp-qa'],
    ['apps/api/src/health.controller.spec.ts', 'bp-qa'],
    ['apps/web/src/App.spec.tsx', 'bp-qa'],
    ['apps/web/src/features/home/a.spec.tsx', 'bp-qa'],
    ['apps/api/src/platform/contract/x.ts', 'bp-backend'],
    ['apps/web/src/App.tsx', 'bp-frontend-platform'],
  ])('%s -> %s', (path, owner) => expect(ownersOf(MAP, path)).toEqual([owner]));
});

describe('check', () => {
  const run = (body, changed) => check({ map: MAP, body, changed });
  it('fails a cross-area write, names the file and its owner', () => {
    const r = run('Owner agent: bp-frontend-platform', ['apps/api/src/platform/x.ts']);
    expect(r.failures[0]).toContain('apps/api/src/platform/x.ts');
    expect(r.failures[0]).toContain('bp-backend');
  });
  it('a Handoff line allows it and is printed', () => {
    const r = run(
      'Owner agent: bp-frontend-platform\nHandoff: apps/api/src/platform/x.ts from bp-backend — reason',
      ['apps/api/src/platform/x.ts'],
    );
    expect(r.failures).toEqual([]);
    expect(r.notes.join('\n')).toContain('allowed by');
  });
  it('a Handoff from the wrong owner does not allow it', () => {
    const r = run('Owner agent: bp-ux\nHandoff: apps/api/src/platform/x.ts from bp-qa — r', [
      'apps/api/src/platform/x.ts',
    ]);
    expect(r.failures.length).toBe(1);
  });
  it('a path matching no key fails', () =>
    expect(run('Owner agent: bp-devops', ['nowhere/x']).failures[0]).toContain('matches no glob'));
  it('Owner agent must be the first non-empty line (N4)', () => {
    expect(run('hello\nOwner agent: bp-devops', ['package.json']).failures.length).toBe(1);
    expect(run('\n\nOwner agent: bp-devops', ['package.json']).failures).toEqual([]);
  });
  it('lockfile: allowed with an owned package.json, otherwise needs its owner', () => {
    expect(
      run('Owner agent: bp-backend', ['apps/api/package.json', 'pnpm-lock.yaml']).failures,
    ).toEqual([]);
    expect(run('Owner agent: bp-backend', ['pnpm-lock.yaml']).failures.length).toBe(1);
  });
  it('owner is accepted as an Owner agent value', () =>
    expect(run('Owner agent: owner', ['package.json']).failures[0]).toContain('bp-devops'));
  it('non-bp owners work', () =>
    expect(run('Owner agent: delivery-lead', ['docs/04-delivery/STATUS.md']).failures).toEqual([]));
});

describe('parseBody and completeness', () => {
  it('parses handoffs with an em dash, en dash or hyphens', () => {
    expect(
      parseBody('Owner agent: bp-x\nHandoff: a/b from bp-y — r\nHandoff: c from bp-z -- r2')
        .handoffs.length,
    ).toBe(2);
  });
  it('unmatched lists paths no key covers', () =>
    expect(unmatched(MAP, ['package.json', 'README.md'])).toEqual(['README.md']));
});
