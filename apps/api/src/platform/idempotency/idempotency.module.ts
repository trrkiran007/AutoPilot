import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ContractModule } from '../contract';
import { IDEMPOTENCY_CONFIG, loadIdempotencyConfig } from './config';
import { IdempotencyInterceptor } from './idempotency.interceptor';

/**
 * Global `Idempotency-Key` handling, driven by the contract. Import it AFTER DatabaseModule and ContractModule: the
 * interceptor must sit inside the tenant transaction and the contract boundary (see app.module.ts).
 */
@Module({
  imports: [ContractModule],
  providers: [
    { provide: IDEMPOTENCY_CONFIG, useFactory: () => loadIdempotencyConfig(process.env) },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class IdempotencyModule {}
