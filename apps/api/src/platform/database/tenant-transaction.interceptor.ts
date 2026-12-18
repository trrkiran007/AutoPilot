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
import { correlationIdOf } from '../contract/correlation';
import { RELEASE, writeRecord } from '../contract/telemetry';
import { PG_POOL } from './pool.token';
import { PUBLIC_ROUTE_METADATA } from './public.decorator';
import {
  TenantContextIntegrityError,
  BINDING_SQL,
  verifyBinding,
  runInRequestContext,
  type RequestContext,
} from './request-context';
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
 * Any error rolls back. The setting is transaction-local, and the connection is wiped (DISCARD ALL) before it is
 * released, so a pooled connection carries no tenant to the next request.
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
    const correlationId = correlationIdOf(context.switchToHttp().getRequest<Req>());
    return defer(() => this.run(token, next, res, correlationId));
  }

  private async run(
    token: string | null,
    next: CallHandler,
    res: Res,
    correlationId: string,
  ): Promise<unknown> {
    // Without a token nothing touches the database.
    if (token === null) throw new UnauthenticatedError();
    // No pool is a deployment fault, not a client error: the generic 500, never a default tenant.
    if (!this.pool) throw new Error('DATABASE_URL is not configured');
    const client = await this.pool.connect();
    let broken = false;
    let ctx: RequestContext | undefined;
    // While checked out nothing else listens to the client: an 'error' event (backend terminated, idle-in-transaction
    // timeout, lost network) would be an uncaught exception that kills the process for every tenant. Record only THAT it
    // happened (never the message: it can hold SQL, tenant data or the connection string); the request then fails with
    // the generic 500 and the connection is destroyed, never returned to the pool.
    const onClientError = (): void => {
      if (!broken)
        writeRecord({
          event: 'db.client_error',
          level: 'error',
          correlation_id: correlationId,
          release: RELEASE,
        });
      broken = true;
      if (ctx) ctx.broken = true;
    };
    client.on('error', onClientError);
    try {
      await client.query('BEGIN');
      const found = await client.query<{ session_id: string; tenant_id: string; user_id: string }>(
        'SELECT session_id, tenant_id, user_id FROM resolve_session($1::bytea)',
        [hashSessionToken(token)],
      );
      const session = found.rows[0];
      if (!session) throw new UnauthenticatedError();
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [session.tenant_id]);
      // Record the transaction this tenant is bound in; every later check must see the same one.
      const txn = (await client.query<{ txn: string }>(BINDING_SQL)).rows[0]?.txn;
      if (!txn) throw new TenantContextIntegrityError();
      const bound: RequestContext = {
        tenantId: session.tenant_id,
        userId: session.user_id,
        sessionId: session.session_id,
        txn,
        client,
        headers: new Map(),
        closed: false,
        poisoned: false,
        broken,
      };
      ctx = bound;
      const result = await runInRequestContext(bound, () =>
        firstValueFrom(next.handle(), { defaultValue: undefined }),
      );
      // Check (b), last line of defence: a handler that swallowed a refusal, or changed the tenant in a way no per-query
      // check saw, cannot commit.
      if (bound.poisoned || broken) throw new TenantContextIntegrityError();
      // Close the gate FIRST: a query a handler left unawaited can no longer enter between this check and COMMIT.
      bound.closed = true;
      await verifyBinding(bound);
      await client.query('COMMIT');
      // Only now, committed: the headers the handler asked for (for example ETag).
      for (const [name, value] of bound.headers) res.setHeader(name, value);
      return result;
    } catch (e) {
      // A dead connection cannot roll back (the server already ended the transaction): do not wait on it.
      if (!broken) {
        try {
          await client.query('ROLLBACK');
        } catch {
          broken = true; // the connection is in an unknown state: destroy it rather than return it to the pool
        }
      }
      throw e;
    } finally {
      // Close the context BEFORE the connection goes back to the pool: late work from this request must throw.
      if (ctx) ctx.closed = true;
      // Check (d): wipe everything the session can carry to the next tenant (settings, SET ROLE, temp tables, advisory
      // locks, LISTEN, prepared statements) before the connection returns to the pool. DISCARD ALL, not RESET ALL:
      // RESET ALL clears settings only. If the reset fails the connection's state is unknown: destroy it.
      if (!broken) {
        try {
          await client.query('DISCARD ALL');
        } catch {
          broken = true;
        }
      }
      client.release(broken);
      // Safe on every path: pg-pool's release re-attaches its own idle 'error' listener on EVERY release, healthy or
      // destroyed (pg-pool 3.14 `_release`, before `_remove`), so a late socket error on a destroyed client goes to
      // `pool.on('error')` and never becomes uncaught.
      client.removeListener('error', onClientError);
    }
  }
}
