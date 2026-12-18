import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, DiscoveryModule } from '@nestjs/core';
import { ContractExceptionFilter } from './contract-exception.filter';
import { ContractInterceptor } from './contract.interceptor';
import { ContractRegistry } from './registry';
import { UnmatchedRouteHandler } from './unmatched-route';

/**
 * The contract boundary (spec §2.5): the route registry, the global interceptor and exception filter, and the
 * not_found envelope for every unmatched request. The root module imports it; a module that needs
 * `ContractRegistry` (for example IdempotencyModule) imports it too, and Nest builds it once.
 */
@Module({
  imports: [DiscoveryModule],
  providers: [
    ContractRegistry,
    UnmatchedRouteHandler,
    { provide: APP_INTERCEPTOR, useClass: ContractInterceptor },
    { provide: APP_FILTER, useClass: ContractExceptionFilter },
  ],
  exports: [ContractRegistry],
})
export class ContractModule {}
