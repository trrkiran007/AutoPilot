// The internal side of the boundary: one JSON line per record on stdout (the API's structured log; ADR-0013 ships it
// through OpenTelemetry once OPS-004 lands), and two OpenTelemetry counters:
//   contract_response_violations_total{operation_id, code}  responses that failed response validation
//   contract_boundary_faults_total{reason}                    boundary misconfiguration that ended in the generic 500
import { metrics, type Counter, type MeterProvider } from '@opentelemetry/api';

/** The build's git SHA, set by the deploy (never derived from the request). */
export const RELEASE = process.env.BP_RELEASE_SHA ?? 'unknown';

/** Write one structured record. Callers build records from allow-listed fields only. */
export function writeRecord(record: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(record)}\n`);
}

export const VIOLATION_COUNTER = 'contract_response_violations_total';
export const BOUNDARY_FAULT_COUNTER = 'contract_boundary_faults_total';
export type BoundaryFaultReason = 'unbound_handler' | 'missing_body_schema' | 'invalid_envelope';

// In-process totals of response violations, behind the test and read seam `readContractViolations` only.
const totals = new Map<string, Map<string, number>>();

// The OpenTelemetry counters: the production metrics once OPS-004 registers the SDK. With no SDK registered the API is a
// no-op. The counters are re-created when a different global provider is found, so increments made after a later
// registration are exported; increments made before it are not replayed to the new provider (the in-process totals
// above are not an export buffer).
const METER = '@brandpilot/api';
let otel: { provider: MeterProvider; violations: Counter; faults: Counter } | undefined;
function counters(): NonNullable<typeof otel> {
  const provider = metrics.getMeterProvider();
  if (!otel || otel.provider !== provider) {
    const meter = provider.getMeter(METER);
    otel = {
      provider,
      violations: meter.createCounter(VIOLATION_COUNTER, {
        description:
          'Responses that failed their contract schema and were replaced by a generic 500.',
      }),
      faults: meter.createCounter(BOUNDARY_FAULT_COUNTER, {
        description:
          'Requests the contract boundary could not check (no bound operation, no generated body schema), answered with a generic 500.',
      }),
    };
  }
  return otel;
}

/**
 * Count one response that failed response validation (owner ruling on A-13): exactly 1 per response, labelled with the
 * code of its first violation. The structured log record is the detailed diagnostic, with every violation and the total.
 */
export function countViolation(operationId: string, firstCode: string): void {
  const byCode = totals.get(operationId) ?? new Map<string, number>();
  totals.set(operationId, byCode);
  byCode.set(firstCode, (byCode.get(firstCode) ?? 0) + 1);
  counters().violations.add(1, { operation_id: operationId, code: firstCode });
}

/**
 * A boundary fault that ends in the generic 500: one allow-listed record (fixed reason, no request or response data) and
 * one count on `contract_boundary_faults_total{reason}`. Never counted as a response violation.
 */
export function recordBoundaryFault(
  correlationId: string,
  reason: BoundaryFaultReason,
  where?: { operation_id: string; method?: string; route?: string },
): void {
  writeRecord({
    event: 'contract.boundary_fault',
    level: 'error',
    correlation_id: correlationId,
    reason,
    ...(where ?? {}),
    release: RELEASE,
  });
  counters().faults.add(1, { reason });
}

/**
 * A test and read seam only, not operational telemetry (harness assumption A-13): the number of responses of one
 * operation that failed response validation in this process, i.e. `contract_response_violations_total{operation_id}`
 * summed over `code`. Boundary faults are not included. Production monitoring reads the OpenTelemetry counter.
 */
export function readContractViolations(operationId: string): number {
  let n = 0;
  for (const v of totals.get(operationId)?.values() ?? []) n += v;
  return n;
}
