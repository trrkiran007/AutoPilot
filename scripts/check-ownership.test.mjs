// Unit cases for scripts/check-ownership.mjs (Vitest, D-015). Synthetic data only.
import { describe, expect, it } from 'vitest';
import { check, loadOwnership, ownersOf, parseBody, unmatched } from './check-ownership.mjs';

const MAP = loadOwnership(`
'apps/worker/': bp-integrations
'apps/*/test/': bp-qa
'apps/api/src/platform/': bp-backend
'apps/api/src/modules/content/': bp-backend
'apps/web/src/features/home/': bp-frontend-content
'apps/web/src/App.tsx': bp-frontend-platform
'apps/*/src/**/*.spec.ts': bp-qa
'apps/*/src/**/*.spec.tsx': bp-qa
'apps/api/package.json': bp-backend
'package.json': bp-devops
'.claude/agents/': owner
'docs/v1.2/': delivery-lead
'pnpm-lock.yaml': bp-devops
'db/tests/': bp-qa
'docs/04-delivery/STATUS.md': delivery-lead
`);

describe('one owner per path (spec 2.14)', () => {
  it.each([
    ["'a': {owner: bp-x, also: [bp-y]}", 'also'],
    ["'a': [bp-x, bp-y]", 'single owner'],
    ["'a': 'bp-x, bp-y'", 'more than one owner'],
    ["'a': 'bp-x bp-y'", 'more than one owner'],
    ["'a': {owner: bp-x, extra: 1}", 'unknown field'],
  ])('rejects %s', (yaml, why) => {
    expect(() => loadOwnership(yaml)).toThrow(new RegExp(`'a'.*${why}.*2\\.14`));
  });
  it('accepts the object form with a single owner', () =>
    expect(loadOwnership("'a': {owner: bp-x}")[0].owners).toEqual(['bp-x']));
});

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
  it('db/tests has one owner', () => expect(ownersOf(MAP, 'db/tests/a.sql')).toEqual(['bp-qa']));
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

describe('file keys are not directories; dotted directories are directories', () => {
  it('a file key does not match as a directory prefix (X4)', () => {
    expect(ownersOf(MAP, 'apps/api/src/platform/evil.spec.ts/index.ts')).toEqual(['bp-backend']);
    expect(ownersOf(MAP, 'apps/api/package.json/x')).toBeNull();
  });
  it('dotted directories (X3)', () => {
    expect(ownersOf(MAP, '.claude/agents/bp-qa.md')).toEqual(['owner']);
    expect(ownersOf(MAP, 'docs/v1.2/a/b.md')).toEqual(['delivery-lead']);
  });
  it('the error for an unmapped path says the map change must merge first (X5)', () =>
    expect(
      check({ map: MAP, body: 'Owner agent: bp-devops', changed: ['nowhere/x'] }).failures[0],
    ).toContain('the map change must merge first, in its own PR'));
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
    expect(run('Owner agent: bp-devops', ['nowhere/x']).failures[0]).toContain(
      'matches no ownership key',
    ));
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
