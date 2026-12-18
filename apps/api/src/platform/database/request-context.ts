import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryConfig, QueryResult, QueryResultRow } from 'pg';

/**
 * Extended-protocol query config. `queryMode` is honoured by pg 8.x at runtime (forces Parse/Bind/Execute even with
 * no values) but is missing from the installed @types/pg, hence the one cast.
 */
const extended = (text: string, values: unknown[]): QueryConfig =>
  ({ text, values, queryMode: 'extended' }) as QueryConfig;

/** What one authenticated request carries: the session's identity and the one transaction its queries run in. */
export interface RequestContext {
  readonly tenantId: string;
  readonly userId: string;
  readonly sessionId: string;
  /** The transaction the tenant was bound in (backend pid and `transaction_timestamp()`; no xid is assigned); a different one means it was ended or restarted. */
  readonly txn: string;
  readonly client: PoolClient;
  /** Response headers a handler asked for; applied only after COMMIT, so a failed request never carries them. */
  readonly headers: Map<string, string>;
  /**
   * Set (in `finally`, before the connection is released) when the request's transaction is over. From then on the
   * context hands out nothing: work that outlives the response must never use a connection that may now serve
   * another tenant.
   */
  closed: boolean;
  /**
   * Set when the tenant check found `app.tenant_id` changed (or could not be read). From then on every query throws and
   * the interceptor rolls back instead of COMMIT, even if the handler swallowed the error (ADR-0003 §4).
   */
  poisoned: boolean;
  /**
   * Set when the connection itself failed (the client emitted `error`: backend terminated, idle-in-transaction timeout,
   * network loss). The connection is dead: every later query throws at once, the request cannot commit, and the
   * connection is destroyed on release instead of returned to the pool.
   */
  broken: boolean;
}

/**
 * Thrown when the transaction no longer carries the request's tenant. The message is fixed on purpose: it names no
 * tenant and no SQL, so nothing sensitive reaches a log or a response. Not an HttpException, so it maps to the
 * contract's generic 500 `internal_error` envelope.
 */
export class TenantContextIntegrityError extends Error {
  constructor() {
    super('Tenant context integrity check failed');
    this.name = 'TenantContextIntegrityError';
  }
}

/** What the check reads: the setting and the id of the transaction the statement ran in. */
export interface TenantBinding {
  readonly tenant: string | null | undefined;
  readonly txn: string | null | undefined;
}

/** SQL for the binding read. `txn` identifies the transaction without assigning an xid (a read-only request stays xid-free, writes no commit WAL record and works on a hot standby): the backend pid plus `transaction_timestamp()` as epoch seconds (timezone-proof), which is fixed for the whole transaction and differs for any later transaction on the same backend. */
export const BINDING_SQL =
  "SELECT pg_catalog.current_setting('app.tenant_id', true) AS tenant, (pg_catalog.pg_backend_pid()::pg_catalog.text || ':' || pg_catalog.date_part('epoch', pg_catalog.transaction_timestamp())::pg_catalog.text) AS txn";

/**
 * Read the binding on `client` and compare it with the request's tenant and bind-time transaction id. Fully
 * qualified and compared here, in the application, so a changed search_path cannot redirect the comparison. A
 * different tenant, a different transaction (the request's transaction ended or was restarted), an unreadable value
 * or a failing check poisons the context and fails closed.
 */
export async function verifyBinding(ctx: RequestContext): Promise<void> {
  let seen: TenantBinding | undefined;
  try {
    seen = (await ctx.client.query<TenantBinding>(extended(BINDING_SQL, []))).rows[0];
  } catch {
    ctx.poisoned = true;
    throw new TenantContextIntegrityError();
  }
  if (seen?.tenant !== ctx.tenantId || seen.txn !== ctx.txn) {
    ctx.poisoned = true;
    throw new TenantContextIntegrityError();
  }
}

/** Check (b) for one query. After the request's transaction is over it refuses instead (N1: never touch a released connection). */
export async function assertTenantBound(ctx: RequestContext): Promise<void> {
  if (ctx.closed || ctx.broken) throw new TenantContextIntegrityError();
  await verifyBinding(ctx);
}

