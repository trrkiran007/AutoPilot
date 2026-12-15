// Hand-written; re-exports only (the only other hand-written file under src/ is client.ts). Spec §2.4.
// Everything under ./generated/ is written by `pnpm contracts:generate` from
// docs/03-build-pack/contracts/openapi.yaml and must never be edited by hand.
export type { components, operations, paths } from './generated/types.gen.js';
export * as schemas from './generated/zod.gen.js';
export {
  contractOperations,
  type ContractOperation,
  type ContractOperationId,
  type ContractParameter,
  type ParameterLocation,
} from './generated/operations.gen.js';
export { createApiClient, type ApiClient } from './client.js';
