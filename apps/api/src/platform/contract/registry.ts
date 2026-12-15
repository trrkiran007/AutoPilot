import { Injectable, RequestMethod, type OnModuleInit } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryService, HttpAdapterHost, MetadataScanner } from '@nestjs/core';
import { API_PREFIX } from './constants';
import { boundOperationOf } from './contract-operation.decorator';
import { BODY_VALIDATION_EXCLUSIONS, OPERATIONS, type OperationSpec } from './operations';

export interface BoundRoute {
  operationId: string;
  handler: string;
  method: string;
  path: string;
}

const toArray = (p: unknown): string[] =>
  Array.isArray(p) ? p.map(String) : p === undefined ? [''] : [String(p)];
const trimSlashes = (s: string) => s.replace(/^\/+|\/+$/g, '');
/** Nest path (controller + method) to the contract's template form: `jobs/:jobId` → `/jobs/{jobId}`. */
const contractForm = (controllerPath: string, methodPath: string) =>
  `/${[controllerPath, methodPath].map(trimSlashes).filter(Boolean).join('/')}`.replace(
    /:([A-Za-z0-9_]+)/g,
    '{$1}',
  );
/** Contract template to the path Express registers under the prefix: `/jobs/{jobId}` → `/api/v1/jobs/:jobId`. */
const expressForm = (contractPath: string) =>
  `/${API_PREFIX}${contractPath.replace(/\{([^}]+)\}/g, ':$1')}`;

/**
 * The route registry (spec §2.5.1). At startup it compares every Nest route with the generated operations table and
 * refuses to start if a route has no `@ContractOperation`, names an unknown operationId, differs in method or path
 * (under the `/api/v1` prefix), or if two routes bind one operation. Operations with no route are allowed and listed.
 */
@Injectable()
export class ContractRegistry implements OnModuleInit {
  private readonly byHandler = new Map<object, OperationSpec>();
  private readonly bound: BoundRoute[] = [];

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  onModuleInit(): void {
    const problems: string[] = [];
    const seen = new Map<string, string>();
    for (const wrapper of this.discovery.getControllers()) {
      const type = wrapper.metatype as (new (...a: never[]) => unknown) | undefined;
      if (!type?.prototype) continue;
      const controllerPaths = toArray(Reflect.getMetadata(PATH_METADATA, type));
      for (const name of this.scanner.getAllMethodNames(type.prototype)) {
        const handler = (type.prototype as Record<string, unknown>)[name];
        if (typeof handler !== 'function') continue;
        const methodPath: unknown = Reflect.getMetadata(PATH_METADATA, handler);
        if (methodPath === undefined) continue; // not a route handler
        const label = `${type.name}.${name}`;
        const requestMethod = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod;
        const method = RequestMethod[requestMethod] ?? String(requestMethod);
        const opId = boundOperationOf(handler);
        if (!opId) {
          problems.push(`${label} (${method}) has no @ContractOperation`);
          continue;
        }
        const op = OPERATIONS.get(opId);
        if (!op) {
          problems.push(`${label} is bound to ${opId}, which is not a contract operation`);
          continue;
        }
        const paths = controllerPaths.flatMap((c) =>
          toArray(methodPath).map((m) => contractForm(c, m)),
        );
        if (method !== op.method)
          problems.push(`${label} is bound to ${opId} (${op.method}) but is mounted as ${method}`);
        if (paths.length !== 1 || paths[0] !== op.path)
          problems.push(
            `${label} is bound to ${opId} (${op.path}) but is mounted at ${paths.join(', ')}`,
          );
        const other = seen.get(opId);
        if (other) problems.push(`${label} and ${other} are both bound to ${opId}`);
        seen.set(opId, label);
        this.byHandler.set(handler, op);
        this.bound.push({ operationId: opId, handler: label, method: op.method, path: op.path });
      }
    }
    problems.push(...this.checkMountedRoutes());
    if (problems.length)
      throw new Error(
        `Contract route registry: the app refuses to start (spec §2.5.1):\n- ${problems.join('\n- ')}`,
      );
  }

  /** Every route Express actually serves must be a bound operation under the `/api/v1` prefix. */
  private checkMountedRoutes(): string[] {
    const instance = this.adapterHost.httpAdapter?.getInstance?.() as
      { router?: { stack?: unknown[] }; _router?: { stack?: unknown[] } } | undefined;
    const stack = (instance?.router ?? instance?._router)?.stack;
    // Fail closed: a route table the registry cannot read is a route table it cannot vouch for.
    if (!stack)
      return ['the Express route table could not be read, so the served routes cannot be checked'];
    const expected = new Set(this.bound.map((b) => `${b.method} ${expressForm(b.path)}`));
    const problems: string[] = [];
    for (const layer of stack as { route?: { path: string; methods: Record<string, boolean> } }[]) {
      if (!layer.route) continue;
      for (const m of Object.keys(layer.route.methods)) {
        const key = `${m.toUpperCase()} ${layer.route.path}`;
        if (!expected.has(key))
          problems.push(
            `${key} is served but is not a bound contract operation under /${API_PREFIX}`,
          );
      }
    }
    return problems;
  }

  /** The contract operation a handler is bound to. */
  operationFor(handler: object): OperationSpec | undefined {
    return this.byHandler.get(handler);
  }

  /** Every bound route. */
  boundRoutes(): readonly BoundRoute[] {
    return this.bound;
  }

  /** Contract operations with no route yet (allowed: the API is built story by story). */
  unboundOperations(): string[] {
    const bound = new Set(this.bound.map((b) => b.operationId));
    return [...OPERATIONS.keys()].filter((id) => !bound.has(id));
  }

  /** Bound operations whose request body is not validated automatically, with the reason (spec §2.5.2). */
  bodyValidationExclusions(): Record<string, string> {
    return Object.fromEntries(
      this.bound
        .filter((b) => b.operationId in BODY_VALIDATION_EXCLUSIONS)
        .map((b) => [b.operationId, BODY_VALIDATION_EXCLUSIONS[b.operationId]!]),
    );
  }
}
