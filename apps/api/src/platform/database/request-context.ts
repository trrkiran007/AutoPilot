import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';

/** What one authenticated request carries: the session's identity and the one transaction its queries run in. */
export interface RequestContext {
  readonly tenantId: string;
  readonly userId: string;
  readonly sessionId: string;
  readonly client: PoolClient;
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
    return ctx;
  }
  get tenantId(): string {
    return this.ctx.tenantId;
  }
  get userId(): string {
    return this.ctx.userId;
  }
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>> {
    return this.ctx.client.query<R>(text, values);
  }
}
