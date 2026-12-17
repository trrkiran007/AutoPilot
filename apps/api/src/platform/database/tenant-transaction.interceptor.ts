import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { defer, firstValueFrom, type Observable } from 'rxjs';
import type pg from 'pg';
import { UnauthenticatedError } from '../contract/errors';
import { PG_POOL } from './pool.token';
import { PUBLIC_ROUTE_METADATA } from './public.decorator';
import { runInRequestContext, type RequestContext } from './request-context';
import { hashSessionToken, sessionTokenFrom } from './session';

interface Req {
  headers: Record<string, string | string[] | undefined>;
}
interface Res {
  setHeader(name: string, value: string): void;
}

/**
 * Every request that is not marked public runs in ONE transaction with the tenant set for that transaction only
 * (CLAUDE.md §4.7, ADR-0003 §4):
 *
 *   BEGIN; resolve_session(sha256(token)); set_config('app.tenant_id', <the session's tenant>, true); handler; COMMIT
 *
 * The tenant comes only from the session row, never from a header, query or body. A missing, empty, unknown, expired or
 * revoked token is 401 `unauthenticated` (the same answer for each; nothing about the token is returned or logged).
 * Any error rolls back. The setting is transaction-local, so a pooled connection carries no tenant to the next request.
 */
@Injectable()
export class TenantTransactionInterceptor implements NestInterceptor {
  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool | null,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    if (this.reflector.get<boolean | undefined>(PUBLIC_ROUTE_METADATA, context.getHandler()))
      return next.handle();
    const token = sessionTokenFrom(context.switchToHttp().getRequest<Req>().headers.cookie);
    const res = context.switchToHttp().getResponse<Res>();
    return defer(() => this.run(token, next, res));
  }

  private async run(token: string | null, next: CallHandler, res: Res): Promise<unknown> {
    // Without a token nothing touches the database.
    if (token === null) throw new UnauthenticatedError();
    // No pool is a deployment fault, not a client error: the generic 500, never a default tenant.
    if (!this.pool) throw new Error('DATABASE_URL is not configured');
    const client = await this.pool.connect();
    let broken = false;
    let ctx: RequestContext | undefined;
    try {
      await client.query('BEGIN');
      const found = await client.query<{ session_id: string; tenant_id: string; user_id: string }>(
        'SELECT session_id, tenant_id, user_id FROM resolve_session($1::bytea)',
        [hashSessionToken(token)],
      );
      const session = found.rows[0];
      if (!session) throw new UnauthenticatedError();
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [session.tenant_id]);
      const bound: RequestContext = {
        tenantId: session.tenant_id,
        userId: session.user_id,
        sessionId: session.session_id,
        client,
        headers: new Map(),
        closed: false,
      };
      ctx = bound;
      const result = await runInRequestContext(bound, () =>
        firstValueFrom(next.handle(), { defaultValue: undefined }),
      );
      await client.query('COMMIT');
      // Only now, committed: the headers the handler asked for (for example ETag).
      for (const [name, value] of bound.headers) res.setHeader(name, value);
      return result;
    } catch (e) {
      try {
        await client.query('ROLLBACK');
      } catch {
        broken = true; // the connection is in an unknown state: destroy it rather than return it to the pool
      }
      throw e;
    } finally {
      // Close the context BEFORE the connection goes back to the pool: late work from this request must throw.
      if (ctx) ctx.closed = true;
      client.release(broken);
    }
  }
}
