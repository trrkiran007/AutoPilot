import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, DiscoveryModule } from '@nestjs/core';
import { ContractExceptionFilter } from './contract-exception.filter';
import { ContractInterceptor } from './contract.interceptor';
import { ContractRegistry } from './registry';

/**
 * The contract boundary (spec §2.5): the route registry, and the global interceptor and exception filter. Import it
 * once, in the root module.
 */
@Module({
  imports: [DiscoveryModule],
  providers: [
    ContractRegistry,
    { provide: APP_INTERCEPTOR, useClass: ContractInterceptor },
    { provide: APP_FILTER, useClass: ContractExceptionFilter },
  ],
  exports: [ContractRegistry],
})
export class ContractModule {}
