// Vitest globalSetup for the `db` project (BE-004 QA part, QA-002a first part). Owned by bp-qa.
//
// Starts ONE throwaway Postgres container named `bp-api-qa-<pid>` (the db suite uses `bp-b15-<pid>`, so the names cannot
// collide), applies db/migrations exactly as db/tests/run.sh does, and hands the connection to the specs with `provide`.
// It stops only that container, by exact name.
//
// Never skips silently (delivery-lead ruling): Docker missing => the project FAILS, unless BP_DB_TESTS=skip is set
// explicitly, in which case one loud line is printed. Nothing in the `verify` job sets that variable, and the skip is
// refused outright when GITHUB_ACTIONS=true (QA-I3o).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { TestProject } from 'vitest/node';

export interface BpDb {
  skipped: boolean;
  container: string;
  /** Connection string for the application under test: the app-role login `bp_test_app` (member of brandpilot_app). */
  url: string;
  /** Each db spec appends one byte per finished test here; teardown compares the total with EXPECTED_DB_TESTS. */
  counterFile: string;
}
declare module 'vitest' {
  export interface ProvidedContext {
    bpDb: BpDb;
  }
}

/** Number of tests in test/isolation (152: 71 + 6 repository L2 + 21 RLS write paths + 45 of BE-004b + 9 of BE-004c) and test/idempotency (42: BE-007 QA part 41 + F2 from QA-I3o). A dropped or silently skipped test fails the run (checked in teardown). */
export const EXPECTED_DB_TESTS = 194;
export const DB_NAME = 'bp_api';

const REPO = resolve(__dirname, '../../../..');
const DBDIR = join(REPO, 'db');

function pinnedImage(): string {
  if (process.env.BP_PG_IMAGE) return process.env.BP_PG_IMAGE;
  const ci = readFileSync(join(REPO, '.github/workflows/ci.yml'), 'utf8');
  const m = /^\s*BP_PG_IMAGE:\s*(\S+)/m.exec(ci);
  if (!m) throw new Error('BP_PG_IMAGE is not set and not found in .github/workflows/ci.yml');
  return m[1]!;
}

