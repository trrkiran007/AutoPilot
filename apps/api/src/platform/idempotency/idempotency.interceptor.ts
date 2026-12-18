import {
  Injectable,
  Inject,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { concatMap, defer, mergeMap, of, type Observable } from 'rxjs';
import { ContractRegistry, IdempotencyConflictError, successStatusOf } from '../contract';
import { ResponseContractViolation } from '../contract/errors';
import type { OperationSpec } from '../contract/operations';
import { RequestDb } from '../database';
import { IDEMPOTENCY_CONFIG, type IdempotencyConfig } from './config';
import { requestFingerprint } from './fingerprint';

const KEY_HEADER = 'idempotency-key';
export const REPLAYED_HEADER = 'Idempotent-Replayed';
const LOCK_NOT_AVAILABLE = '55P03';

interface Req {
  method: string;
  url: string;
  originalUrl?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

type Claim = { kind: 'original'; id: string } | { kind: 'replay'; body: unknown };

interface StoredRow {
  request_hash: Buffer;
  response_status: number | null;
  response_body: unknown;
  resource_ref: string | null;
}

/** The operations the CONTRACT says take an Idempotency-Key (never a hand-kept list). */
function declaresKey(op: OperationSpec): boolean {
  return op.parameters.some((p) => p.in === 'header' && p.name.toLowerCase() === KEY_HEADER);
}

/**
 * `Idempotency-Key` (contract conventions; NFR-IDEM-02; architect rulings 1 to 7). It runs INSIDE the request's tenant
 * transaction and AFTER the contract boundary, so the key and body it sees are already validated (a missing or malformed
 * key is the boundary's 422) and every row it touches is under the tenant's RLS.
 *
 *   claim:  INSERT ... ON CONFLICT DO NOTHING on (tenant, user, key). A duplicate of a request still running blocks on
 *           that uncommitted row (up to the lock timeout), then sees either the committed record (replay, or a mismatch)
 *           or, if the first request rolled back, no record, and runs itself.
 *   finish: the 2xx status, body and Location are written to the claimed row in the same transaction. Any error rolls
 *           the whole transaction back, so a 4xx or 5xx leaves no record and the key is free.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly registry: ContractRegistry,
    private readonly db: RequestDb,
    @Inject(IDEMPOTENCY_CONFIG) private readonly config: IdempotencyConfig,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const handler = context.getHandler();
    const op = this.registry.operationFor(handler);
    // An operation that does not declare the key ignores one that is sent (ruling 6).
    if (!op || !declaresKey(op)) return next.handle();
    const req = context.switchToHttp().getRequest<Req>();
    const key = req.headers[KEY_HEADER];
    // Declared but optional and absent: nothing to protect. (A required key is refused by the boundary before this.)
    if (typeof key !== 'string') return next.handle();
    const status = successStatusOf(handler, req.method);
    const path = (req.originalUrl ?? req.url).split('?', 1)[0]!;
    const hash = requestFingerprint(req.method, path, req.body);

    return defer(() => this.claim(key, req.method, path, hash, status)).pipe(
      mergeMap((claim) =>
        claim.kind === 'replay'
          ? of(claim.body)
          : next.handle().pipe(
              concatMap(async (body) => {
                await this.finish(claim.id, status, body);
                return body;
              }),
            ),
      ),
    );
  }

  private async claim(
    key: string,
    method: string,
    path: string,
    hash: Buffer,
    status: number,
  ): Promise<Claim> {
    const tenant = this.db.tenantId;
    const principal = this.db.userId; // ruling 1
    const waits = await this.db.query<{ prev: string }>(
      "SELECT current_setting('lock_timeout') AS prev, set_config('lock_timeout', $1, true)",
      [`${this.config.lockTimeoutMs}ms`],
    );
    const prev = waits.rows[0]!.prev;
    let claimed: string | undefined;
    try {
      // A record past its 24 hours is as good as absent: clear it so the key can be used again.
      await this.db.query(
        'DELETE FROM idempotency_keys WHERE tenant_id = $1 AND principal_id = $2 AND key = $3 AND expires_at <= now()',
        [tenant, principal, key],
      );
      const inserted = await this.db.query<{ id: string }>(
        `INSERT INTO idempotency_keys (tenant_id, principal_id, key, method, route, request_hash)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (tenant_id, principal_id, key) DO NOTHING
         RETURNING id`,
        [tenant, principal, key, method.toUpperCase(), path, hash],
      );
      claimed = inserted.rows[0]?.id;
    } catch (e) {
      // Ruling 3: the first request is still running past the wait. The transaction is aborted; the client may retry.
      if ((e as { code?: unknown }).code === LOCK_NOT_AVAILABLE)
        throw new IdempotencyConflictError(true);
      throw e;
    }
    await this.db.query("SELECT set_config('lock_timeout', $1, true)", [prev]);
    if (claimed) return { kind: 'original', id: claimed };

    const found = await this.db.query<StoredRow>(
      `SELECT request_hash, response_status, response_body, resource_ref FROM idempotency_keys
       WHERE tenant_id = $1 AND principal_id = $2 AND key = $3`,
      [tenant, principal, key],
    );
    const row = found.rows[0];
    // Gone between the two statements, or never completed: cannot be replayed now, but a retry will find it settled.
    if (!row || row.response_status === null) throw new IdempotencyConflictError(true);
    // Ruling 2: a different method, path or body is a different request.
    if (!row.request_hash.equals(hash)) throw new IdempotencyConflictError(false);
    // The replay is answered with this handler's status (@HttpCode), so the stored one must be the same. If not, fail
    // closed with the generic 500; nothing about the key or body is logged.
    if (row.response_status !== status) throw new ResponseContractViolation();
    // Ruling 7: replays carry the marker and the stored Location; sent only if this transaction commits.
    this.db.setResponseHeader(REPLAYED_HEADER, 'true');
    if (row.resource_ref) this.db.setResponseHeader('Location', row.resource_ref);
    return { kind: 'replay', body: row.response_body ?? undefined };
  }

  private async finish(id: string, status: number, body: unknown): Promise<void> {
    if (status < 200 || status > 299) {
      // Defensive guard, unreachable today: a handler's success status is its @HttpCode or 201/200, and every bound
      // operation declares a 2xx. If one ever answered otherwise, ruling 4 (only 2xx is stored) still holds: free the key.
      await this.db.query('DELETE FROM idempotency_keys WHERE id = $1', [id]);
      return;
    }
    await this.db.query(
      `UPDATE idempotency_keys SET response_status = $2, response_body = $3::jsonb, resource_ref = $4 WHERE id = $1`,
      [
        id,
        status,
        body === undefined ? null : JSON.stringify(body),
        this.db.responseHeader('Location') ?? null,
      ],
    );
  }
}
