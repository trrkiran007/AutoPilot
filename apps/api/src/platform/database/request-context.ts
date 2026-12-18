import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';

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
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>> {
    return this.ctx.client.query<R>(text, values);
  }
}
