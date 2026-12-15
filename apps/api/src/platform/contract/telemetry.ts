// The internal side of the boundary: one JSON line per record on stdout (the API's structured log; ADR-0013 ships it
// through OpenTelemetry once OPS-004 lands), and the `contract_response_violations_total{operation_id, code}` counter.
import { metrics, type Counter, type MeterProvider } from '@opentelemetry/api';

/** The build's git SHA, set by the deploy (never derived from the request). */
export const RELEASE = process.env.BP_RELEASE_SHA ?? 'unknown';

/** Write one structured record. Callers build records from allow-listed fields only. */
export function writeRecord(record: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(record)}\n`);
}

export const VIOLATION_COUNTER = 'contract_response_violations_total';

// In-process totals, the read seam for tests and health tooling (`readContractViolations`).
const totals = new Map<string, Map<string, number>>();

// The OpenTelemetry counter. With no SDK registered, the API is a no-op; the counter is re-created if a provider is
// registered later, so an SDK started after this module loads still receives the counts.
let otel: { provider: MeterProvider; counter: Counter } | undefined;
function otelCounter(): Counter {
  const provider = metrics.getMeterProvider();
  if (!otel || otel.provider !== provider)
    otel = {
      provider,
      counter: provider.getMeter('@brandpilot/api').createCounter(VIOLATION_COUNTER, {
        description:
          'Responses that failed their contract schema and were replaced by a generic 500.',
      }),
    };
  return otel.counter;
}

/**
 * Count one violating response. Each response adds exactly 1, labelled with the code of its first violation, so the
 * sum over `code` is the number of violating responses; the log record carries every violation.
 */
export function countViolation(operationId: string, code: string): void {
  const byCode = totals.get(operationId) ?? new Map<string, number>();
  totals.set(operationId, byCode);
  byCode.set(code, (byCode.get(code) ?? 0) + 1);
  otelCounter().add(1, { operation_id: operationId, code });
}

/**
 * The current total of `contract_response_violations_total{operation_id, code}` for one operation, summed over
 * `code` (harness assumption A-13). Read-only.
 */
export function readContractViolations(operationId: string): number {
  let n = 0;
  for (const v of totals.get(operationId)?.values() ?? []) n += v;
  return n;
}
