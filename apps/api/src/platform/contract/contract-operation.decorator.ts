import type { ContractOperationId } from '@brandpilot/contracts/operations';
import { CONTRACT_OPERATION_METADATA } from './constants';

/**
 * Binds a controller handler to one contract operation (spec §2.5.1). The registry refuses to start the app if a
 * route has no binding, names an unknown operation, or its method or path differs from the contract's.
 */
export function ContractOperation(operationId: ContractOperationId): MethodDecorator {
  return (_target, _key, descriptor) => {
    Reflect.defineMetadata(CONTRACT_OPERATION_METADATA, operationId, descriptor.value as object);
    return descriptor;
  };
}

/** The operationId a handler is bound to, or undefined. */
export function boundOperationOf(handler: unknown): string | undefined {
  if (typeof handler !== 'function') return undefined;
  const id: unknown = Reflect.getMetadata(CONTRACT_OPERATION_METADATA, handler);
  return typeof id === 'string' ? id : undefined;
}
