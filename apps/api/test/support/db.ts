// Test-side database helpers for the `db` project. Owned by bp-qa. SYNTHETIC data only.
// No `pg` dependency: SQL goes through `docker exec psql` into the container the globalSetup started.
import { randomBytes, randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { afterEach, inject } from 'vitest';

export const db = inject('bpDb');
export const SKIPPED = db.skipped;

/** Call once at the top of every db spec: counts finished tests so teardown can assert none was dropped. */
export function countTests(): void {
  afterEach(() => {
    if (!SKIPPED) appendFileSync(db.counterFile, '.');
  });
}

export interface PsqlResult {
  status: number | null;
  stdout: string;
  stderr: string;
}
/** Run SQL as `role` (default: superuser, which bypasses RLS: for seeding and for reading the truth). */
export function psql(sql: string, role = 'postgres'): PsqlResult {
  const r = spawnSync(
    'docker',
    [
      'exec',
      '-i',
      db.container,
      'psql',
      '-X',
      '-q',
      '-At',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      role,
      '-d',
      'bp_api',
    ],
    { encoding: 'utf8', input: sql },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
export function psqlOk(sql: string, role = 'postgres'): string {
  const r = psql(sql, role);
  if (r.status !== 0) throw new Error(`psql failed (${role}): ${r.stderr}\n${sql}`);
  return r.stdout.trim();
}

/**
 * THE ONE PLACE the session-token hash is defined (ASSUMPTION, ratified by the delivery lead 2026-12-17):
 * `auth_sessions.token_hash = sha256(utf8 bytes of the cookie value)`, unsalted. BE-002a creates the real tokens and must
 * match it; bp-security reviews it. Change it here and nowhere else.
 */
export const TOKEN_HASH_SQL = (tokenLiteral: string): string =>
  `sha256(convert_to('${tokenLiteral}', 'UTF8'))`;

export interface Person {
  userId: string;
  token: string;
}
export interface TenantWorld {
  id: string;
  name: string;
  ws: string; // primary workspace
  ws2: string | null; // a second workspace in the same tenant (nobody here is a member)
  editor: Person; // active editor in ws
  approver: Person; // active approver in ws
  outsider: Person; // no membership at all
  revoked: Person; // membership in ws, revoked
  owner: Person; // live tenant_owner (workspace_id NULL): tenant-wide
  revokedOwner: Person; // tenant_owner membership, revoked
  expired: string; // token of an expired session (editor's user)
  signedOut: string; // token of a revoked session (editor's user)
}
export interface World {
  A: TenantWorld;
  B: TenantWorld;
}

/** A SYNTHETIC GSTIN (valid format) on every seeded tenant: it must never reach a caller who has no access. */
export const GSTIN = '27AAAAA0000A1Z5';
const hex = (n: number) => randomBytes(n).toString('hex');

/** Two SYNTHETIC tenants, each with a workspace, an editor, a distinct approver, an outsider, a revoked member, and sessions. */
export function seedWorld(): World {
  const sql: string[] = ['BEGIN;'];
  const mk = (label: 'A' | 'B'): TenantWorld => {
    const id = randomUUID();
    const tag = hex(4);
    const t: TenantWorld = {
      id,
      name: `CANARY-TENANT-${label}-${tag}`,
      ws: randomUUID(),
      ws2: label === 'A' ? randomUUID() : null,
      editor: { userId: randomUUID(), token: `SYN-${label}-editor-${hex(24)}` },
      approver: { userId: randomUUID(), token: `SYN-${label}-approver-${hex(24)}` },
      outsider: { userId: randomUUID(), token: `SYN-${label}-outsider-${hex(24)}` },
      revoked: { userId: randomUUID(), token: `SYN-${label}-revoked-${hex(24)}` },
      owner: { userId: randomUUID(), token: `SYN-${label}-owner-${hex(24)}` },
      revokedOwner: { userId: randomUUID(), token: `SYN-${label}-revowner-${hex(24)}` },
      expired: `SYN-${label}-expired-${hex(24)}`,
      signedOut: `SYN-${label}-signedout-${hex(24)}`,
    };
    sql.push(`INSERT INTO tenants (id, name, gstin) VALUES ('${id}', '${t.name}', '${GSTIN}');`);
    const wsIns = (wid: string, n: number) =>
      sql.push(
        `INSERT INTO workspaces (id, tenant_id, name, slug) VALUES ('${wid}', '${id}', 'SYNTHETIC ws ${label}${n}', 'syn-${tag}-${label.toLowerCase()}${n}');`,
      );
    wsIns(t.ws, 1);
    if (t.ws2) wsIns(t.ws2, 2);
    for (const [role, p] of [
      ['editor', t.editor],
      ['approver', t.approver],
      ['viewer', t.outsider],
      ['editor', t.revoked],
      ['tenant_owner', t.owner],
      ['tenant_owner', t.revokedOwner],
    ] as const) {
      sql.push(
        `INSERT INTO users (id, email_hash, email_ciphertext, display_name) VALUES ('${p.userId}', decode('${hex(32)}', 'hex'), '\\x00', 'SYNTHETIC ${label} ${p.token.slice(6, 14)}');`,
      );
      if (p === t.outsider) continue; // a user of the tenant with no membership
      sql.push(
        `INSERT INTO memberships (tenant_id, user_id, workspace_id, role, revoked_at) VALUES ('${id}', '${p.userId}', ${role === 'tenant_owner' ? 'NULL' : `'${t.ws}'`}, '${role}', ${p === t.revoked || p === t.revokedOwner ? 'now()' : 'NULL'});`,
      );
    }
    const session = (
      userId: string,
      token: string,
      extra: string,
      created = 'now()',
      expires = "now() + interval '1 hour'",
    ) =>
      sql.push(
        `INSERT INTO auth_sessions (tenant_id, user_id, token_hash, csrf_hash, created_at, expires_at${extra ? ', revoked_at' : ''}) VALUES ('${id}', '${userId}', ${TOKEN_HASH_SQL(token)}, sha256('\\x00'::bytea), ${created}, ${expires}${extra ? `, ${extra}` : ''});`,
      );
    for (const p of [t.editor, t.approver, t.outsider, t.revoked, t.owner, t.revokedOwner])
      session(p.userId, p.token, '');
    session(
      t.editor.userId,
      t.expired,
      '',
      "now() - interval '2 hours'",
      "now() - interval '1 hour'",
    );
    session(t.editor.userId, t.signedOut, 'now()');
    return t;
  };
  const A = mk('A');
  const B = mk('B');
  sql.push('COMMIT;');
  psqlOk(sql.join('\n'));
  return { A, B };
}

/** Add a live session (any token string) for an existing user of a tenant. */
export function addSession(tenantId: string, userId: string, token: string): void {
  psqlOk(
    `INSERT INTO auth_sessions (tenant_id, user_id, token_hash, csrf_hash, expires_at) VALUES ('${tenantId}', '${userId}', ${TOKEN_HASH_SQL(token)}, sha256('\\x00'::bytea), now() + interval '1 hour');`,
  );
}
