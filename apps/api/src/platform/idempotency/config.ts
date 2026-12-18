import { z } from 'zod';

export const IDEMPOTENCY_CONFIG = Symbol('IDEMPOTENCY_CONFIG');

/** Default wait for an in-flight duplicate. See `lockTimeoutMs`. */
export const DEFAULT_LOCK_TIMEOUT_MS = 5_000;

// D-014: configuration is validated with zod, once, at boot.
const IdempotencyConfigSchema = z.object({
  // Bounded: long enough to outlast a normal write transaction, short of the 30 s request timeout.
  IDEMPOTENCY_LOCK_TIMEOUT_MS: z.coerce.number().int().min(100).max(15_000),
});

export interface IdempotencyConfig {
  /**
   * How long a duplicate request waits on the key row of a request that is still running (architect ruling 3). Five
   * seconds covers a normal write transaction with room to spare, while holding one of the pool's 10 connections for a
   * bounded time and ending well before the 30 s request timeout; the client's retry (`retryable: true`) does the rest.
   */
  readonly lockTimeoutMs: number;
}

/** The only reader of IDEMPOTENCY_LOCK_TIMEOUT_MS. Unset or empty means the default; a bad value fails with a fixed message. */
export function loadIdempotencyConfig(env: NodeJS.ProcessEnv): IdempotencyConfig {
  const raw = env.IDEMPOTENCY_LOCK_TIMEOUT_MS;
  const parsed = IdempotencyConfigSchema.safeParse({
    IDEMPOTENCY_LOCK_TIMEOUT_MS: raw === undefined || raw === '' ? DEFAULT_LOCK_TIMEOUT_MS : raw,
  });
  if (!parsed.success)
    throw new Error(
      'IDEMPOTENCY_LOCK_TIMEOUT_MS is not a whole number of milliseconds from 100 to 15000',
    );
  return { lockTimeoutMs: parsed.data.IDEMPOTENCY_LOCK_TIMEOUT_MS };
}