function docker(args: string[], input?: string) {
  return spawnSync('docker', args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
}
function must(r: ReturnType<typeof docker>, what: string): string {
  if (r.status !== 0) throw new Error(`db setup step failed: ${what}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

export default async function setup(project: TestProject): Promise<(() => void) | void> {
  if (process.env.BP_DB_TESTS_COUNT === 'any' && process.env.CI === 'true') {
    throw new Error(
      'BP_DB_TESTS_COUNT=any is refused when CI=true: a dropped or filtered db test must fail CI',
    );
  }
  const skipValue = process.env.BP_DB_TESTS;
  // QA-I3o item 4 (bp-reviewer hardening on PR #34): GitHub Actions' own jobs have Docker and must run the db tests. The
  // fresh-checkout container (no Docker, CI=true) is not GitHub Actions, so it can still skip, loudly.
  if (skipValue === 'skip' && process.env.GITHUB_ACTIONS === 'true') {
    throw new Error(
      'BP_DB_TESTS=skip is refused when GITHUB_ACTIONS=true: a CI job must run the database-backed tests, not skip them',
    );
  }
  if (skipValue === 'skip') {
    console.warn(
      '\n!!! BP_DB_TESTS=skip: the DATABASE-BACKED ISOLATION TESTS (apps/api/test/isolation) ARE NOT RUNNING IN THIS RUN !!!\n',
    );
    project.provide('bpDb', { skipped: true, container: '', url: '', counterFile: '' });
    return;
  }
  if (skipValue)
    throw new Error(
      `BP_DB_TESTS=${skipValue} is not understood; the only accepted value is "skip"`,
    );

  const probe = docker(['info']);
  if (probe.status !== 0) {
    throw new Error(
      'Docker is not available, so the database-backed isolation tests cannot run. Start Docker, or set BP_DB_TESTS=skip ' +
        '(never in CI) to skip them loudly.',
    );
  }
  const image = pinnedImage();
  if (docker(['image', 'inspect', image]).status !== 0)
    must(docker(['pull', image]), `docker pull ${image}`);

  const name = `bp-api-qa-${process.pid}`;
  let started = false;
  const stop = () => {
    if (started) docker(['stop', '-t', '2', name]); // exact name, our own container only
    started = false;
  };
  try {
    must(
      docker([
        'run',
        '-d',
        '--rm',
        '--name',
        name,
        '-p',
        '127.0.0.1::5432',
        '-e',
        'POSTGRES_HOST_AUTH_METHOD=trust',
        '-e',
        'POSTGRES_PASSWORD=unused',
        '-v',
        `${DBDIR}:/work/db:ro`,
        image,
        '-c',
        'fsync=off',
        '-c',
        'synchronous_commit=off',
        '-c',
        'full_page_writes=off',
        '-c',
        'max_connections=200',
        // Statement log: used by exactly one assertion (no SESSION-scoped tenant setting), see tenancy spec T5.
        '-c',
        'log_statement=all',
        '-c',
        'log_line_prefix=%p %u ',
      ]),
      'docker run',
    );
    started = true;

    let ready = false;
    for (let i = 0; i < 120 && !ready; i++) {
      const logs = docker(['logs', name]);
      ready =
        /PostgreSQL init process complete/.test(`${logs.stdout}${logs.stderr}`) &&
        docker(['exec', name, 'pg_isready', '-q', '-U', 'postgres']).status === 0;
      if (!ready) await new Promise((r) => setTimeout(r, 500));
    }
    if (!ready) throw new Error('postgres was not ready within 60 s');

    const psql = (role: string, db: string, ...a: string[]) =>
      docker([
        'exec',
        '-i',
        name,
        'psql',
        '-X',
        '-q',
        '-v',
        'ON_ERROR_STOP=1',
        '-v',
        'VERBOSITY=verbose',
        '-U',
        role,
        '-d',
        db,
        ...a,
      ]);
    const MIG = '/work/db/migrations';
    const T = '/work/db/tests/lib';
    must(psql('postgres', 'postgres', '-f', `${T}/00_cluster_roles.sql`), '00_cluster_roles');
    must(
      psql('postgres', 'postgres', '-c', `CREATE DATABASE ${DB_NAME} OWNER brandpilot_migrator`),
      'create database',
    );
    must(
      psql(
        'postgres',
        DB_NAME,
        '-c',
        'CREATE EXTENSION IF NOT EXISTS vector',
        '-c',
        'GRANT CREATE ON SCHEMA public TO brandpilot_lookup',
      ),
      'prerequisites',
    );
    must(psql('brandpilot_migrator', DB_NAME, '-f', `${MIG}/0001_baseline.sql`), '0001_baseline');
    must(
      psql('postgres', DB_NAME, '-f', `${MIG}/0001a_rollback_audit.up.sql`),
      '0001a_rollback_audit',
    );
    must(
      psql(
        'postgres',
        DB_NAME,
        '-c',
        'REVOKE CREATE ON SCHEMA public FROM brandpilot_lookup',
        '-f',
        `${T}/10_helpers.sql`,
      ),
      '10_helpers',
    );
    psql('postgres', DB_NAME, '-c', 'SELECT bp_test.helpers_to_workers(false)'); // as the db suite does before 0002
    must(psql('brandpilot_migrator', DB_NAME, '-f', `${MIG}/0002_schema_b15.up.sql`), '0002 up');
    must(
      psql('brandpilot_migrator', DB_NAME, '-f', `${MIG}/0002_schema_b15.validate.sql`),
      '0002 validate',
    );

    const portLine = must(docker(['port', name, '5432/tcp']), 'docker port')
      .trim()
      .split('\n')[0]!;
    const port = /:(\d+)$/.exec(portLine)?.[1];
    if (!port) throw new Error(`cannot read the published port from "${portLine}"`);

    const dir = mkdtempSync(join(tmpdir(), 'bp-api-qa-'));
    const counterFile = join(dir, 'ran');
    writeFileSync(counterFile, '');
    project.provide('bpDb', {
      skipped: false,
      container: name,
      url: `postgres://bp_test_app@127.0.0.1:${port}/${DB_NAME}`,
      counterFile,
    });

    return () => {
      stop();
      const ran = existsSync(counterFile) ? statSync(counterFile).size : 0;
      rmSync(dir, { recursive: true, force: true });
      const lifted = process.env.BP_DB_TESTS_COUNT === 'any';
      if (lifted && process.env.CI === 'true') {
        throw new Error(
          'BP_DB_TESTS_COUNT=any is refused when CI=true: a dropped or filtered db test must fail CI',
        );
      }
      if (!lifted && ran !== EXPECTED_DB_TESTS) {
        throw new Error(
          `the db project finished ${ran} tests but ${EXPECTED_DB_TESTS} are expected (a dropped, filtered or skipped test is a failure; ` +
            'BP_DB_TESTS_COUNT=any lifts this for a local filtered run)',
        );
      }
    };
  } catch (e) {
    stop();
    throw e;
  }
}
