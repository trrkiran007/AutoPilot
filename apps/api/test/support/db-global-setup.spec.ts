// QA-I3o item 4: the `db` project's global setup refuses `BP_DB_TESTS=skip` on GitHub Actions (bp-reviewer hardening on
// PR #34), and keeps its other contracts: skip is loud and provided as skipped, anything but "skip" is not understood,
// and BP_DB_TESTS_COUNT=any is refused when CI=true. Runs in the `main` project (no Docker is needed: every case below
// returns or throws before the setup reaches Docker).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestProject } from 'vitest/node';
import setup from './db-global-setup';

const VARS = ['BP_DB_TESTS', 'BP_DB_TESTS_COUNT', 'GITHUB_ACTIONS', 'CI'] as const;

describe('QA-I3o db global setup: the skip switch and its CI guards', () => {
  const saved: Record<string, string | undefined> = {};
  const provide = vi.fn();
  const project = { provide } as unknown as TestProject;
  beforeEach(() => {
    for (const v of VARS) {
      saved[v] = process.env[v];
      delete process.env[v];
    }
    provide.mockClear();
  });
  afterEach(() => {
    for (const v of VARS) {
      if (saved[v] === undefined) delete process.env[v];
      else process.env[v] = saved[v];
    }
    vi.restoreAllMocks();
  });

  it('item 4: BP_DB_TESTS=skip with GITHUB_ACTIONS=true is refused, and nothing is provided', async () => {
    process.env.BP_DB_TESTS = 'skip';
    process.env.GITHUB_ACTIONS = 'true';
    await expect(setup(project)).rejects.toThrow(
      /BP_DB_TESTS=skip is refused when GITHUB_ACTIONS=true/,
    );
    expect(provide).not.toHaveBeenCalled();
  });

  it('item 4: the refusal also holds when CI=true is set as well (the real Actions environment)', async () => {
    process.env.BP_DB_TESTS = 'skip';
    process.env.GITHUB_ACTIONS = 'true';
    process.env.CI = 'true';
    await expect(setup(project)).rejects.toThrow(/refused when GITHUB_ACTIONS=true/);
  });

  it('item 4 (control): BP_DB_TESTS=skip outside GitHub Actions still skips, loudly, and says so to the specs', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.BP_DB_TESTS = 'skip';
    process.env.CI = 'true'; // the fresh-checkout container: CI=true, but not GitHub Actions
    await expect(setup(project)).resolves.toBeUndefined();
    expect(provide).toHaveBeenCalledWith('bpDb', expect.objectContaining({ skipped: true }));
    expect(warn.mock.calls.flat().join('\n')).toMatch(/NOT RUNNING IN THIS RUN/);
  });

  it('item 4 (control): GITHUB_ACTIONS=true without BP_DB_TESTS=skip is not refused by this guard', async () => {
    process.env.GITHUB_ACTIONS = 'true';
    process.env.BP_DB_TESTS = 'nonsense'; // reaches the "not understood" branch, before any Docker call
    await expect(setup(project)).rejects.toThrow(/not understood/);
  });

  it('a BP_DB_TESTS value other than "skip" is not understood', async () => {
    process.env.BP_DB_TESTS = 'SKIP';
    await expect(setup(project)).rejects.toThrow(
      /not understood; the only accepted value is "skip"/,
    );
  });

  it('BP_DB_TESTS_COUNT=any is refused when CI=true (a dropped db test must fail CI)', async () => {
    process.env.BP_DB_TESTS_COUNT = 'any';
    process.env.CI = 'true';
    await expect(setup(project)).rejects.toThrow(/BP_DB_TESTS_COUNT=any is refused when CI=true/);
  });
});

describe('QA-I3o item 4: the fresh-checkout container can never trip the GITHUB_ACTIONS guard', () => {
  const script = readFileSync(resolve(__dirname, '../../../../scripts/fresh-checkout.sh'), 'utf8');
  const code = script
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');
  it('control: the script is the one that passes BP_DB_TESTS=skip into its Docker-less container', () => {
    expect(code).toMatch(/-e BP_DB_TESTS=skip/);
  });
  it('scripts/fresh-checkout.sh never passes GITHUB_ACTIONS into the container (no -e, no env file)', () => {
    expect(code).not.toMatch(/GITHUB_ACTIONS/);
    expect(code).not.toMatch(/--env-file/);
  });
});