// SQL PREPARE and SAVEPOINT/RELEASE are refused on purpose: a savepoint can be rolled back to a point where a tenant
// switch is undone or hidden, and routes have no use for them until SEC-BIND binds the tenant at the database.
const SKIPPED_BEFORE_KEYWORD = /[\s;]/;
/** Keywords that end, restart or nest the request's transaction, or run code that might. */
const TRANSACTION_CONTROL = new Set([
  'BEGIN',
  'START',
  'COMMIT',
  'END',
  'ABORT',
  'ROLLBACK',
  'SAVEPOINT',
  'RELEASE',
  'PREPARE',
  'DO',
  'CALL',
]);

/**
 * True when the statement starts with a transaction-control keyword. Defence in depth, NOT the control: the control is
 * the transaction-id comparison in `verifyBinding`, which poisons the request. This refusal exists because a check
 * after the fact cannot un-commit, so the statement must not reach the server at all.
 *
 * It looks only at the first keyword, after skipping what PostgreSQL itself skips there: whitespace, empty statements
 * (`;`), `-- line` comments and `/* nested *\/` comments. So case, whitespace, comments and a leading `;` do not hide
 * it. It fails closed: an unterminated comment is refused. A second statement cannot follow, because the extended
 * protocol rejects multi-statement strings. Anything it does not recognise is left to the server and to the check.
 */
export function isTransactionControl(text: string): boolean {
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i]!;
    if (SKIPPED_BEFORE_KEYWORD.test(c)) i++;
    else if (c === '-' && text[i + 1] === '-') {
      const nl = text.indexOf('\n', i);
      i = nl === -1 ? n : nl + 1;
    } else if (c === '/' && text[i + 1] === '*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (text[i] === '/' && text[i + 1] === '*') {
          depth++;
          i += 2;
        } else if (text[i] === '*' && text[i + 1] === '/') {
          depth--;
          i += 2;
        } else i++;
      }
      if (depth > 0) return true; // unterminated comment: refuse
    } else break;
  }
  const m = /^[A-Za-z]+/.exec(text.slice(i, i + 32));
  return m !== null && TRANSACTION_CONTROL.has(m[0].toUpperCase());
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Run `fn` with `ctx` as the current request context (used by the transaction interceptor only). */
export const runInRequestContext = <T>(ctx: RequestContext, fn: () => T): T => storage.run(ctx, fn);

/**
 * The only way repositories reach the database. Every query goes through the request's transaction, which has already
 * done `SET LOCAL app.tenant_id` (ADR-0003 §4). Outside a request transaction there is no client to hand out: the
 * accessors throw, so a repository can never run a tenant query on a connection with no tenant context.
 */
@Injectable()
export class RequestDb {
  private get ctx(): RequestContext {
    const ctx = storage.getStore();
    if (!ctx) throw new Error('No request transaction: tenant-scoped queries need a bound session');
    if (ctx.closed)
      throw new Error('The request transaction has ended: its connection is released');
    return ctx;
  }
  get tenantId(): string {
    return this.ctx.tenantId;
  }
  get userId(): string {
    return this.ctx.userId;
  }
  /** Ask for a response header; it is sent only if the request commits. */
  setResponseHeader(name: string, value: string): void {
    this.ctx.headers.set(name, value);
  }
  /** A header the request has asked for so far (not yet sent), or undefined. */
  responseHeader(name: string): string | undefined {
    return this.ctx.headers.get(name);
  }
  /**
   * Run one statement in the request's transaction. Every call uses the extended protocol (Parse/Bind/Execute), even
   * with no values: PostgreSQL itself then refuses a string holding more than one statement ("cannot insert multiple
   * commands into a prepared statement"), so no parsing of SQL text is involved. After each statement the tenant
   * check (b) runs (tenant and transaction id); if it fails the request is poisoned and cannot commit.
   */
  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>> {
    const ctx = this.ctx;
    if (ctx.poisoned || ctx.broken) throw new TenantContextIntegrityError();
    // Refused before it reaches the server (see isTransactionControl); the transaction-identity check below is the backstop.
    if (isTransactionControl(text)) {
      ctx.poisoned = true;
      throw new TenantContextIntegrityError();
    }
    const result = await ctx.client.query<R>(extended(text, values ?? []));
    await assertTenantBound(ctx);
    return result;
  }
}
