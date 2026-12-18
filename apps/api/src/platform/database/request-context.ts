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

/**
 * Check (b): the transaction's `app.tenant_id` is still the request's tenant. Fully qualified and compared here, in
 * the application, so the comparison cannot be redirected by a changed search_path. A mismatch, an unreadable value
 * or a failing check poisons the context and fails closed.
 */
export async function assertTenantBound(ctx: RequestContext): Promise<void> {
  let current: string | null | undefined;
  try {
    const r = await ctx.client.query<{ t: string | null }>(
      extended("SELECT pg_catalog.current_setting('app.tenant_id', true) AS t", []),
    );
    current = r.rows[0]?.t;
  } catch {
    ctx.poisoned = true;
    throw new TenantContextIntegrityError();
  }
  if (current !== ctx.tenantId) {
    ctx.poisoned = true;
    throw new TenantContextIntegrityError();
  }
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
   * check (b) runs; if it fails the request is poisoned and cannot commit.
   */
  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>> {
    const ctx = this.ctx;
    if (ctx.poisoned) throw new TenantContextIntegrityError();
    const result = await ctx.client.query<R>(extended(text, values ?? []));
    await assertTenantBound(ctx);
    return result;
  }
}
